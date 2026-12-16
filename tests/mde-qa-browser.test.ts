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
import {
  nativeAskMdeId,
  nativeSubject,
  qaBase,
} from "../scripts/mde-qa-browser.mjs";

const runner = fileURLToPath(
  new URL("../scripts/mde-qa-browser.mjs", import.meta.url),
);
const emails = {
  QA_TEST_EMAIL: "qa-one@example.invalid",
  QA2_TEST_EMAIL: "qa-two@example.invalid",
};

function check(env: Record<string, string>, configOnly = true) {
  const result = Bun.spawnSync(
    [process.execPath, runner, ...(configOnly ? ["--check-config"] : [])],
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

describe("QA target and identity response validation", () => {
  test("uses the development default or an explicit HTTPS origin", () => {
    expect(qaBase({})).toBe("https://mde-openbot-development.up.railway.app");
    expect(qaBase({ QA_BASE_URL: "https://qa.example.invalid/" })).toBe(
      "https://qa.example.invalid",
    );
  });
  test("rejects insecure or malformed target configuration", () => {
    for (const url of [
      "http://qa.example.invalid",
      "not a URL",
      "https://qa.example.invalid/path",
      "https://qa.example.invalid/?x=1",
      "https://qa.example.invalid/#x",
      "https://user:pass@qa.example.invalid",
    ]) {
      expect(() => qaBase({ QA_BASE_URL: url })).toThrow(
        "QA_BASE_URL must be an HTTPS origin",
      );
    }
  });
  test("rejects malformed identity without leaking response values", () => {
    for (const body of [
      null,
      undefined,
      {},
      { person: null },
      { person: { id: "", revoked: false } },
      { person: { id: "fixture", revoked: true } },
    ]) {
      expect(() =>
        nativeSubject(body, emails.QA_TEST_EMAIL, "QA account 1"),
      ).toThrow("invalid native identity");
    }
  });
  test("requires the expected authenticated account", () => {
    const person = {
      id: "fixture",
      email: emails.QA_TEST_EMAIL,
      revoked: false,
    };
    expect(
      nativeSubject({ person }, emails.QA_TEST_EMAIL, "QA account 1"),
    ).toBe("fixture");
    expect(() =>
      nativeSubject({ person }, emails.QA2_TEST_EMAIL, "QA account 2"),
    ).toThrow("wrong QA account");
  });
});

describe("QA package Ask MDE identity", () => {
  const bot = {
    id: "fixture-package",
    packageBotId: "ask-mde",
    name: "Ask MDE",
    systemOwned: true,
  };
  test("uses the unique package identity rather than the display name", () => {
    expect(
      nativeAskMdeId(
        [{ id: "other", name: "Ask MDE", packageBotId: null }, bot],
        "QA",
      ),
    ).toBe("fixture-package");
  });
  test("rejects missing, duplicate, malformed or non-system package bots", () => {
    for (const roster of [
      null,
      [{ id: "other", name: "Ask MDE" }],
      [bot, { ...bot, id: "duplicate" }],
      [{ ...bot, id: "" }],
      [{ ...bot, systemOwned: false }],
    ]) {
      expect(() => nativeAskMdeId(roster, "QA")).toThrow();
    }
  });
});
