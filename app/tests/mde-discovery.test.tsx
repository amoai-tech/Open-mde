import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { Composer, type ComposerDraft } from "@/components/channels/composer";
import {
  MDE_DISCOVERY_COPY,
  MDE_DISCOVERY_PROMPTS,
  MDE_DISCOVERY_PROMPTS_ES,
  mdeAskBot,
  mdeDiscoveryLocale,
  mdeDiscoveryPrompts,
  usesMdeHomeDefault,
} from "@/lib/mde-discovery";
import { navigationFor } from "@/lib/navigation";

beforeAll(() => {
  GlobalRegistrator.register();
  Range.prototype.getBoundingClientRect = () => new DOMRect(8, 8, 1, 16);
});
afterEach(cleanup);
afterAll(() => GlobalRegistrator.unregister());

test("MDE member tools remain available in the account menu; native admin and other tenants are unchanged", () => {
  const base = navigationFor("member", "team", false, "openbot");
  const items = navigationFor("member", "team", false, "mde");
  expect(items.map((item) => item.id)).toEqual(base.map((item) => item.id));
  expect(
    items.filter((item) => item.section === "primary").map((item) => item.id),
  ).toEqual(["chief-of-staff", "bots", "memory", "artifacts"]);
  expect(
    items.filter((item) => item.section === "account").map((item) => item.id),
  ).toEqual(["routines", "skills", "connections", "settings"]);
  expect(items.some((item) => item.id === "admin")).toBe(false);
  for (const role of ["admin", "owner"]) {
    expect(navigationFor(role, "team", false, "mde")).toEqual(
      navigationFor(role, "team", false, "openbot"),
    );
  }
  expect(navigationFor("member", "personal", false, "mde")).toEqual(
    navigationFor("member", "personal", false, "openbot"),
  );
  expect(
    navigationFor(undefined, "team", false, "mde").some(
      (item) => item.id === "admin",
    ),
  ).toBe(false);
});

test("discovery topics require the MDE package bot, not a matching display name", () => {
  expect(
    mdeDiscoveryPrompts("openbot", [{ packageBotId: "ask-mde" }]),
  ).toBeUndefined();
  expect(mdeDiscoveryPrompts("mde", undefined)).toBeUndefined();
  expect(mdeDiscoveryPrompts("mde", [{ packageBotId: null }])).toBeUndefined();
  expect(mdeDiscoveryPrompts("mde", [{ packageBotId: "ask-mde" }])).toBe(
    MDE_DISCOVERY_PROMPTS,
  );
  expect(MDE_DISCOVERY_PROMPTS.map((prompt) => prompt.label)).toEqual([
    "Rentals",
    "Restaurants",
    "Events",
    "Nightlife",
    "Explore",
    "Trips",
  ]);
});

test("all six topics insert editable text without starting a conversation", async () => {
  for (const prompt of MDE_DISCOVERY_PROMPTS) {
    const sent: ComposerDraft[] = [];
    const view = render(
      <Composer
        starterPrompts={MDE_DISCOVERY_PROMPTS}
        onSubmit={(draft) => {
          sent.push(draft);
        }}
      />,
    );
    fireEvent.click(
      view.getByRole("button", { name: `Add ${prompt.label} prompt` }),
    );
    await waitFor(() =>
      expect(
        view.getByRole("textbox", { name: "Message" }).textContent,
      ).toContain(prompt.message),
    );
    expect(sent).toHaveLength(0);
    expect(view.getAllByRole("textbox", { name: "Message" })).toHaveLength(1);
    view.unmount();
  }
});

test("adding a question preserves an existing Spanish draft and only explicit Send submits", async () => {
  const sent: ComposerDraft[] = [];
  let edited = 0;
  const view = render(
    <Composer
      initialValue="Presupuesto máximo 3 millones."
      starterPrompts={MDE_DISCOVERY_PROMPTS}
      onStarterPrompt={() => {
        edited += 1;
      }}
      onSubmit={(draft) => {
        sent.push(draft);
      }}
    />,
  );
  fireEvent.click(view.getByRole("button", { name: "Add Rentals prompt" }));
  await waitFor(() =>
    expect(
      view.getByRole("textbox", { name: "Message" }).textContent,
    ).toContain(
      "Presupuesto máximo 3 millones. Find furnished apartments in Laureles.",
    ),
  );
  expect(edited).toBe(1);
  expect(sent).toHaveLength(0);
  fireEvent.click(view.getByRole("button", { name: "Send message" }));
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]?.text).toBe(
    "Presupuesto máximo 3 millones. Find furnished apartments in Laureles.",
  );
});

