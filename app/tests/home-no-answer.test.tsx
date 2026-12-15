import { afterAll, beforeAll, describe, expect } from "bun:test";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Browser, BrowserType, Page, Route } from "playwright-core";
import { compile } from "tailwindcss";
import { expectSettled } from "../../tests/support/settled-read";
import { BROWSER_TEARDOWN_MS } from "./browser-teardown";
import { still } from "./page-still";
import { test } from "./renderer-crash";

/**
 * A message sent from home when OpenBot doesn't answer.
 *
 * FOUND IN OPENBOT DESKTOP, moving to OpenBot Cloud: "hello world" sent from home got no answer, and
 * the line under the composer said "Load failed", the Mac window's own words for a request that got
 * none ("Failed to fetch" in Chromium). Every screen that showed a failed request's message showed
 * the browser's words the same way. Now the request says OpenBot's sentence.
 *
 * In a real browser, through the app's own home route, composer and start sequence: the message is
 * routed to a Bot, and the request that creates its conversation is failed at the network, as a
 * server that went away fails it. Home takes the words back and says under the composer what
 * happened, in OpenBot's words, in Chromium and in WebKit, the engine the Mac window draws with.
 *
 *   OPENBOT_APP_BROWSER=1 bun test app/tests/home-no-answer.test.tsx
 *
 * Chromium by default; OPENBOT_APP_ENGINES=chromium,webkit adds WebKit, as CI runs it. With
 * OPENBOT_APP_SHOTS=<dir> the screen is saved as home-no-answer-<engine>-<theme>.png, light and dark.
 */
const asked = process.env.OPENBOT_APP_BROWSER === "1";
const shots = process.env.OPENBOT_APP_SHOTS;
const engines = (process.env.OPENBOT_APP_ENGINES ?? "chromium")
  .split(",")
  .map((engine) => engine.trim())
  .filter((engine) => engine === "chromium" || engine === "webkit") as (
  | "chromium"
  | "webkit"
)[];

const APP = join(import.meta.dir, "..");
const ORIGIN = "http://openbot.test";
const ORGANIZATION = "/api/v2/organizations/default";
const CONVERSATIONS = `${ORGANIZATION}/conversations`;
const ROUTE = `${CONVERSATIONS}/route`;
const THEMES = ["light", "dark"] as const;
type Theme = (typeof THEMES)[number];

/** The vendored marks as data URIs, as Vite's `import.meta.glob` hands them to `@/lib/marks`. */
function marksModule(): string {
  const dir = join(APP, "..", "shared", "marks");
  const marks = Object.fromEntries(
    readdirSync(dir)
      .filter((file) => file.endsWith(".svg"))
      .map((file) => [
        file.replace(".svg", ""),
        `data:image/svg+xml;base64,${readFileSync(join(dir, file)).toString("base64")}`,
      ]),
  );
  return `const marks = ${JSON.stringify(marks)}; export const markFor = (id) => (id && marks[id]) || null;`;
}

async function bundle(): Promise<string> {
  const built = await Bun.build({
    entrypoints: [join(import.meta.dir, "home-no-answer.fixture.tsx")],
    target: "browser",
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    // The chat loads a map library only when a Bot draws a map. Nothing here does.
    external: ["maplibre-gl"],
    plugins: [
      {
        name: "marks",
        setup(build) {
          build.onResolve({ filter: /^@\/lib\/marks$/ }, () => ({
            path: "marks",
            namespace: "marks",
          }));
          build.onLoad({ filter: /.*/, namespace: "marks" }, () => ({
            contents: marksModule(),
            loader: "js",
          }));
        },
      },
    ],
  });
  if (!built.success) throw new AggregateError(built.logs, "bundle failed");
  const script = built.outputs.find((output) => output.kind === "entry-point");
  if (!script) throw new Error("bundle has no entry point");
  return script.text();
}

/** The directory of an installed package, from the app or the repository root. */
function packageDir(name: string): string {
  const dir = [
    join(APP, "node_modules", name),
    join(APP, "..", "node_modules", name),
  ].find(existsSync);
  if (!dir) throw new Error(`no package ${name}`);
  return dir;
}

