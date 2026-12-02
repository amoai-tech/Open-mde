import { describe, expect, test } from "bun:test";

const runner = new URL("../scripts/mde-qa-browser.mjs", import.meta.url)
  .pathname;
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
