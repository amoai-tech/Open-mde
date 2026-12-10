"""Worktree-local Graphify orchestration; the upstream CLI owns extraction/query."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import shutil
# Local CLI: reviewed fixed argument vectors and no shell.
import subprocess  # nosec B404
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "graphify-out"
TOOLS = ROOT / ".mde-dev-tools"
CLI = TOOLS / "graphify/bin/graphify"
GRAPH = OUT / "graph.json"
FOCUSED_DIRECTORIES = (
    "agent-mastra/", "examples/mde/", "supabase/schemas/",
    "supabase/migrations/", "supabase/probes/", "supabase/import/",
    "shared/", "app/src/lib/mde/", "app/src/components/mde/",
    "app/src/components/discovery/", "app/tests/mde/",
    "app/tests/discovery/", "tests/mde/",
)
FOCUSED_FILES = {
    "app/src/lib/mde-discovery.ts", "app/src/lib/apps/discovery.ts",
    "app/src/routes/_authed/_app/rentals.tsx", "app/src/routes/_authed/_app/events.tsx",
}
FOCUSED_FILE_PREFIXES = {
    "app/tests": ("mde-", "discovery-"),
    "scripts": ("mde-",),
    "tests": ("mde-",),
}
SOURCE_SUFFIXES = {
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".sql",
    ".sh", ".rs", ".go", ".java", ".kt", ".rb", ".swift", ".cs",
    ".cpp", ".c", ".h", ".hpp", ".yaml", ".yml", ".toml",
}
PRIVATE_PARTS = {
    ".git", ".obsidian", ".openbot", ".mastra", ".temp", ".mde-dev-tools",
    "graphify-out", "node_modules", "coverage", "dist", "backups",
    "customer-data", "transcripts", "secrets", "credentials", "fixtures",
}


def git(*args):
    # Honor installed tools on absolute PATH entries, not relative or repo-local ones.
    directories = [
        entry for entry in os.get_exec_path()
        if Path(entry).is_absolute() and not Path(entry).resolve().is_relative_to(ROOT)
    ]
    executable = shutil.which("git", path=os.pathsep.join(directories) or os.defpath)
    if not executable:
        executable = shutil.which("git", path=os.defpath)
    if not executable or not Path(executable).is_absolute():
        raise ValueError("Git is required on an absolute executable path.")
    executable = str(Path(executable).resolve())
    if Path(executable).is_relative_to(ROOT):
        raise ValueError("Refusing a repository-local Git executable.")
    # All arguments come from fixed internal calls; no shell is involved.
    # nosemgrep: dangerous-subprocess-use-audit
    return subprocess.check_output([executable, *args], cwd=ROOT, shell=False)  # nosec B603


def in_focused_scope(path):
    name = path.as_posix()
    return (
        name.startswith(FOCUSED_DIRECTORIES)
        or name in FOCUSED_FILES
        or path.name.startswith(FOCUSED_FILE_PREFIXES.get(path.parent.as_posix(), ()))
    )


def selected(path, scope):
    name = path.as_posix()
    parts = [part.lower() for part in path.parts]
    if any(part in PRIVATE_PARTS or part.startswith((".env", ".venv")) for part in parts):
        return False
    if "generated" in parts[:-1]:
        return False
    if name.lower() == "supabase/seed.sql" or path.name.lower() in {"egress.env", "settings.local.json"}:
        return False
    if scope == "focused" and not in_focused_scope(path):
        return False
    return path.suffix.lower() in SOURCE_SUFFIXES or path.name == "package.json"


def snapshot(scope, destination=None):
    """Hash exactly the tracked working files copied for extraction."""
    digest = hashlib.sha256()
    digest.update(git("rev-parse", "HEAD"))
    digest.update(git("rev-parse", "--abbrev-ref", "HEAD"))
    digest.update(scope.encode())
    count = 0
    for raw in sorted(git("ls-files", "-z", "--cached").split(b"\0")):
        if not raw:
            continue
        relative = Path(os.fsdecode(raw))
        if not selected(relative, scope) and relative not in {
            Path(".graphifyignore"), Path(".gitignore"),
            Path("scripts/mde-graphify.py"), Path("scripts/mde-graphify.sh"),
        }:
            continue
        source = ROOT / relative
        # Never follow links (including a replaced parent) outside the tracked tree.
        if source.resolve() != source or not source.is_file():
            continue
        data = source.read_bytes()
        digest.update(raw + b"\0" + hashlib.sha256(data).digest())
        if destination is not None:
            target = destination / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        count += 1
    return {"scope": scope, "fingerprint": digest.hexdigest(), "files": count}


def private_directory(path):
    if path.is_symlink():
        raise ValueError(f"Refusing symlink directory: {path.name}")
    path.mkdir(mode=0o700, exist_ok=True)
    path.chmod(0o700)


def read_graph(path):
    if path.is_symlink():
        raise ValueError("Refusing symlink graph.")
    try:
        graph = json.loads(path.read_text())
    except FileNotFoundError:
        raise ValueError("Build the local graph first: bash scripts/mde-graphify.sh build") from None
    if not isinstance(graph, dict) or not isinstance(graph.get("nodes"), list) or not isinstance(graph.get("links"), list):
        raise ValueError("Invalid Graphify graph: expected nodes and links lists.")
    if not graph["nodes"]:
        # The pinned upstream extractor also rejects zero-node graphs.
        raise ValueError("Graph has no nodes; rebuild it or inspect source directly.")
    ids = {node["id"] for node in graph["nodes"] if isinstance(node, dict) and isinstance(node.get("id"), str)}
    if len(ids) != len(graph["nodes"]) or any(
        not isinstance(edge, dict) or edge.get("source") not in ids or edge.get("target") not in ids
        for edge in graph["links"]
    ):
        raise ValueError("Invalid Graphify node IDs or relationships.")
    return graph


def check():
    graph = read_graph(GRAPH)
    state = graph.get("mde_snapshot")
    if not isinstance(state, dict) or state.get("scope") not in {"focused", "full"}:
        raise ValueError("Graph has no MDE freshness record; rebuild it.")
    if state != snapshot(state["scope"]):
        raise ValueError("Graph is stale; rebuild it or inspect source directly.")
    print(f"Fresh {state['scope']} graph: {len(graph['nodes'])} nodes, {len(graph['links'])} links.", flush=True)


def clear_abandoned_snapshots():
    # Only our reserved worktree-local directories; never follow a symlink.
    for stage in TOOLS.glob("graphify-build-*"):
        if not stage.is_symlink() and stage.is_dir():
            shutil.rmtree(stage)


def build(scope, lock_fd):
    # A private snapshot keeps untracked files and sibling worktrees out of the scan.
    # The CLI writes to a temporary tree, so a failed rebuild cannot replace the good graph.
    with tempfile.TemporaryDirectory(prefix="graphify-build-", dir=TOOLS) as folder:
        stage = Path(folder)
        state = snapshot(scope, stage)
        # The executable is the pinned local venv CLI; argv is fixed, not shell code.
        # nosemgrep: dangerous-subprocess-use-audit
        result = subprocess.run(  # nosec B603
            [str(CLI), "extract", ".", "--code-only"], cwd=stage, shell=False,
            pass_fds=(lock_fd,), stderr=subprocess.PIPE, text=True,
        )
        print(result.stderr, end="", file=sys.stderr)
        result.check_returncode()
        # Pinned 0.9.123 can exit successfully after an explicit per-source
        # AST failure on a fresh snapshot. Do not publish that partial graph.
        if "[graphify extract] AST extraction incomplete for " in result.stderr:
            raise ValueError("Graphify extraction incomplete; previous graph retained.")
        graph = read_graph(stage / "graphify-out/graph.json")
        if state != snapshot(scope):
            raise ValueError("Source changed during extraction; previous graph retained.")
        graph["mde_snapshot"] = state
        # One atomic replacement publishes both graph and freshness record.
        candidate = stage / "verified-graph.json"
        candidate.write_text(json.dumps(graph, ensure_ascii=False))
        candidate.chmod(0o600)
        candidate.replace(GRAPH)
        print(f"Built {scope} graph: {len(graph['nodes'])} nodes, {len(graph['links'])} links.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["build", "status", "query"])
    parser.add_argument("value", nargs="?")
    args = parser.parse_args()
    os.umask(0o077)
    private_directory(TOOLS)
    private_directory(OUT)
    lock_path = TOOLS / "graphify.lock"
    # POSIX file lock: released even after a crash; independent for each worktree.
    with os.fdopen(os.open(lock_path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600), "w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise ValueError("Graphify is busy in this worktree; retry after the current command.") from None
        clear_abandoned_snapshots()
        if args.action == "build":
            if args.value not in {None, "focused", "full"}:
                raise ValueError("Unknown build scope.")
            build(args.value or "focused", lock.fileno())
        elif args.action == "status":
            check()
        else:
            if not args.value or args.value.startswith("-"):
                raise ValueError("Provide one question that does not start with a dash.")
            check()
            # A fixed command name plus an explicit absolute executable.
            # Only the single validated positional question is user-controlled;
            # subprocess never searches PATH or invokes a shell.
            subprocess.run(  # nosec B603 B607
                ["graphify", "query", args.value], executable=str(CLI),
                cwd=ROOT, check=True, shell=False, pass_fds=(lock.fileno(),),
            )


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, TypeError, subprocess.CalledProcessError) as error:
        print(f"Graphify: {error}", file=sys.stderr)
        sys.exit(1)
