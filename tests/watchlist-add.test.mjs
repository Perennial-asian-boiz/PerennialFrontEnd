// S3-04: a ticker counts as added only once the API has saved it (AC 1, AC 5). Visitors can
// open a company page but not an account page, and adding asks them to sign in (AC 4).
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { tsxLoader } from "./render-tsx.mjs";

const ASK = "Sign in to add companies to your watchlist.";
const USER = { id: "u1", email: "a@example.com", full_name: "Ada Lovelace", is_verified: true, onboarding_completed: true };
const realStorage = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");

let loader, auth, watchlistAdd, stored;
beforeEach(async () => {
  stored = new Map();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
      removeItem: (key) => stored.delete(key),
    },
  });
  loader = await tsxLoader();
  auth = await loader.load("src/api/auth.ts");
  watchlistAdd = await loader.load("src/lib/watchlistAdd.ts");
});
afterEach(async () => {
  if (realStorage) Object.defineProperty(globalThis, "sessionStorage", realStorage);
  else delete globalThis.sessionStorage;
  await loader.cleanup();
});

const signIn = () => {
  stored.set("perennial.access_token", "token");
  stored.set("perennial.user_cache", JSON.stringify(USER));
};
const render = (path, ...children) => renderToStaticMarkup(
  createElement(MemoryRouter, { initialEntries: [path] }, ...children));

// ── saving a ticker ──────────────────────────────────────

test("AC 1: the ticker is sent to the API once, and adding waits for the answer", async () => {
  const calls = [];
  let answer;
  let done = false;
  const saving = watchlistAdd.saveTicker("AAPL", (ticker) => {
    calls.push(ticker);
    return new Promise((resolve) => { answer = resolve; });
  }).then(() => { done = true; });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(done, false, "not added while the call is in flight");
  answer({ ticker: "AAPL" });
  await saving;
  assert.deepEqual(calls, ["AAPL"]);
});

test("AC 4: with nobody signed in, adding asks for a sign-in instead of succeeding", async () => {
  await assert.rejects(watchlistAdd.saveTicker("AAPL", null), (error) => (
    error instanceof watchlistAdd.SignInRequiredError && error.message === ASK));
});

test("AC 4: a session that has ended (401) asks for a sign-in too", async () => {
  const ended = async () => { throw new auth.AuthApiError(401, "Session expired.", "invalid_session"); };
  await assert.rejects(watchlistAdd.saveTicker("AAPL", ended), watchlistAdd.SignInRequiredError);
});

test("AC 5: any other failure is passed on as it is, so the page shows an error", async () => {
  for (const failure of [new auth.AuthApiError(500, "request failed"), new auth.AuthApiError(404, "no security has that ticker"), new TypeError("fetch failed")]) {
    await assert.rejects(watchlistAdd.saveTicker("AAPL", async () => { throw failure; }), (error) => error === failure);
  }
});

test("AC 4: the login page shows why the visitor was sent there", async () => {
  const { default: Login } = await loader.load("src/pages/Login.tsx");
  const html = renderToStaticMarkup(createElement(MemoryRouter,
    { initialEntries: [{ pathname: "/login", state: { notice: ASK } }] }, createElement(Login)));
  assert.ok(html.includes(`role="status">${ASK}<`), html);
});

// ── who can open which page ──────────────────────────────

test("AC 4: a visitor sees a page that allows visitors, and no other page", async () => {
  const { default: RequireAuth } = await loader.load("src/components/RequireAuth.tsx");
  assert.match(render("/company/AAPL", createElement(RequireAuth, { allowVisitors: true }, "company page")), /company page/);
  assert.doesNotMatch(render("/watchlist", createElement(RequireAuth, null, "account page")), /account page/);
});

test("only the company page allows visitors", async () => {
  const { readFile } = await import("node:fs/promises");
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const open = app.split("\n").filter((line) => line.includes("allowVisitors"));
  assert.equal(open.length, 1);
  assert.match(open[0], /path="\/company\/:symbol"/);
});

test("the page shell offers a visitor \"Sign in\", and a signed-in user their profile and Logout", async () => {
  const { default: AppShell } = await loader.load("src/components/AppShell.tsx");
  const { WatchlistProvider } = await loader.load("src/components/watchlistStore.tsx");
  const shell = () => render("/company/AAPL", createElement(WatchlistProvider, null,
    createElement(AppShell, { title: "Company details" }, "page")));

  const visitor = shell();
  assert.match(visitor, />Sign in</);
  assert.doesNotMatch(visitor, /Logout|profile-chip/);

  signIn();
  const member = shell();
  assert.match(member, /Logout/);
  assert.match(member, /profile-chip/);
  assert.doesNotMatch(member, />Sign in</);
});
