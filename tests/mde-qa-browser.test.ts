import { describe, expect, test } from "bun:test";
import { setDefaultTimeout } from "bun:test";
setDefaultTimeout(15_000);

import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const runner = fileURLToPath(
  new URL("../scripts/mde-qa-browser.mjs", import.meta.url),
);
const emails = {
  QA_TEST_EMAIL: "qa-one@example.invalid",
  QA2_TEST_EMAIL: "qa-two@example.invalid",
};

function check(
  env: Record<string, string>,
  configOnly = true,
  flags: string[] = [],
) {
  const result = Bun.spawnSync(
    [
      process.execPath,
      runner,
      ...(configOnly ? ["--check-config"] : []),
      ...flags,
    ],
    {
      env: {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "",
        ...env,
      },
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  return {
    code: result.exitCode,
    output: result.stdout.toString() + result.stderr.toString(),
  };
}

describe("MDE QA session replay configuration", () => {
  test("two emails suffice without passwords", () => {
    const result = check(emails);
    expect(result.code).toBe(0);
    expect(result.output).toContain("two email variables present");
  });
  test("missing email fails closed", () => {
    const result = check({ QA_TEST_EMAIL: emails.QA_TEST_EMAIL });
    expect(result.code).not.toBe(0);
    expect(result.output).toContain("Missing QA variables: QA2_TEST_EMAIL");
  });
  test("same account with different casing fails closed", () => {
    const result = check({
      ...emails,
      QA2_TEST_EMAIL: emails.QA_TEST_EMAIL.toUpperCase(),
    });
    expect(result.code).not.toBe(0);
    expect(result.output).toContain("Two distinct QA identities required");
  });
  test("shared browser state path fails closed", () => {
    const result = check({
      ...emails,
      QA_TEST_STORAGE_STATE: "/tmp/same.json",
      QA2_TEST_STORAGE_STATE: "/tmp/same.json",
    });
    expect(result.code).not.toBe(0);
    expect(result.output).toContain("Separate browser state files required");
  });
  test("missing private state fails without attempting login", () => {
    const result = check(
      {
        ...emails,
        QA_TEST_STORAGE_STATE: "/nonexistent/mde-qa/account1.json",
        QA2_TEST_STORAGE_STATE: "/nonexistent/mde-qa/account2.json",
      },
      false,
    );
    expect(result.code).not.toBe(0);
    expect(result.output).toContain("QA browser state missing");
  });
});

function withPrivateStateFixtures(run: (home: string, root: string) => void) {
  const home = mkdtempSync(join(tmpdir(), "mde-qa-test-"));
  const root = join(home, ".local", "state", "mde-qa");
  try {
    mkdirSync(root, { recursive: true, mode: 0o700 });
    run(home, root);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

describe("MDE QA state safety and diagnostics", () => {
  test.skipIf(process.platform === "win32")(
    "rejects a readable-by-others state file",
    () => {
      withPrivateStateFixtures((home, root) => {
        const state = join(root, "account1.json");
        writeFileSync(state, "{}");
        chmodSync(state, 0o644);
        const result = check({ ...emails, HOME: home }, false);
        expect(result.code).not.toBe(0);
        expect(result.output).toContain(
          "QA state must be a private regular file",
        );
      });
    },
  );

  test.skipIf(process.platform === "win32")(
    "rejects a private file outside the QA directory",
    () => {
      withPrivateStateFixtures((home) => {
        const state = join(home, "outside.json");
        writeFileSync(state, "{}", { mode: 0o600 });
        const result = check(
          { ...emails, HOME: home, QA_TEST_STORAGE_STATE: state },
          false,
        );
        expect(result.code).not.toBe(0);
        expect(result.output).toContain(
          "QA state must be stored under the private local state directory",
        );
      });
    },
  );

  test.skipIf(process.platform === "win32")(
    "missing Chrome reports the launch step without echoing its path",
    () => {
      withPrivateStateFixtures((home, root) => {
        for (const name of ["account1.json", "account2.json"]) {
          writeFileSync(join(root, name), "{}", { mode: 0o600 });
        }
        const missingChrome = join(home, "private-missing-chrome");
        const result = check(
          { ...emails, HOME: home, QA_CHROME_PATH: missingChrome },
          false,
        );
        expect(result.code).not.toBe(0);
        expect(result.output).toContain(
          "QA browser verification failed at launch Chrome",
        );
        expect(result.output).toContain(
          "Install Google Chrome or set QA_CHROME_PATH",
        );
        expect(result.output).not.toContain(missingChrome);
      });
    },
  );
});

describe("Opt-in native rendering QA", () => {
  test("one explicitly selected QA account is allowed only in rendering mode", () => {
    const result = check({ QA2_TEST_EMAIL: emails.QA2_TEST_EMAIL }, true, [
      "--rendering",
    ]);
    expect(result.code).toBe(0);
    expect(result.output).toContain(
      "one rendering QA account (not isolation proof)",
    );
    expect(check({ QA2_TEST_EMAIL: emails.QA2_TEST_EMAIL }).code).not.toBe(0);
  });
  test("rendering mode still requires an explicit QA identity", () => {
    const result = check({}, true, ["--rendering"]);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain("Missing QA variables: QA2_TEST_EMAIL");
  });
  test("research cannot be enabled on the default session replay", () => {
    const result = check(emails, true, ["--research"]);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain("--research requires --rendering");
  });
});

test("independent rendering scenario and repetition are validated before network access", () => {
  const env = { QA2_TEST_EMAIL: emails.QA2_TEST_EMAIL };
  const ok = check(env, true, [
    "--rendering",
    "--scenario",
    "research",
    "--repeat",
    "3",
  ]);
  expect(ok.code).toBe(0);
  expect(ok.output).toContain("scenario=research repeat=3");
  for (const [flags, message] of [
    [["--rendering", "--scenario", "wrong"], "Unknown rendering scenario"],
    [["--rendering", "--repeat", "0"], "Repeat must be an integer"],
    [["--rendering", "--repeat", "11"], "Repeat must be an integer"],
    [["--rendering", "--scenario"], "--scenario requires a value"],
    [["--scenario", "one"], "Scenario and repeat require --rendering"],
    [["--rendering", "--scenario=one"], "Use separate flag and value"],
    [["--rendering", "--repeat=3"], "Use separate flag and value"],
    [
      ["--rendering", "--research", "--scenario", "one"],
      "--research can only be combined with --scenario research or no scenario",
    ],
    [
      ["--rendering", "--research", "--scenario", "ten"],
      "--research can only be combined with --scenario research or no scenario",
    ],
  ] as const) {
    const result = check(env, true, [...flags]);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain(message);
  }
});

test("help explicitly distinguishes one-account rendering from two-account checks", () => {
  const result = check({}, false, ["--help"]);
  expect(result.code).toBe(0);
  expect(result.output).toContain("NOT isolation proof");
  expect(result.output).toContain("--check-config checks configuration only");
});
