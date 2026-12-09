// The notification bell: a bell in the top bar with the unread count, opening a list of
// Confidence Score alerts for the companies on the user's watchlist (GET /v1/me/alerts).
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { tsxLoader } from "./render-tsx.mjs";

const ALERT = { id: "confidence_score:AAPL:42", kind: "confidence_score", ticker: "AAPL", name: "Apple Inc.", previous: 62, current: 70.5, at: "2026-12-07T21:15:00+00:00" };

let loader;
beforeEach(async () => {
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  globalThis.window ??= new EventTarget();
  loader = await tsxLoader({
    "./watchlistStore": "export function useWatchlist() { return { isWatched: () => false }; }",
    "./CompanySearch": "export default function CompanySearch() { return null; }",
  });
});
afterEach(async () => { await loader.cleanup(); });

const inRouter = (element) => renderToStaticMarkup(createElement(MemoryRouter, null, element));

async function panel(props) {
  const { NotificationPanel } = await loader.load("src/components/NotificationBell.tsx");
  return inRouter(createElement(NotificationPanel, { alerts: [], error: "", scoreAlertsOff: false, onPick: () => {}, ...props }));
}

test("an alert says which way the score moved, from and to", async () => {
  const { alertText, alertDate } = await loader.load("src/lib/alerts.ts");
  assert.equal(alertText(ALERT), "Confidence Score rose from 62 to 70.5");
  assert.equal(alertText({ ...ALERT, previous: 70, current: 64 }), "Confidence Score fell from 70 to 64");
  assert.equal(alertDate(ALERT), "Dec 7");
});

test("the badge shows the count, and 9+ past nine", async () => {
  const { badgeLabel } = await loader.load("src/lib/alerts.ts");
  assert.equal(badgeLabel(3), "3");
  assert.equal(badgeLabel(12), "9+");
});

test("each alert links to its company page", async () => {
  const html = await panel({ alerts: [ALERT] });
  assert.match(html, /<h2>Notifications<\/h2>/);
  assert.match(html, /href="\/company\/AAPL"[^>]*><strong>AAPL<span> · Apple Inc\.<\/span><\/strong>/);
  assert.match(html, /class="notification-bell-change up">Confidence Score rose from 62 to 70\.5</);
  assert.match(html, /<time datetime="2026-12-07T21:15:00\+00:00">Dec 7<\/time>/i);
});

test("no alerts, switched-off alerts, loading and errors each say so", async () => {
  assert.match(await panel({}), /No alerts yet\./);
  assert.match(await panel({ scoreAlertsOff: true }), /Confidence Score alerts are off\. Turn them on in Settings\./);
  assert.match(await panel({ alerts: null }), /Loading notifications/);
  assert.match(await panel({ error: "Unable to load notifications." }), /role="alert">Unable to load notifications\./);
  assert.match(await panel({}), /href="\/settings"[^>]*>Settings</);
});

test("the top bar has the bell, closed and with no count before alerts load", async () => {
  const { default: AppShell } = await loader.load("src/components/AppShell.tsx");
  const html = inRouter(createElement(AppShell, { title: "Dashboard" }, null));
  assert.match(html, /<button class="notification-bell-button" type="button" aria-label="Notifications" aria-expanded="false" aria-haspopup="dialog">/);
  assert.doesNotMatch(html, /notification-bell-badge|notification-bell-panel/);
  assert.ok(html.indexOf("notification-bell") < html.indexOf("profile-chip"), "the bell sits before the profile chip");
});
