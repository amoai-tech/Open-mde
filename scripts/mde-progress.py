#!/usr/bin/env python3
"""Read-only projection of reviewed roadmap evidence and native queue state."""

import argparse
import json
import math
import re
import time
from collections import Counter
from pathlib import Path

ISSUE = re.compile(r"https://linear\.app/amo100/issue/(SAN-\d+)\b", re.I)
ID = re.compile(r"SAN-\d+", re.I)
STAGES = {0, 25, 50, 75, 100}


def roadmap_rows(source):
    """Parse only the canonical execution register, not summaries or epic tables elsewhere."""
    section = re.search(
        r"^##[ \t]+(?:\d+\.[ \t]+)?Complete Linear execution register[ \t]*\n"
        r"(.*?)(?=^##[ \t]+|\Z)", source, re.M | re.S,
    )
    if not section:
        raise ValueError("Roadmap execution register missing; review its format")
    rows = {}
    phase = None
    for line in section[1].splitlines():
        if line.startswith("### "):
            phase = line[4:]
        if not re.match(r"^[ \t]*\|[ \t]*\[SAN-", line, re.I):
            continue
        cells = [cell.strip() for cell in re.split(r"(?<!\\)\|", line)[1:-1]]
        match = ISSUE.search(cells[0]) if cells else None
        if len(cells) != 9 or not match or not phase:
            raise ValueError("Malformed execution register row")
        key = match[1].upper()
        if key in rows:
            raise ValueError(f"Duplicate roadmap issue: {key}")
        excluded = any(word in cells[2] for word in ("Epic roll-up", "Canceled;", "Reference;"))
        score = cells[3]
        if not excluded and (not re.fullmatch(r"\d+%", score) or int(score[:-1]) not in STAGES):
            raise ValueError(f"Invalid evidence stage: {key}")
        rows[key] = {
            "phase": phase,
            "name": cells[1],
            "status": cells[2],
            "score": None if excluded else int(score[:-1]),
        }
    if not rows or not any(row["score"] is not None for row in rows.values()):
        raise ValueError("No scored roadmap records")
    return rows


def string_list(task, field):
    value = task.get(field)
    if value is None:
        return []
    if not isinstance(value, list) or any(not isinstance(item, str) for item in value):
        raise ValueError(f"Invalid {field} for {task['id']}: expected a list of strings")
    return [item for item in value if item.strip()]


def queue_priority(task, key):
    priority = task.get("priority")
    if priority is None:
        return "Unknown"
    if priority not in ("P0", "P1", "P2", "P3"):
        raise ValueError(f"Invalid priority: {key}")
    return priority