test("disabled or pending composers do not accept discovery prompts", () => {
  const view = render(
    <Composer
      disabled
      starterPrompts={MDE_DISCOVERY_PROMPTS}
      onSubmit={() => {
        throw new Error("unexpected send");
      }}
    />,
  );
  expect(
    (
      view.getByRole("button", {
        name: "Add Rentals prompt",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  view.rerender(
    <Composer
      pending
      starterPrompts={MDE_DISCOVERY_PROMPTS}
      onSubmit={() => {
        throw new Error("unexpected send");
      }}
    />,
  );
  expect(
    (
      view.getByRole("button", {
        name: "Add Rentals prompt",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});

test("unknown MDE role keeps native navigation until the server answers", () => {
  expect(navigationFor(undefined, "team", false, "mde")).toEqual(
    navigationFor(undefined, "team", false, "openbot"),
  );
  expect(
    navigationFor(undefined, "team", false, "mde").some(
      (item) => item.id === "admin",
    ),
  ).toBe(false);
});

test("discovery prompts have stable unique identities and a navigable heading", () => {
  expect(MDE_DISCOVERY_PROMPTS.map((prompt) => prompt.id)).toEqual([
    "rentals",
    "restaurants",
    "events",
    "nightlife",
    "explore",
    "trips",
  ]);
  const view = render(
    <Composer starterPrompts={MDE_DISCOVERY_PROMPTS} onSubmit={() => {}} />,
  );
  expect(
    view.getByRole("heading", {
      level: 2,
      name: "Choose a topic to add a question to your draft.",
    }),
  ).toBeTruthy();
  expect(view.getByRole("region", { name: "Discovery topics" })).toBeTruthy();
});

test("Ask MDE is selected by unique caller-visible package identity, not name or position", () => {
  const other = { id: "other", name: "Ask MDE", packageBotId: null };
  const ask = {
    id: "organization-copy",
    name: "Renamed Bot",
    packageBotId: "ask-mde",
  };
  expect(mdeAskBot("mde", [other, ask])?.id).toBe(ask.id);
  expect(mdeAskBot("openbot", [other, ask])).toBeUndefined();
  expect(mdeAskBot("mde", [other])).toBeUndefined();
  expect(mdeAskBot("mde", undefined)).toBeUndefined();
  expect(mdeAskBot("mde", [ask, { ...ask, id: "duplicate" }])).toBeUndefined();
  expect(mdeDiscoveryPrompts("mde", [ask, { ...ask, id: "duplicate" }])).toBe(
    MDE_DISCOVERY_PROMPTS,
  );
  expect(mdeAskBot("mde", [{ ...ask, hidden: true }])).toBeUndefined();
  expect(mdeAskBot("mde", [{ ...ask, withheld: true }])).toBeUndefined();
});

test("ordinary discovery defaults to Ask MDE without swallowing explicit native addresses", () => {
  const draft = { agentId: null, commandIds: [], text: "Find apartments" };
  const agents = [
    { name: "Other Bot" },
    { name: "Jazz" },
    { name: "Private Bot", hidden: true },
    { name: "Withheld Bot", withheld: true },
  ];
  for (const text of [
    "Find apartments",
    "Email hello@example.com",
    "Is @provenzacafe open late?",
    "Events by @medellinjazz",
    "@Other Botany restaurant hours?",
    "@Jazz.club tonight?",
    "Is @jazz open late?",
    "Tell me about @Private Bot",
    "@Private Bot hello",
    "@Withheld Bot hello",
    "hello @other bot",
    "/home/sk apartments",
    "Rentals / month",
  ]) {
    expect(usesMdeHomeDefault({ ...draft, text }, agents, ["search"])).toBe(
      true,
    );
  }
  expect(usesMdeHomeDefault({ ...draft, agentId: "other" }, agents)).toBe(
    false,
  );
  expect(usesMdeHomeDefault({ ...draft, commandIds: ["search"] }, agents)).toBe(
    false,
  );
  for (const text of [
    "@Other Bot hello",
    "@Other Bot, hello",
    "@Other Bot:hello",
    "@Other Bot. Find rentals",
    "@Other Bot.",
    "/search apartments",
  ]) {
    expect(usesMdeHomeDefault({ ...draft, text }, agents, ["search"])).toBe(
      false,
    );
  }
});

test("Spanish discovery copy follows the browser language and preserves stable topic IDs", async () => {
  expect(mdeDiscoveryLocale("es-CO")).toBe("es");
  expect(mdeDiscoveryLocale("ES")).toBe("es");
  expect(MDE_DISCOVERY_COPY.es.heading).toBe(
    "Elige un tema para agregar una pregunta a tu borrador.",
  );
  expect(MDE_DISCOVERY_COPY.es.promptLabel("Alquileres")).toBe(
    "Agregar pregunta de Alquileres",
  );
  for (const agent of [
    { packageBotId: "ask-mde", hidden: true },
    { packageBotId: "ask-mde", withheld: true },
  ]) {
    expect(mdeDiscoveryPrompts("mde", [agent], "es")).toBeUndefined();
  }
  expect(mdeDiscoveryLocale("en-US")).toBe("en");
  expect(mdeDiscoveryLocale(undefined)).toBe("en");
  expect(mdeDiscoveryLocale("fr-FR")).toBe("en");
  expect(
    mdeDiscoveryPrompts("openbot", [{ packageBotId: "ask-mde" }], "es"),
  ).toBeUndefined();
  expect(mdeDiscoveryPrompts("mde", [{ packageBotId: "ask-mde" }], "es")).toBe(
    MDE_DISCOVERY_PROMPTS_ES,
  );
  expect(MDE_DISCOVERY_PROMPTS_ES.map((p) => p.id)).toEqual(
    MDE_DISCOVERY_PROMPTS.map((p) => p.id),
  );
  for (const prompt of MDE_DISCOVERY_PROMPTS_ES) {
    const sent: ComposerDraft[] = [];
    const view = render(
      <Composer
        starterPrompts={MDE_DISCOVERY_PROMPTS_ES}
        starterPromptCopy={{ ...MDE_DISCOVERY_COPY.es, lang: "es" }}
        onSubmit={(draft) => {
          sent.push(draft);
        }}
      />,
    );
    expect(
      view
        .getByRole("region", { name: "Temas para descubrir" })
        .getAttribute("lang"),
    ).toBe("es");
    fireEvent.click(
      view.getByRole("button", {
        name: `Agregar pregunta de ${prompt.label}`,
      }),
    );
    await waitFor(() =>
      expect(
        view.getByRole("textbox", { name: "Message" }).textContent,
      ).toContain(prompt.message),
    );
    expect(sent).toHaveLength(0);
    view.unmount();
  }
});
