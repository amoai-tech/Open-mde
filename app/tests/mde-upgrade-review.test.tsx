import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { TimeZoneNotice } from "@/components/chief-of-staff/time-zone-notice";
import { HowOftenSelect } from "@/components/chief-of-staff/schedule";
import {
  AddModelKeyLink,
  NO_PERSONAL_AI_CONNECTION,
} from "@/components/channels/add-model-key-link";
import { wakeUpLine } from "@/components/bot-proactivity/wake-up-line";

beforeAll(() =>
  GlobalRegistrator.register({
    url: "http://localhost/bot?agent=chosen#details",
  }),
);
afterEach(() => {
  cleanup();
  localStorage.clear();
});
afterAll(() => GlobalRegistrator.unregister());

test("connecting AI returns to the chosen Bot, including its query and fragment", () => {
  const view = render(<AddModelKeyLink reason={NO_PERSONAL_AI_CONNECTION} />);
  const href = view
    .getByRole("link", { name: "Connect your AI" })
    .getAttribute("href");
  expect(new URL(href!, "http://localhost").searchParams.get("next")).toBe(
    "/bot?agent=chosen#details",
  );
});

test("keeping a time zone dismisses only that pair, not a later zone change", () => {
  const props = {
    kept: "America/Los_Angeles",
    device: "America/Bogota",
    onUpdate: () => {},
  };
  const view = render(<TimeZoneNotice {...props} />);
  fireEvent.click(view.getByRole("button", { name: "Keep" }));
  expect(view.queryByRole("button", { name: "Keep" })).toBeNull();
  view.rerender(<TimeZoneNotice {...props} kept="Europe/London" />);
  expect(view.getByRole("button", { name: "Keep" })).toBeTruthy();
});

test("a custom saved schedule remains visible", () => {
  const view = render(
    <HowOftenSelect id="custom" value={90} onChange={() => {}} />,
  );
  expect(view.getByRole("combobox").textContent).toContain("Every 90 minutes");
});

test("wake-up conditions preserve the person's acronyms and names", () => {
  expect(wakeUpLine({ eventName: "New mail", condition: "URGENT email" })).toBe(
    "New mail · only if URGENT email",
  );
  expect(
    wakeUpLine({ eventName: "New mail", condition: "Only if Alice replies." }),
  ).toBe("New mail · Only if Alice replies");
});
