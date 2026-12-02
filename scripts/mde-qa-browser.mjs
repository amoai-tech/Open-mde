import { strict as assert } from "node:assert";
import { realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { isAbsolute, join, relative } from "node:path";

const base = "https://mde-openbot-development.up.railway.app";
const require = createRequire(import.meta.url);

function config(env) {
  const required = [
    "QA_TEST_EMAIL",
    "QA_TEST_PASSWORD",
    "QA2_TEST_EMAIL",
    "QA2_TEST_PASSWORD",
  ];
  const missing = required.filter((name) => !env[name]?.trim());
  if (missing.length)
    throw new Error(`Missing QA variables: ${missing.join(", ")}`);
  const emails = [
    env.QA_TEST_EMAIL.trim().toLowerCase(),
    env.QA2_TEST_EMAIL.trim().toLowerCase(),
  ];
  assert(emails[0] !== emails[1], "Two distinct QA identities required");
  const root = join(homedir(), ".local", "state", "mde-qa");
  const states = [
    env.QA_TEST_STORAGE_STATE || join(root, "account1.json"),
    env.QA2_TEST_STORAGE_STATE || join(root, "account2.json"),
  ];
  assert(states[0] !== states[1], "Separate browser state files required");
  return emails.map((email, i) => ({ email, state: states[i] }));
}

function privateState(file) {
  const info = statSync(file);
  const root = realpathSync(join(homedir(), ".local", "state", "mde-qa"));
  const relativePath = relative(root, realpathSync(file));
  assert(
    relativePath && !relativePath.startsWith("..") && !isAbsolute(relativePath),
    "QA state must be stored under the private local state directory",
  );
  assert(
    info.isFile() && (info.mode & 0o077) === 0,
    "QA state must be a private regular file",
  );
  if (process.getuid)
    assert(
      info.uid === process.getuid(),
      "QA state must belong to the current user",
    );
  return [info.dev, info.ino].join(":");
}

async function verify(browser, account, label) {
  const ctx = await browser.newContext({
    storageState: account.state,
    viewport: { width: 1440, height: 900 },
  });
  try {
    const identity = async () => {
      const response = await ctx.request.get(
        `${base}/api/v2/organizations/default/people/me`,
        {
          failOnStatusCode: false,
          maxRedirects: 0,
          timeout: 15000,
        },
      );
      assert.equal(
        response.status(),
        200,
        `${label}: native identity request denied`,
      );
      const { person } = await response.json();
      assert(
        person && typeof person.id === "string" && person.revoked === false,
        `${label}: invalid native identity`,
      );
      assert(
        typeof person.email === "string" &&
          person.email.toLowerCase() === account.email,
        `${label}: wrong QA account`,
      );
      return person.id;
    };
    const subject = await identity();
    const page = await ctx.newPage();
    await page.goto(base, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page
      .getByText("Ask MDE", { exact: true })
      .first()
      .waitFor({ timeout: 20000 });
    await page.reload({ waitUntil: "domcontentloaded", timeout: 20000 });
    await page
      .getByText("Ask MDE", { exact: true })
      .first()
      .waitFor({ timeout: 20000 });
    assert.equal(
      await identity(),
      subject,
      `${label}: identity changed after refresh`,
    );
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const fit = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      assert(fit, `${label}: horizontal overflow at ${width}`);
    }
    console.log(
      label +
        ": native identity, Ask MDE visibility, refresh, 1440/390px width PASS",
    );
    return subject;
  } finally {
    await ctx.close();
  }
}

async function main() {
  const accounts = config(process.env);
  console.log("QA configuration: four variables present; distinct accounts");
  if (process.argv.includes("--check-config")) return;
  const fingerprints = accounts.map((account) => privateState(account.state));
  assert(
    fingerprints[0] !== fingerprints[1],
    "Browser state files must not refer to the same file",
  );
  const { chromium } = require("playwright-core");
  const browser = await chromium.launch({
    executablePath: process.env.QA_CHROME_PATH || "/usr/bin/google-chrome",
    headless: true,
    env: Object.fromEntries(
      [
        "PATH",
        "HOME",
        "LANG",
        "LC_ALL",
        "TZ",
        "DISPLAY",
        "XDG_RUNTIME_DIR",
        "XDG_CONFIG_HOME",
        "XDG_CACHE_HOME",
        "TMPDIR",
      ]
        .filter((name) => process.env[name] !== undefined)
        .map((name) => [name, process.env[name]]),
    ),
  });
  try {
    const first = await verify(browser, accounts[0], "QA account 1");
    const second = await verify(browser, accounts[1], "QA account 2");
    assert.notEqual(first, second, "Native subjects must be different");
    console.log(
      "Distinct native subjects verified. No business writes performed.",
    );
  } finally {
    await browser.close();
  }
}

// Passwords are checked for availability only. Native Google sign-in must be
// completed normally in dedicated QA browser contexts. Never inject passwords,
// export them, or log session state. The local runner accepts existing private
// Playwright storage-state files; never commit them.
main().catch((error) => {
  // Avoid printing arbitrary Playwright/network error bodies or session values.
  if (
    error instanceof assert.AssertionError ||
    /^Missing QA variables:/.test(error?.message ?? "")
  ) {
    console.error(error.message);
  } else if (error?.code === "ENOENT") {
    console.error(
      "QA browser state missing: supply two existing private authenticated state files.",
    );
  } else {
    console.error(
      "QA browser verification failed; inspect redacted local diagnostics.",
    );
  }
  process.exitCode = 1;
});