def queue_rows(tasks, *, now_ms=None):
    if not isinstance(tasks, list):
        raise ValueError("Expected native tasks list --json array")
    now_ms = time.time() * 1000 if now_ms is None else now_ms
    seen = set()
    implementation = set()
    rows = []
    for task in tasks:
        if not isinstance(task, dict):
            raise ValueError("Expected queue record object")
        key = task.get("id")
        if not isinstance(key, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", key) or key in seen:
            raise ValueError("Missing or duplicate queue ID")
        seen.add(key)
        for field in ("body", "blocked", "assignee"):
            if task.get(field) is not None and not isinstance(task[field], str):
                raise ValueError(f"Invalid {field}: {key}")
        body = task.get("body") or ""
        priority = queue_priority(task, key)
        links = {m.upper() for m in ISSUE.findall(body)}
        fallback = re.fullmatch(r"(san-\d+)(?:-review)?", key, re.I)
        if fallback:
            links.add(fallback[1].upper())
        tags = string_list(task, "tags")
        review = key.endswith("-review") or "review" in tags
        # A package must identify one primary Linear issue; other references
        # belong in the issue itself, not as competing primary links.
        issue = next(iter(links)) if len(links) == 1 else None
        if not review and issue:
            if issue in implementation:
                raise ValueError(f"Duplicate implementation package: {issue}")
            implementation.add(issue)
        lease = task.get("leaseExpiresAt")
        # Native 0.10.2 treats legacy claims with no lease as live.
        if lease is not None and (
            type(lease) not in (int, float) or not math.isfinite(lease)
        ):
            raise ValueError(f"Invalid lease expiry: {key}")
        rows.append({
            "id": key,
            "issue": issue,
            "review": review,
            "claimed": bool(task.get("assignee") and (lease is None or lease > now_ms)),
            "blocked": bool((task.get("blocked") or "").strip()),
            "dependencies": string_list(task, "blockedBy"),
            "priority": priority,
        })
    # Native Tasks.md 0.10.2 resolves blockedBy against open queue IDs,
    # not Linear identifiers. External blockers use the explicit blocked reason.
    for row in rows:
        row["blocked"] |= bool(set(row["dependencies"]) & seen)
        row["state"] = "Blocked" if row["blocked"] else "Claimed" if row["claimed"] else "Available"
    return rows


def cell(value):
    # Escape HTML entities first, then Markdown syntax; table delimiters
    # must remain escaped even inside data that contains backslashes.
    value = str(value).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    value = value.replace("\n", " ").replace("\r", " ")
    return re.sub(r"([\\|`*_~\[\]()!#])", lambda m: "\\" + m[0], value)


def issue_link(key):
    return f"[{key}](https://linear.app/amo100/issue/{key})" if key else "Unmapped"


def report(roadmap, queue):
    scored = {k: v for k, v in roadmap.items() if v["score"] is not None}
    if not scored:
        raise ValueError("No scored roadmap records")
    mean = sum(v["score"] for v in scored.values()) / len(scored)
    complete = sum(v["score"] == 100 for v in scored.values())
    lines = [
        "# MDE development progress",
        "",
        "Generated from the [reviewed roadmap](docs/mde/roadmap.md) and native",
        "[Tasks.md queue](TASKS.md). [Linear](https://linear.app/amo100/view/mde-open-773f4550cec9)",
        "owns live status, assignment and dependencies. This is a snapshot, not live Linear data.",
        "Use the latest [snapshot workflow](https://github.com/amoai-tech/Open-mde/actions/workflows/tasks-snapshot.yml)",
        "for current queue reporting. Do not edit this file by hand.",
        "",
        f"**Evidence-stage average: {mean:.0f}%** across {len(scored)} scored delivery records; "
        f"{len(roadmap) - len(scored)} coordination/history/reference records excluded.",
        f"**Verified complete: {complete}/{len(scored)} ({complete / len(scored):.0%})**.",
        "This is an unweighted stage estimate, not hours, test coverage or production readiness.",
        "0 / 25 / 50 / 75 / 100% follow the roadmap rubric. Only reviewed roadmap evidence changes scores.",
        "",
    ]
    lines.extend(queue_section(scored, queue))
    lines.extend(delivery_sections(scored))
    return "\n".join(lines) + "\n"


def queue_section(scored, queue):
    states = Counter(row["state"] for row in queue)
    claimed = sum(row["claimed"] for row in queue)
    lines = [
        "## Execution queue",
        "",
        f"Open packages: **{len(queue)}** · Available: **{states['Available']}** · "
        f"Claimed: **{claimed}** · Blocked: **{states['Blocked']}**.",
        "Active claims can overlap blocked packages; counts are not mutually exclusive.",
        "Review packages are not product implementation and receive no feature progress score.",
        "Queue state and legacy claims are advisory; verify actual ownership and dependencies in Linear and GitHub.",
        "",
        "| Package | Linear task | Queue state | Active claim | Feature evidence |",
        "| --- | --- | --- | --- | ---: |",
    ]
    for row in sorted(queue, key=lambda r: (r["priority"], r["id"])):
        record = scored.get(row["issue"])
        score = f'{record["score"]}%' if record and not row["review"] else "—"
        claim = "Yes" if row["claimed"] else "No"
        lines.append(f'| {cell(row["id"])} | {issue_link(row["issue"])} | {row["state"]} | {claim} | {score} |')
    return lines


def delivery_sections(scored):
    lines = [
        "",
        "## Delivery phases",
        "",
        "| Phase | Scored tasks | Verified complete | Evidence-stage average |",
        "| --- | ---: | ---: | ---: |",
    ]
    phases = {}
    for record in scored.values():
        phases.setdefault(record["phase"], []).append(record["score"])
    for phase, scores in phases.items():
        lines.append(f"| {cell(phase)} | {len(scores)} | {scores.count(100)} | {sum(scores) / len(scores):.0f}% |")
    lines += ["", "## All scored delivery tasks", "",
              "| Linear task | Outcome | Reviewed status | Evidence |",
              "| --- | --- | --- | ---: |"]
    for key, record in scored.items():
        lines.append(f'| {issue_link(key)} | {cell(record["name"])} | {cell(record["status"])} | {record["score"]}% |')
    return lines


def candidates(roadmap, queue, linear):
    """Review-only reconciliation. No create/update action, not a dependency or ownership gate."""
    if not isinstance(linear, list):
        raise ValueError("Expected complete Linear issue array")
    if any(not r["review"] and not r["issue"] for r in queue):
        raise ValueError("Unmapped implementation package; reconcile before proposing additions")
    existing = {r["issue"] for r in queue if not r["review"]}
    seen = set()
    result = []
    for issue in linear:
        if not isinstance(issue, dict) or not {"id", "statusType", "assignee", "delegate"} <= issue.keys():
            raise ValueError("Incomplete Linear issue record")
        key = issue.get("id")
        if not isinstance(key, str) or not ID.fullmatch(key) or key.upper() in seen:
            raise ValueError("Missing, invalid or duplicate Linear issue ID")
        key = key.upper()
        seen.add(key)
        # Require explicit fields so a partial export cannot imply unassigned.
        status = issue.get("statusType")
        owner = issue.get("assignee")
        delegate = issue.get("delegate")
        if not isinstance(status, str) or not status:
            raise ValueError(f"Missing Linear status: {key}")
        # statusType is the canonical Linear API category, not its display status.
        if status not in {"unstarted", "backlog"} or owner or delegate or key in existing:
            continue
        record = roadmap.get(key)
        if record and record["score"] in {None, 100}:
            continue
        result.append(key)
    return sorted(result)


def evidence_sections(markdown):
    """Compare stable roadmap-derived content, ignoring volatile queue state."""
    before, queue_marker, remainder = markdown.partition("\n## Execution queue\n")
    _, phase_marker, after = remainder.partition("\n## Delivery phases\n")
    if not queue_marker or not phase_marker or "\n## All scored delivery tasks\n" not in after:
        raise ValueError("Progress report sections missing")
    return before, after


def check_evidence(roadmap, committed):
    if evidence_sections(report(roadmap, [])) != evidence_sections(committed):
        raise ValueError("PROGRESS.md roadmap evidence is stale; regenerate and review the snapshot")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--roadmap", type=Path, default=Path("docs/mde/roadmap.md"))
    parser.add_argument("--queue-json", type=Path)
    parser.add_argument("--check-progress", type=Path, help="Check committed roadmap-derived sections without live queue access")
    parser.add_argument("--linear-json", type=Path, help="Optional complete current saved-view export, review only")
    args = parser.parse_args()
    try:
        run(args, parser)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))


def run(args, parser):
    roadmap = roadmap_rows(args.roadmap.read_text(encoding="utf-8"))
    if args.check_progress:
        if args.queue_json or args.linear_json:
            parser.error("--check-progress does not use live queue or Linear input")
        check_evidence(roadmap, args.check_progress.read_text(encoding="utf-8"))
        print("Committed roadmap evidence matches PROGRESS.md.")
        return
    if not args.queue_json:
        parser.error("--queue-json is required for report or candidate generation")
    queue = queue_rows(json.loads(args.queue_json.read_text(encoding="utf-8")))
    if args.linear_json:
        keys = candidates(roadmap, queue, json.loads(args.linear_json.read_text(encoding="utf-8")))
        print("Candidate issues (NOT authorized; verify current dependencies, ownership, PRs and queue history):")
        for key in keys:
            print(key)
    else:
        print(report(roadmap, queue), end="")


if __name__ == "__main__":
    main()
