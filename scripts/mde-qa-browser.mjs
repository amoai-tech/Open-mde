import { strict as assert } from "node:assert";
import { realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const defaultBase = "https://mde-openbot-development.up.railway.app";
const require = createRequire(import.meta.url);
let step = "configuration";

export function qaBase(env) {
  let url;
  try {
    url = new URL(env.QA_BASE_URL ?? defaultBase);
  } catch {
    assert.fail("QA_BASE_URL must be an HTTPS origin");
  }
  assert(
    url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash,
    "QA_BASE_URL must be an HTTPS origin",
  );
  return url.origin;
}

export function nativeSubject(data, email, label) {
  const person = data?.person;
  assert(
    person &&
      typeof person.id === "string" &&
      person.id.trim() &&
      person.revoked === false,
    `${label}: invalid native identity`,
  );
  assert(
    typeof person.email === "string" && person.email.toLowerCase() === email,
    `${label}: wrong QA account`,
  );
  return person.id;
}

// Select the caller-visible package identity, not a name collision or home-page
// card. The discovery home deliberately displays a default-recipient sentence
// instead of a standalone Ask MDE label.
export function nativeAskMdeId(bots, label) {
  assert(Array.isArray(bots), `${label}: invalid bot roster`);
  const matches = bots.filter((bot) => bot?.packageBotId === "ask-mde");
  assert(matches.length === 1, `${label}: expected one package Ask MDE bot`);
  const bot = matches[0];
  assert(
    typeof bot.id === "string" &&
      bot.id.trim() &&
      bot.name === "Ask MDE" &&
      bot.systemOwned === true,
    `${label}: invalid package Ask MDE bot`,
  );
  return bot.id;
}

async function callerAskMde(ctx, base, label) {
  const bots = [];
  const seen = new Set();
  let cursor;
  do {
    const url = new URL(`${base}/api/v2/organizations/default/bots`);
    url.searchParams.set("limit", "100");
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await ctx.request.get(url.toString(), {
      failOnStatusCode: false,
      maxRedirects: 0,
      timeout: 15000,
    });
    assert.equal(response.status(), 200, `${label}: bot roster denied`);
    const data = await response.json();
    assert(Array.isArray(data?.bots), `${label}: invalid bot roster`);
    bots.push(...data.bots);
    cursor = data.nextCursor;
    assert(
      cursor == null ||
        (typeof cursor === "string" && cursor.length > 0 && !seen.has(cursor)),
      `${label}: invalid bot roster cursor`,
    );
    if (cursor) seen.add(cursor);
  } while (cursor);
  return nativeAskMdeId(bots, label);
}

function config(env) {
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

async function verify(browser, account, label, base) {
  step = `${label}: open browser context`;
  const ctx = await browser.newContext({
    storageState: account.state,
    viewport: { width: 1440, height: 900 },
  });
  try {
    const identity = async () => {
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
      return nativeSubject(await response.json(), account.email, label);
    };
    const subject = await identity();
    step = `${label}: caller-visible Ask MDE roster`;
    const botId = await callerAskMde(ctx, base, label);
    step = `${label}: open page`;
    const page = await ctx.newPage();
    step = `${label}: navigation`;
    await page.goto(base, { waitUntil: "domcontentloaded", timeout: 20000 });
    step = `${label}: Ask MDE visibility`;
    await page
      .getByText("Questions go to Ask MDE by default.", { exact: false })
      .waitFor({ timeout: 20000 });
    step = `${label}: refresh`;
    await page.reload({ waitUntil: "domcontentloaded", timeout: 20000 });
    step = `${label}: Ask MDE visibility after refresh`;
    await page
      .getByText("Questions go to Ask MDE by default.", { exact: false })
      .waitFor({ timeout: 20000 });
    assert(
      (await identity()) === subject,
      `${label}: identity changed after refresh`,
    );
    step = `${label}: bot identity after refresh`;
    assert(
      (await callerAskMde(ctx, base, label)) === botId,
      `${label}: package bot changed after refresh`,
    );
    for (const width of [1440, 390]) {
      step = `${label}: ${width}px layout`;
      await page.setViewportSize({ width, height: 900 });
      await page.reload({ waitUntil: "domcontentloaded", timeout: 20000 });
      await page
        .getByText("Questions go to Ask MDE by default.", { exact: false })
        .waitFor({ timeout: 20000 });
      const fit = await page.evaluate(async () => {
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        return document.documentElement.scrollWidth <= window.innerWidth + 1;
      });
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
  const base = qaBase(process.env);
  const accounts = config(process.env);
  console.log(
    "QA configuration: two email variables present; distinct accounts",
  );
  if (process.argv.includes("--check-config")) return;
  step = "private browser state";
  const fingerprints = accounts.map((account) => privateState(account.state));
  assert(
    fingerprints[0] !== fingerprints[1],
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
    const first = await verify(browser, accounts[0], "QA account 1", base);
    const second = await verify(browser, accounts[1], "QA account 2", base);
    step = "compare native subjects";
    assert(first !== second, "Native subjects must be different");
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
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    // Avoid printing arbitrary Playwright/network error bodies or session values.
    if (
      error instanceof assert.AssertionError ||
      /^Missing QA variables:/.test(error?.message ?? "")
    ) {
      console.error(`${step}: ${error.message}`);
    } else if (step === "private browser state" && error?.code === "ENOENT") {
      console.error(
        "QA browser state missing: supply two existing private authenticated state files.",
      );
    } else {
      const kind = [
        "TimeoutError",
        "SyntaxError",
        "TypeError",
        "Error",
      ].includes(error?.name)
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
