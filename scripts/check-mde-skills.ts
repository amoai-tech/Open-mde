import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

const validName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Portable Agent Skills metadata limits: https://agentskills.io/specification
const validSkillName = (name: string) =>
  name.length <= 64 && validName.test(name);
const maxDescriptionLength = 1024;
// Preserve ordinary multiline prompts; NUL and other non-text controls are invalid.
const validPrompt = (value: unknown): value is string =>
  nonempty(value) &&
  !Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return (code < 32 && ![9, 10, 13].includes(code)) || code === 127;
  });
const inside = (root: string, path: string) =>
  path === root || path.startsWith(root + sep);
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const nonempty = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every(nonempty);

/** Pure read-only structural check; no credential or model access. */
export function checkMdeSkills(rootPath: string): string[] {
  const root = realpathSync(rootPath);
  const canonical = join(root, ".claude/skills");
  const mirror = join(root, ".agents/skills");
  const errors: string[] = [];
  const report = (file: string, problem: string) =>
    errors.push(`${relative(root, file)}: ${problem}`);
  const isDir = (path: string) =>
    existsSync(path) && lstatSync(path).isDirectory();
  for (const path of [canonical, mirror]) {
    if (!isDir(path) || realpathSync(path) !== path) {
      report(path, "missing real skill directory");
    }
  }
  if (errors.length) return errors;
  const names = new Set<string>();
  const descriptions = new Set<string>();

  function checkLinks(file: string) {
    const destinations: string[] = [];
    const markdown = readFileSync(file, "utf8");
    // Reuse the pinned Bun Markdown parser rather than truncating valid
    // balanced parentheses, titles, reference links or code-span examples.
    const hrefs: string[] = [];
    Bun.markdown.render(markdown, {
      link: (_text, { href }) => {
        hrefs.push(href);
        return "";
      },
      image: (_text, { src }) => {
        hrefs.push(src);
        return "";
      },
    });
    for (const rawHref of hrefs) {
      // The render callback preserves Markdown backslash escapes.
      const href = rawHref.replace(/\\([!-/:-@[-`{-~])/g, "$1");
      if (!href || href.startsWith("#") || /^(https?:|mailto:)/i.test(href))
        continue;
      let target: string;
      let decoded: string;
      try {
        decoded = decodeURIComponent(href.split("#")[0] ?? "");
        target = resolve(dirname(file), decoded);
      } catch {
        report(file, `invalid link: ${href}`);
        continue;
      }
      if (isAbsolute(decoded) || !inside(root, target)) {
        report(file, `link escapes repository: ${href}`);
      } else if (!existsSync(target)) {
        report(file, `missing local link: ${href}`);
      } else if (!inside(root, realpathSync(target))) {
        report(file, `link escapes repository through symlink: ${href}`);
      } else {
        destinations.push(target);
      }
    }
    return destinations;
  }

  // Canonical supporting files must be actual files/directories. Mirror links
  // point to the equivalent entry, never outside this repository.
  function checkTree(directory: string, counterpart: string | undefined) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        report(file, "canonical entry must not be a symlink");
      } else if (entry.isDirectory()) {
        checkTree(
          file,
          counterpart ? join(counterpart, entry.name) : undefined,
        );
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        checkLinks(file);
        if (counterpart) checkLinks(join(counterpart, entry.name));
      } else if (!entry.isFile()) {
        report(file, "unsupported canonical entry");
      }
    }
  }

  for (const entry of readdirSync(canonical, { withFileTypes: true })) {
    if (
      entry.isFile() &&
      [
        "INDEX.md",
        "evals.json",
        "EMIL-SKILLS-LICENSE",
        "EMIL-SKILLS-README.md",
        "JAKUB-SKILLS-LICENSE",
        "JAKUB-SKILLS-README.md",
      ].includes(entry.name)
    )
      continue;
    const folder = join(canonical, entry.name);
    if (!entry.isDirectory() || !validSkillName(entry.name)) {
      report(folder, "invalid canonical skill directory");
      continue;
    }
    const name = entry.name;
    names.add(name);
    const definition = join(folder, "SKILL.md");
    if (!existsSync(definition) || !lstatSync(definition).isFile()) {
      report(definition, "missing canonical SKILL.md");
    } else {
      const header = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(
        readFileSync(definition, "utf8"),
      );
      try {
        const meta = header ? Bun.YAML.parse(header[1] ?? "") : null;
        if (!object(meta)) {
          report(definition, "missing YAML frontmatter");
        } else {
          if (meta.name !== name)
            report(definition, "name must match directory");
          if (
            !nonempty(meta.description) ||
            meta.description.length > maxDescriptionLength
          ) {
            report(definition, "description must contain 1–1024 characters");
          } else if (descriptions.has(meta.description)) {
            report(definition, "duplicate description");
          } else {
            descriptions.add(meta.description);
          }
        }
      } catch {
        report(definition, "invalid YAML frontmatter");
      }
    }
    const mirrorFolder = join(mirror, name);
    let mirrorValid = isDir(mirrorFolder);
    if (!mirrorValid) report(mirrorFolder, "missing real mirror directory");
    else {
      const entries = new Set(readdirSync(folder));
      for (const item of entries) {
        const target = join(folder, item);
        const link = join(mirrorFolder, item);
        let valid = false;
        try {
          valid =
            lstatSync(link).isSymbolicLink() &&
            readlinkSync(link) === relative(mirrorFolder, target) &&
            realpathSync(link) === realpathSync(target) &&
            inside(root, realpathSync(link));
        } catch {
          // Broken or missing links fail closed.
        }
        if (!valid) {
          report(link, "expected exact relative symlink to canonical entry");
          mirrorValid = false;
        }
      }
      for (const item of readdirSync(mirrorFolder)) {
        if (!entries.has(item)) {
          report(join(mirrorFolder, item), "unexpected mirror entry");
          mirrorValid = false;
        }
      }
    }
    checkTree(folder, mirrorValid ? mirrorFolder : undefined);
  }

  for (const entry of readdirSync(mirror)) {
    if (!names.has(entry))
      report(join(mirror, entry), "unexpected mirror directory");
  }
  const index = join(canonical, "INDEX.md");
  if (existsSync(index) && lstatSync(index).isFile()) {
    const links = checkLinks(index)
      .map((target) => relative(canonical, target))
      .map((target) => /^([a-z0-9-]+)[/\\]SKILL\.md$/.exec(target)?.[1])
      .filter((name): name is string => name !== undefined);
    for (const name of names) {
      if (links.filter((link) => link === name).length !== 1) {
        report(index, `must index ${name} exactly once`);
      }
    }
    for (const link of links) {
      if (link && !names.has(link))
        report(index, `unknown indexed skill: ${link}`);
    }
  } else report(index, "missing skill index");

  const evalPath = join(canonical, "evals.json");
  try {
    if (!lstatSync(evalPath).isFile()) throw new Error("not a real file");
    const data: unknown = JSON.parse(readFileSync(evalPath, "utf8"));
    if (!object(data) || data.version !== 1 || !Array.isArray(data.cases))
      throw new Error("bad cases");
    const ids = new Set<string>();
    const owners = new Set<string>();
    for (const item of data.cases) {
      if (
        !object(item) ||
        !nonempty(item.id) ||
        !validName.test(item.id) ||
        !validPrompt(item.prompt) ||
        !nonempty(item.owner) ||
        !strings(item.evidence) ||
        !strings(item.forbidden)
      ) {
        report(evalPath, "invalid evaluation case");
        continue;
      }
      if (ids.has(item.id)) report(evalPath, `duplicate case: ${item.id}`);
      ids.add(item.id);
      if (item.owner !== "none" && !names.has(item.owner))
        report(evalPath, `unknown owner: ${item.owner}`);
      owners.add(item.owner);
    }
    for (const name of names) {
      if (!owners.has(name))
        report(evalPath, `missing positive case for ${name}`);
    }
    if (!owners.has("none")) report(evalPath, "missing no-skill case");
  } catch {
    report(evalPath, "missing or malformed evaluation cases");
  }
  return errors;
}

if (import.meta.main) {
  const errors = checkMdeSkills(resolve(import.meta.dir, ".."));
  if (errors.length) {
    for (const error of errors) console.error(error);
    process.exitCode = 1;
  } else
    console.log(
      "MDE skill metadata, mirrors, references and evaluation cases passed.",
    );
}
