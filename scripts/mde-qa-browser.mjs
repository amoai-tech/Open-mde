import { strict as assert } from "node:assert";
import { realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { verifyNativeRendering } from "./mde-qa-rendering.mjs";

// Deliberately development-only: this runner creates persistent QA conversations.
const base = "https://mde-openbot-development.up.railway.app";
const require = createRequire(import.meta.url);
let step = "configuration";

function config(env, rendering) {
  if (rendering) {
    if (!env.QA2_TEST_EMAIL?.trim())
      throw new Error("Missing QA variables: QA2_TEST_EMAIL");
    return [
      {
        email: env.QA2_TEST_EMAIL.trim().toLowerCase(),
        state:
          env.QA2_TEST_STORAGE_STATE ||
          join(homedir(), ".local", "state", "mde-qa", "account2.json"),
      },
    ];
  }
  const required = ["QA_TEST_EMAIL", "QA2_TEST_EMAIL"];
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

async function verifyIdentity(ctx, account, label) {
  step = `${label}: native identity`;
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
}

async function verifyViewport(page, label, width) {
  step = `${label}: ${width}px layout`;
  await page.setViewportSize({ width, height: 900 });
  await page.reload({ waitUntil: "domcontentloaded", timeout: 20000 });
  await page
    .getByText("Ask MDE", { exact: true })
    .first()
    .waitFor({ timeout: 20000 });
  const fit = await page.evaluate(async () => {
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    return document.documentElement.scrollWidth <= window.innerWidth + 1;
  });
  assert(fit, `${label}: horizontal overflow at ${width}`);
}

async function verifySessionPage(ctx, identity, subject, label) {
  step = `${label}: open page`;
  const page = await ctx.newPage();
  step = `${label}: navigation`;
  await page.goto(base, { waitUntil: "domcontentloaded", timeout: 20000 });
  step = `${label}: Ask MDE visibility`;
  await page
    .getByText("Ask MDE", { exact: true })
    .first()
    .waitFor({ timeout: 20000 });
  step = `${label}: refresh`;
  await page.reload({ waitUntil: "domcontentloaded", timeout: 20000 });
  step = `${label}: Ask MDE visibility after refresh`;
  await page
    .getByText("Ask MDE", { exact: true })
    .first()
    .waitFor({ timeout: 20000 });
  assert.equal(
    await identity(),
    subject,
    `${label}: identity changed after refresh`,
  );
  for (const width of [1440, 390]) await verifyViewport(page, label, width);
  console.log(
    label +
      ": native identity, Ask MDE visibility, refresh, 1440/390px width PASS",
  );
}

async function verify(
  browser,
  account,
  label,
  rendering = false,
  renderingOptions = {},
) {
  step = `${label}: open browser context`;
  const ctx = await browser.newContext({
    storageState: account.state,
    viewport: { width: 1440, height: 900 },
  });
  try {
    const identity = () => verifyIdentity(ctx, account, label);
    const subject = await identity();
    if (rendering) {
      await verifyNativeRendering(ctx, base, renderingOptions, (value) => {
        step = value;
      });
      assert(
        (await identity()) === subject,
        "QA identity changed during rendering",
      );
    } else {
      await verifySessionPage(ctx, identity, subject, label);
    }
    return subject;
  } finally {
    await ctx.close();
  }
}

async function main() {
  if (process.argv.length === 3 && process.argv[2] === "--help") {
    console.log(
      "Development-only QA: default checks two distinct sessions; --rendering uses one QA account and is NOT isolation proof. --check-config checks configuration only. --rendering [--research | --scenario one|ten|research] [--repeat 1–10]. Use separate flag values.",
    );
    return;
  }
  assert(
    !process.argv
      .slice(2)
      .some(
        (arg) => arg.startsWith("--scenario=") || arg.startsWith("--repeat="),
      ),
    "Use separate flag and value for --scenario and --repeat",
  );
  const rendering = process.argv.includes("--rendering");
  const research = process.argv.includes("--research");
  assert(!research || rendering, "--research requires --rendering");
  const value = (flag) => {
    const index = process.argv.indexOf(flag);
    if (index < 0) return undefined;
    const next = process.argv[index + 1];
    assert(next && !next.startsWith("--"), `${flag} requires a value`);
    return next;
  };
  const scenario = value("--scenario");
  const repeatText = value("--repeat");
  assert(
    !research || !scenario || scenario === "research",
    "--research can only be combined with --scenario research or no scenario",
  );
  assert(
    rendering || (!scenario && !repeatText),
    "Scenario and repeat require --rendering",
  );
  assert(
    !scenario || ["one", "ten", "research"].includes(scenario),
    "Unknown rendering scenario",
  );
  const repeat = Number(repeatText ?? "1");
  assert(
    Number.isInteger(repeat) && repeat >= 1 && repeat <= 10,
    "Repeat must be an integer from 1 to 10",
  );
  const accounts = config(process.env, rendering);
  console.log(
    rendering
      ? "QA configuration: one rendering QA account (not isolation proof)"
      : "QA configuration: two email variables present; distinct accounts",
  );
  if (rendering) {
    console.log("Rendering only: two-account isolation checks NOT RUN");
    console.log(
      `Rendering selection: scenario=${scenario ?? "all"} repeat=${repeat}`,
    );
  }
  if (process.argv.includes("--check-config")) return;
  step = "private browser state";
  const fingerprints = accounts.map((account) => privateState(account.state));
  assert(
    rendering || fingerprints[0] !== fingerprints[1],
    "Browser state files must not refer to the same file",
  );
  step = "load Playwright";
  const { chromium } = require("playwright-core");
  step = "launch Chrome";
  const browser = await chromium.launch({
    ...(process.env.QA_CHROME_PATH
      ? { executablePath: process.env.QA_CHROME_PATH }
      : { channel: "chrome" }),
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
    if (rendering) {
      await verify(browser, accounts[0], "QA account 2", true, {
        research,
        scenario,
        repeat,
      });
      console.log(
        "Native rendering QA passed. QA conversations retained for replay; business side effects and two-account isolation not verified.",
      );
      return;
    }
    const first = await verify(browser, accounts[0], "QA account 1");
    const second = await verify(browser, accounts[1], "QA account 2");
    step = "compare native subjects";
    assert.notEqual(first, second, "Native subjects must be different");
    console.log(
      "Distinct native subjects verified. No business writes performed.",
    );
  } finally {
    await browser.close();
  }
}

// Session replay does not need passwords. Complete native Google sign-in
// manually in dedicated QA browser contexts. Keep state files private and
// outside the repository. Never inject passwords or log session state.
main().catch((error) => {
  // Avoid printing arbitrary Playwright/network error bodies or session values.
  if (
    error instanceof assert.AssertionError ||
    /^Missing QA variables:/.test(error?.message ?? "")
  ) {
    console.error(`${step}: ${error.message}`);
  } else if (step === "private browser state" && error?.code === "ENOENT") {
    console.error(
      "QA browser state missing: supply the required existing private authenticated state file(s).",
    );
  } else {
    const kind = ["TimeoutError", "SyntaxError", "TypeError", "Error"].includes(
      error?.name,
    )
      ? error.name
      : "UnknownError";
    console.error(`QA browser verification failed at ${step} (${kind}).`);
    if (step === "launch Chrome") {
      console.error(
        "Install Google Chrome or set QA_CHROME_PATH to its executable.",
      );
    }
  }
  process.exitCode = 1;
});