/** Where `@import "<package>[/<file>]"` lands, by the package's `style` export as Vite reads it. */
function packageStylesheet(id: string): string {
  const parts = id.split("/");
  const name = id.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
  const dir = packageDir(name);
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const subpath = `.${id.slice(name.length)}`;
  const entry = pkg.exports?.[subpath];
  const file =
    typeof entry === "string"
      ? entry
      : (entry?.style ?? entry?.default ?? pkg.main ?? "index.css");
  return join(dir, file);
}

/** The app's stylesheet, built by Tailwind for these classes, as the app's build does. */
async function stylesheet(classes: string[]): Promise<string> {
  const tailwind = dirname(Bun.resolveSync("tailwindcss/package.json", APP));
  const entry = join(APP, "src", "styles.css");
  const compiler = await compile(readFileSync(entry, "utf8"), {
    base: dirname(entry),
    loadStylesheet: async (id, base) => {
      const path =
        id === "tailwindcss"
          ? join(tailwind, "index.css")
          : id.startsWith(".")
            ? join(base, id)
            : packageStylesheet(id);
      return { path, base: dirname(path), content: readFileSync(path, "utf8") };
    },
  });
  return compiler.build(classes);
}

const browsers = new Map<string, Browser>();
let script: string;

beforeAll(async () => {
  if (!asked) return;
  script = await bundle();
  const playwright = await import("playwright-core");
  for (const engine of engines) {
    const type: BrowserType = playwright[engine];
    browsers.set(
      engine,
      // The CI job installs full Chromium without the headless shell.
      await type.launch(engine === "chromium" ? { channel: "chromium" } : {}),
    );
  }
}, 120_000);

afterAll(async () => {
  for (const browser of browsers.values()) await browser.close();
}, BROWSER_TEARDOWN_MS);

/** What the server was asked, and what never reached it. */
type Trail = {
  routed: number;
  unanswered: number;
  creates?: string[][];
  succeed?: boolean;
  committed?: Map<string, string>;
  keys?: string[];
  refusal?: number;
  delay?: number;
  malformed?: boolean;
  uploadGate?: Promise<void>;
  uploads?: number;
};

/**
 * One OpenBot's server, as far as home asks it: the message is routed to the Bot, and the request
 * that creates its conversation never gets an answer. The home page's other reads, which this is
 * not about, are the API's plain not found.
 */
async function answer(route: Route, trail: Trail) {
  const request = route.request();
  const path = new URL(request.url()).pathname;
  if (path === ROUTE && request.method() === "POST") {
    trail.routed += 1;
    return route.fulfill({
      json: {
        botId: trail.creates ? "other-bot" : "terra-bot",
        name: "Terra Bot",
        reason: "matched",
        fallback: false,
        viaMention: false,
      },
    });
  }
  if (
    path.startsWith(`${CONVERSATIONS}/`) &&
    path.endsWith("/attachments") &&
    request.method() === "POST" &&
    trail.uploadGate
  ) {
    trail.uploads = (trail.uploads ?? 0) + 1;
    await trail.uploadGate;
    return route.fulfill({
      status: 201,
      json: {
        id: "fixture-attachment",
        name: "requirements.txt",
        mimeType: "text/plain",
        sizeBytes: 12,
      },
    });
  }
  if (path === CONVERSATIONS && request.method() === "POST") {
    const botIds = request.postDataJSON().botIds as string[];
    trail.creates?.push(botIds);
    if (trail.delay)
      await new Promise((resolve) => setTimeout(resolve, trail.delay));
    if (trail.refusal)
      return route.fulfill({
        status: trail.refusal,
        headers: { "content-type": "application/problem+json" },
        json: { status: trail.refusal, detail: "Bot permission revoked." },
      });
    if (trail.committed && trail.keys) {
      const key = request.headers()["idempotency-key"];
      if (!key) throw new Error("Missing create key");
      trail.keys.push(key);
      let id = trail.committed.get(key);
      if (!id) {
        id = `committed-${trail.committed.size + 1}`;
        trail.committed.set(key, id);
      }
      if (!trail.succeed) return route.abort("failed");
      return route.fulfill({
        status: 201,
        json: {
          conversation: {
            id: trail.malformed ? " " : id,
            name: "Ask MDE",
            botIds,
            threadId: `thread-${id}`,
            active: true,
            lastMessageAt: null,
          },
        },
      });
    }
    if (trail.succeed)
      return route.fulfill({
        status: 201,
        json: {
          conversation: {
            id: "created-channel",
            name: "Ask MDE",
            botIds,
            threadId: "created-thread",
            active: true,
            lastMessageAt: null,
          },
        },
      });
    trail.unanswered += 1;
    return route.abort("failed");
  }
  return route.fulfill({
    status: 404,
    json: { status: 404, detail: "Not found." },
    headers: { "content-type": "application/problem+json" },
  });
}

