// S4-06: Settings shows the account and both notification switches with their saved values (AC 1).
// A toggle shows what the API saved (AC 2) or, when the save fails, the previous value and an
// error (AC 4). Persistence (AC 3) is the API's: the page reads GET /v1/me/notifications on load.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { tsxLoader } from "./render-tsx.mjs";

const USER = { id: "u1", email: "ada@example.com", full_name: "Ada Lovelace", is_verified: true, onboarding_completed: true };

let loader, lib, context;
beforeEach(async () => {
  const store = new Map([
    ["perennial.notification_settings_cache", JSON.stringify({ confidence_score_enabled: false, earnings_alerts_enabled: true })],
  ]);
  globalThis.sessionStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  globalThis.window ??= new EventTarget();
  loader = await tsxLoader({
    "../components/AppShell": "export default function AppShell({ children }) { return children; }",
    "../components/NotificationLoading.css": "// styles aren't needed to render",
  });
  lib = await loader.load("src/lib/notificationSettings.ts");
  context = await loader.load("src/components/authUserContext.ts");
});
afterEach(async () => { await loader.cleanup(); });

async function render(page) {
  const { default: Page } = await loader.load(page);
  return renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(context.AuthUserContext.Provider, { value: USER }, createElement(Page))));
}

const switchState = (html, label) => html.match(new RegExp(`aria-checked="(\\w+)" aria-label="${label}"`))?.[1];

test("AC 1: Settings shows the account and both switches with their saved values", async () => {
  const html = await render("src/pages/Settings.tsx");
  assert.match(html, /Ada Lovelace/);
  assert.match(html, /ada@example\.com/);
  assert.equal(switchState(html, "Toggle confidence score alerts"), "false");
  assert.equal(switchState(html, "Toggle earnings alerts"), "true");
});

test("Settings no longer claims 2FA or real-time alerts", async () => {
  const html = await render("src/pages/Settings.tsx");
  assert.doesNotMatch(html, /2FA|Real-time|Hardware keys/);
});

test("AC 2: a successful toggle shows the value the API saved", async () => {
  const previous = { confidence_score_enabled: true, earnings_alerts_enabled: true };
  const next = { confidence_score_enabled: false, earnings_alerts_enabled: true };
  const sent = [];
  const outcome = await lib.saveOrRevert(previous, next, async (body) => { sent.push(body); return body; });
  assert.deepEqual(sent, [next]);
  assert.deepEqual(outcome, { settings: next, error: "" });
});

test("AC 4: a failed toggle goes back to the previous value and shows an error", async () => {
  const previous = { confidence_score_enabled: true, earnings_alerts_enabled: false };
  const next = { confidence_score_enabled: true, earnings_alerts_enabled: true };
  const outcome = await lib.saveOrRevert(previous, next, async () => { throw new Error("503"); });
  assert.deepEqual(outcome, { settings: previous, error: "Unable to save notification settings." });
});

test("Profile has no notification switches; they live on Settings only", async () => {
  const html = await render("src/pages/Profile.tsx");
  assert.match(html, /Ada Lovelace/);
  assert.doesNotMatch(html, /role="switch"/);
});