async function open(
  engine: string,
  theme: Theme,
  trail: Trail,
  mde = false,
  width = 1280,
  missing = false,
  duplicate = false,
  locale = "en-US",
): Promise<Page> {
  const browser = browsers.get(engine);
  if (!browser) throw new Error(`no ${engine}`);
  const page = await browser.newPage({
    viewport: { width, height: 800 },
    colorScheme: theme,
    locale,
    reducedMotion: "reduce",
  });
  page.on("pageerror", (error) => console.error(error));
  const inter = join(packageDir("@fontsource-variable/inter"), "files");
  await page.route(`${ORIGIN}/**`, (route) => {
    const where = new URL(route.request().url()).pathname;
    if (where === "/screens.js")
      return route.fulfill({ contentType: "text/javascript", body: script });
    const font = join(inter, where.split("/").pop() ?? "");
    if (where.startsWith("/files/") && existsSync(font))
      return route.fulfill({ path: font });
    if (where.startsWith("/api/")) return answer(route, trail);
    return route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head><body><div id="root"></div><script type="module" src="/screens.js"></script></body></html>`,
    });
  });
  await page.goto(
    `${ORIGIN}/${mde ? `?mde=1${missing ? "&missing=1" : ""}${duplicate ? "&duplicate=1" : ""}` : ""}`,
  );
  return page;
}

/** Style the page for every class it draws now. */
async function style(page: Page) {
  const classes = await page.evaluate(() =>
    [...document.querySelectorAll("[class]")].flatMap((element) => [
      ...element.classList,
    ]),
  );
  await page.addStyleTag({ content: await stylesheet([...new Set(classes)]) });
  await page.evaluate(() => document.fonts.ready);
  await still(page);
}

/** Write in home's composer and send, as a person does. */
async function send(page: Page, text: string) {
  const box = page.getByRole("textbox", { name: "Message" });
  await box.click();
  await page.keyboard.type(text);
  await page.keyboard.press("Enter");
}

describe.skipIf(!asked)("A message sent from home that gets no answer", () => {
  for (const engine of engines)
    for (const theme of THEMES)
      test(`says so in OpenBot's words, never the browser's, in ${engine}, ${theme}`, async () => {
        const trail: Trail = { routed: 0, unanswered: 0 };
        const page = await open(engine, theme, trail);
        try {
          await send(page, "hello world");
          const line = page.getByRole("alert");
          await line.waitFor();
          // Back home, with the words back in the box to send again.
          expect(new URL(page.url()).pathname).toBe("/");
          await expectSettled(() =>
            page.getByRole("textbox", { name: "Message" }).textContent(),
          ).toBe("hello world");
          expect(trail).toEqual({ routed: 1, unanswered: 1 });
          if (shots) {
            await style(page);
            mkdirSync(shots, { recursive: true });
            await page.screenshot({
              path: join(shots, `home-no-answer-${engine}-${theme}.png`),
            });
          }
          const said = await line.textContent();
          expect(said).not.toContain("Load failed");
          expect(said).not.toContain("Failed to fetch");
          expect(said).toBe(
            "Couldn't reach OpenBot. Check your connection and try again.",
          );
        } finally {
          await page.close();
        }
      }, 60_000);
});

describe.skipIf(!asked)(
  "MDE discovery home in the native browser fixture",
  () => {
    for (const engine of engines)
      for (const theme of THEMES)
        test(`discovery prompts edit one draft without sending, ${engine}, ${theme}`, async () => {
          const trail: Trail = { routed: 0, unanswered: 0 };
          const width = theme === "light" ? 1440 : 390;
          const page = await open(engine, theme, trail, true, width);
          try {
            await page
              .getByRole("heading", { name: "Discover Medellín" })
              .waitFor();
            const topics = page.getByRole("region", {
              name: "Discovery topics",
            });
            await topics.waitFor();
            await style(page);
            await expectSettled(
              async () => await topics.getByRole("button").count(),
            ).toBe(6);
            await expectSettled(
              async () =>
                await page.getByRole("textbox", { name: "Message" }).count(),
            ).toBe(1);
            expect(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            ).toBe(true);
            const rentals = topics.getByRole("button", {
              name: "Add Rentals prompt",
            });
            expect(
              (await rentals.boundingBox())?.height,
            ).toBeGreaterThanOrEqual(44);
            await rentals.focus();
            await page.keyboard.press("Enter");
            const box = page.getByRole("textbox", { name: "Message" });
            await expectSettled(async () => await box.textContent()).toBe(
              "Find furnished apartments in Laureles.",
            );
            expect(trail).toEqual({ routed: 0, unanswered: 0 });
            if (shots) {
              mkdirSync(shots, { recursive: true });
              await page.screenshot({
                path: join(
                  shots,
                  `mde-discovery-${engine}-${width}-${theme}.png`,
                ),
              });
            }
            await page.getByRole("button", { name: "Send message" }).click();
            await page.getByRole("alert").waitFor();
            await expectSettled(async () => await box.textContent()).toBe(
              "Find furnished apartments in Laureles.",
            );
            expect(trail).toEqual({ routed: 0, unanswered: 1 });
          } finally {
            await page.close();
          }
        }, 60_000);
  },
);

describe.skipIf(!asked)("MDE Colombian Spanish discovery", () => {
  for (const engine of engines)
    for (const theme of THEMES)
      test(`Spanish starters edit a draft without sending, ${engine}, ${theme}`, async () => {
        const trail: Trail = { routed: 0, unanswered: 0 };
        const width = theme === "light" ? 768 : 390;
        const page = await open(
          engine,
          theme,
          trail,
          true,
          width,
          false,
          false,
          "es-CO",
        );
        try {
          await page
            .getByRole("heading", { name: "Descubre Medellín" })
            .waitFor();
          const topics = page.getByRole("region", {
            name: "Temas para descubrir",
          });
          await topics.waitFor();
          await style(page);
          expect(await topics.getAttribute("lang")).toBe("es");
          expect(await topics.getByRole("button").count()).toBe(6);
          expect(
            await page.getByRole("textbox", { name: "Message" }).count(),
          ).toBe(1);
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
          const rentals = topics.getByRole("button", {
            name: "Agregar pregunta de Alquileres",
          });
          expect((await rentals.boundingBox())?.height).toBeGreaterThanOrEqual(
            44,
          );
          await rentals.focus();
          await page.keyboard.press("Enter");
          const box = page.getByRole("textbox", { name: "Message" });
          const prompt = "Busca apartamentos amoblados en Laureles.";
          await expectSettled(async () => await box.textContent()).toBe(prompt);
          expect(trail).toEqual({ routed: 0, unanswered: 0 });
          if (shots) {
            mkdirSync(shots, { recursive: true });
            await page.screenshot({
              path: join(
                shots,
                `mde-discovery-es-${engine}-${width}-${theme}.png`,
              ),
            });
          }
          await page.getByRole("button", { name: "Send message" }).click();
          await page.getByRole("alert").waitFor();
          await expectSettled(async () => await box.textContent()).toBe(prompt);
          expect(trail).toEqual({ routed: 0, unanswered: 1 });
        } finally {
          await page.close();
        }
      }, 60_000);
});

describe.skipIf(!asked)("MDE Discover recipient", () => {
  for (const engine of engines)
    test(`edited shortcut starts exactly one Ask MDE conversation, ${engine}`, async () => {
      const trail: Trail = {
        routed: 0,
        unanswered: 0,
        creates: [],
        succeed: true,
      };
      const page = await open(engine, "light", trail, true, 1440);
      try {
        await page.getByRole("button", { name: "Add Rentals prompt" }).click();
        const box = page.getByRole("textbox", { name: "Message" });
        await box.fill("Find two-bedroom apartments under COP 3M.");
        expect(trail.creates).toEqual([]);
        expect(trail.routed).toBe(0);
        // Two synchronous presses exercise the native in-flight guard before rerender.
        await page
          .getByRole("button", { name: "Send message" })
          .evaluate((button) => {
            (button as HTMLButtonElement).click();
            (button as HTMLButtonElement).click();
          });
        await page.getByTestId("started-message").waitFor();
        expect(trail.creates).toEqual([["org-ask-mde"]]);
        expect(trail.routed).toBe(0);
        expect(new URL(page.url()).pathname).toBe("/channel/created-channel");
        await expectSettled(
          async () => await page.getByTestId("started-message").textContent(),
        ).toBe("Find two-bedroom apartments under COP 3M.");
      } finally {
        await page.close();
      }
    }, 60000);
});

describe.skipIf(!asked)("MDE Discover recovery and overrides", () => {
  for (const engine of engines) {
    test(`failed start restores text and held file, then retry keeps Ask MDE, ${engine}`, async () => {
      const trail: Trail = { routed: 0, unanswered: 0, creates: [] };
      const page = await open(engine, "dark", trail, true, 390);
      try {
        const box = page.getByRole("textbox", { name: "Message" });
        await page.getByRole("button", { name: "Add Rentals prompt" }).click();
        await page.locator('input[type="file"]').setInputFiles({
          name: "requirements.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("Two bedrooms"),
        });
        await page
          .getByRole("button", { name: /Remove requirements.txt/ })
          .waitFor();
        expect(trail.creates).toEqual([]);
        for (let attempt = 1; attempt <= 2; attempt++) {
          await page.getByRole("button", { name: "Send message" }).click();
          await page.getByRole("alert").waitFor();
          await expectSettled(async () => await box.textContent()).toBe(
            "Find furnished apartments in Laureles.",
          );
          await page
            .getByRole("button", { name: /Remove requirements.txt/ })
            .waitFor();
          expect(trail.creates).toEqual(
            Array.from({ length: attempt }, () => ["org-ask-mde"]),
          );
        }
        expect(trail.routed).toBe(0);
      } finally {
        await page.close();
      }
    }, 60000);
    test(`missing Ask MDE refuses an unaddressed send but preserves text, ${engine}`, async () => {
      const trail: Trail = { routed: 0, unanswered: 0, creates: [] };
      const page = await open(engine, "light", trail, true, 768, true);
      try {
        await send(page, "Find apartments");
        await page.getByRole("alert").waitFor();
        await expectSettled(
          async () => await page.getByRole("alert").textContent(),
        ).toContain("Ask MDE is unavailable");
        await expectSettled(
          async () =>
            await page.getByRole("textbox", { name: "Message" }).textContent(),
        ).toBe("Find apartments");
        expect(trail.creates).toEqual([]);
        expect(trail.routed).toBe(0);
      } finally {
        await page.close();
      }
    }, 60000);
    test(`explicit recipient survives a failed start and retry, ${engine}`, async () => {
      const trail: Trail = {
        routed: 0,
        unanswered: 0,
        creates: [],
        succeed: false,
      };
      const page = await open(engine, "light", trail, true, 320);
      try {
        const box = page.getByRole("textbox", { name: "Message" });
        await box.click();
        await page.keyboard.type("@Other");
        await page.getByRole("option", { name: /Other Bot/ }).click();
        await page.keyboard.type("hello");
        await page.getByRole("button", { name: "Send message" }).click();
        await page.getByRole("alert").waitFor();
        expect(trail.creates).toEqual([["other-bot"]]);
        await expectSettled(async () => await box.textContent()).toContain(
          "@Other Bot",
        );
        // The original chip must survive so editing the failed draft does not change its recipient.
        await box.press("End");
        await page.keyboard.type(" again");
        trail.succeed = true;
        await page.getByRole("button", { name: "Send message" }).click();
        await page.getByTestId("started-message").waitFor();
        expect(trail.creates).toEqual([["other-bot"], ["other-bot"]]);
        await expectSettled(
          async () => await page.getByTestId("started-message").textContent(),
        ).toContain("again");
      } finally {
        await page.close();
      }
    }, 60000);
  }
});

describe.skipIf(!asked)("MDE Discover review regressions", () => {
  for (const engine of engines) {
    for (const question of [
      "Is @provenzacafe open late?",
      "Events by @medellinjazz",
      "@Other Botany restaurant hours?",
      "Is @jazz open late?",
      "/home/sk apartments",
    ]) {
      test(`social handle stays with Ask MDE: ${question}, ${engine}`, async () => {
        const trail: Trail = {
          routed: 0,
          unanswered: 0,
          creates: [],
          succeed: true,
        };
        const page = await open(engine, "light", trail, true, 390);
        try {
          await page.getByRole("textbox", { name: "Message" }).fill(question);
          await page.getByRole("button", { name: "Send message" }).click();
          await page.getByTestId("started-message").waitFor();
          expect(trail.creates).toEqual([["org-ask-mde"]]);
          expect(trail.routed).toBe(0);
          await expectSettled(
            async () => await page.getByTestId("started-message").textContent(),
          ).toBe(question);
        } finally {
          await page.close();
        }
      }, 60000);
    }
    test(`duplicate Ask MDE keeps Discover and asks for an explicit choice, ${engine}`, async () => {
      const trail: Trail = { routed: 0, unanswered: 0, creates: [] };
      const page = await open(engine, "dark", trail, true, 390, false, true);
      try {
        await page.getByRole("textbox", { name: "Message" }).waitFor();
        await expectSettled(
          async () =>
            await page
              .getByRole("heading", { name: "Discover Medellín" })
              .count(),
        ).toBe(1);
        await expectSettled(
          async () =>
            await page
              .getByRole("region", { name: "Discovery topics" })
              .getByRole("button")
              .count(),
        ).toBe(6);
        await page.getByRole("button", { name: "Add Rentals prompt" }).click();
        await page.getByRole("button", { name: "Send message" }).click();
        await page.getByRole("alert").waitFor();
        await expectSettled(
          async () => await page.getByRole("alert").textContent(),
        ).toContain("More than one Ask MDE");
        await expectSettled(
          async () =>
            await page.getByRole("textbox", { name: "Message" }).textContent(),
        ).toBe("Find furnished apartments in Laureles.");
        expect(trail.creates).toEqual([]);
        expect(trail.routed).toBe(0);
      } finally {
        await page.close();
      }
    }, 60000);
  }
});

describe.skipIf(!asked)("MDE uncertain create recovery", () => {
  for (const engine of engines)
    test(`same key recovers committed create after a lost response, ${engine}`, async () => {
      const trail: Trail = {
        routed: 0,
        unanswered: 0,
        creates: [],
        committed: new Map(),
        keys: [],
      };
      const page = await open(engine, "light", trail, true, 390);
      try {
        await send(page, "Find two bedrooms");
        await page.getByRole("alert").waitFor();
        expect(trail.committed?.size).toBe(1);
        await expectSettled(
          async () =>
            await page.getByRole("textbox", { name: "Message" }).textContent(),
        ).toBe("Find two bedrooms");
        // A full reload must not make a fresh create key for the unsent home draft.
        await page.reload();
        await page.getByRole("textbox", { name: "Message" }).waitFor();
        await expectSettled(
          async () =>
            await page.getByRole("textbox", { name: "Message" }).textContent(),
        ).toBe("Find two bedrooms");
        trail.succeed = true;
        await page.getByRole("button", { name: "Send message" }).click();
        await page.getByTestId("started-message").waitFor();
        expect(trail.keys).toHaveLength(2);
        expect(new Set(trail.keys).size).toBe(1);
        expect(trail.committed?.size).toBe(1);
        expect(trail.creates).toEqual([["org-ask-mde"], ["org-ask-mde"]]);
        expect(trail.routed).toBe(0);
        expect(new URL(page.url()).pathname).toBe("/channel/committed-1");
        await expectSettled(
          async () => await page.getByTestId("started-message").textContent(),
        ).toBe("Find two bedrooms");
      } finally {
        await page.close();
      }
    }, 60000);
});

describe.skipIf(!asked)("MDE safe retry and native compatibility", () => {
  for (const engine of engines) {
    test(`uncertain create cannot be replaced by another Bot, ${engine}`, async () => {
      const trail: Trail = {
        routed: 0,
        unanswered: 0,
        creates: [],
        committed: new Map(),
        keys: [],
      };
      const page = await open(engine, "dark", trail, true, 390);
      try {
        await send(page, "Find rentals");
        await page.getByRole("alert").waitFor();
        const box = page.getByRole("textbox", { name: "Message" });
        await box.fill("");
        await box.click();
        await page.keyboard.type("@Other");
        await page.getByRole("option", { name: /Other Bot/ }).click();
        await page.keyboard.type("hello");
        await page.getByRole("button", { name: "Send message" }).click();
        await page.getByRole("alert").waitFor();
        await expectSettled(
          async () => await page.getByRole("alert").textContent(),
        ).toContain("previous conversation start is unconfirmed");
        expect(trail.keys).toHaveLength(1);
        expect(trail.committed?.size).toBe(1);
        expect(trail.creates).toEqual([["org-ask-mde"]]);
        await page
          .getByRole("button", { name: "Resolve previous start" })
          .click();
        await page.getByRole("dialog").waitFor();
        await style(page);
        await still(page);
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        expect(trail.keys).toHaveLength(1);
        await page
          .getByRole("button", { name: "Resolve previous start" })
          .click();
        await page
          .getByRole("button", { name: "I checked history — clear recovery" })
          .click();
        expect(trail.keys).toHaveLength(1);
        await expectSettled(async () => await box.textContent()).toContain(
          "@Other Bot",
        );
        trail.succeed = true;
        await page.getByRole("button", { name: "Send message" }).click();
        await page.getByTestId("started-message").waitFor();
        expect(trail.creates).toEqual([["org-ask-mde"], ["other-bot"]]);
        expect(new Set(trail.keys).size).toBe(2);
      } finally {
        await page.close();
      }
    }, 60000);
    test(`definite server refusal permits a new attempt, ${engine}`, async () => {
      const trail: Trail = {
        routed: 0,
        unanswered: 0,
        creates: [],
        refusal: 403,
      };
      const page = await open(engine, "light", trail, true, 320);
      try {
        await send(page, "Find rentals");
        await page.getByRole("alert").waitFor();
        await expectSettled(
          async () => await page.getByRole("alert").textContent(),
        ).toContain("Bot permission revoked");
        await expectSettled(
          async () =>
            await page.getByRole("textbox", { name: "Message" }).textContent(),
        ).toBe("Find rentals");
        expect(trail.creates).toEqual([["org-ask-mde"]]);
        trail.refusal = undefined;
        trail.succeed = true;
        await page.getByRole("button", { name: "Send message" }).click();
        await page.getByTestId("started-message").waitFor();
        expect(trail.creates).toEqual([["org-ask-mde"], ["org-ask-mde"]]);
        expect(trail.routed).toBe(0);
      } finally {
        await page.close();
      }
    }, 60000);
    test(`six topics and slow repeated Enter, ${engine}`, async () => {
      const trail: Trail = {
        routed: 0,
        unanswered: 0,
        creates: [],
        succeed: true,
        delay: 700,
      };
      const page = await open(engine, "dark", trail, true, 768);
      try {
        const box = page.getByRole("textbox", { name: "Message" });
        await box.waitFor();
        for (const name of [
          "Rentals",
          "Restaurants",
          "Events",
          "Nightlife",
          "Explore",
          "Trips",
        ]) {
          await page
            .getByRole("button", { name: `Add ${name} prompt` })
            .click();
          await expectSettled(
            async () => (await box.textContent())?.length,
          ).toBeGreaterThan(0);
          await box.fill("");
        }
        expect(trail.creates).toEqual([]);
        expect(trail.routed).toBe(0);
        await box.fill("Email hello@example.com about a rental / month");
        await box.focus();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
        await page.getByTestId("started-message").waitFor();
        expect(trail.creates).toEqual([["org-ask-mde"]]);
        expect(trail.routed).toBe(0);
      } finally {
        await page.close();
      }
    }, 60000);
    test(`Back before a failed create restores draft, ${engine}`, async () => {
      const trail: Trail = {
        routed: 0,
        unanswered: 0,
        creates: [],
        delay: 1200,
      };
      const page = await open(engine, "light", trail, true, 390);
      try {
        await send(page, "Find rentals with a balcony");
        await page.locator("[data-app-starting]").waitFor();
        await page.goBack();
        await page.getByRole("alert").waitFor();
        await expectSettled(
          async () =>
            await page.getByRole("textbox", { name: "Message" }).textContent(),
        ).toBe("Find rentals with a balcony");
        expect(trail.creates).toEqual([["org-ask-mde"]]);
        expect(trail.routed).toBe(0);
      } finally {
        await page.close();
      }
    }, 60000);
  }
});

describe.skipIf(!asked)("MDE create handoff safeguards", () => {
  for (const engine of engines) {
    test(`malformed success retains original key, ${engine}`, async () => {
      const trail: Trail = {
        routed: 0,
        unanswered: 0,
        creates: [],
        committed: new Map(),
        keys: [],
        succeed: true,
        malformed: true,
      };
      const page = await open(engine, "light", trail, true, 390);
      try {
        await send(page, "Find rentals");
        await page.getByRole("alert").waitFor();
        expect(trail.committed?.size).toBe(1);
        trail.malformed = false;
        await page.getByRole("button", { name: "Send message" }).click();
        await page.getByTestId("started-message").waitFor();
        expect(new Set(trail.keys).size).toBe(1);
        expect(trail.keys).toHaveLength(2);
        expect(new URL(page.url()).pathname).toBe("/channel/committed-1");
      } finally {
        await page.close();
      }
    }, 60000);
    test(`second Send during held-file upload does not create another conversation, ${engine}`, async () => {
      let release!: () => void;
      const uploadGate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const trail: Trail = {
        routed: 0,
        unanswered: 0,
        creates: [],
        succeed: true,
        uploadGate,
      };
      const page = await open(engine, "dark", trail, true, 390);
      try {
        const box = page.getByRole("textbox", { name: "Message" });
        await box.fill("Find rentals");
        await page.locator('input[type="file"]').setInputFiles({
          name: "requirements.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("Two bedrooms"),
        });
        await page
          .getByRole("button", { name: /Remove requirements.txt/ })
          .waitFor();
        const upload = page.waitForRequest(
          (request) =>
            request.method() === "POST" &&
            request.url().endsWith("/attachments"),
        );
        await page.getByRole("button", { name: "Send message" }).click();
        await upload;
        await page.goBack();
        await box.waitFor();
        await box.fill("A second draft");
        await page.getByRole("button", { name: "Send message" }).click();
        await page.getByRole("alert").waitFor();
        await expectSettled(
          async () => await page.getByRole("alert").textContent(),
        ).toContain("still starting");
        await expectSettled(async () => await box.textContent()).toBe(
          "A second draft",
        );
        expect(trail.creates).toEqual([["org-ask-mde"]]);
        expect(trail.uploads).toBe(1);
      } finally {
        release();
        await page.close();
      }
    }, 60000);
  }
});
