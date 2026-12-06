// S4-07: the Privacy Disclosure and Terms of Use pages are public (AC 1), list the account data
// stored and the data providers (AC 2), state that Perennial isn't financial advice (AC 3), and
// the sign-up form links to both before the account is created (AC 4).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { tsxLoader } from "./render-tsx.mjs";

const CSS = "// styles aren't needed to render";

let loader;
beforeEach(async () => {
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  globalThis.window ??= new EventTarget();
  loader = await tsxLoader({ "./Legal.css": CSS, "./PasswordRequirements.css": CSS, "../components/NotificationLoading.css": CSS });
});
afterEach(async () => { await loader.cleanup(); });

async function render(page, name = "default") {
  const Page = (await loader.load(page))[name];
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Page)));
}

test("AC 1: /privacy and /terms are routes outside the sign-in guard", async () => {
  const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /path="\/privacy" element=\{<Privacy \/>\}/);
  assert.match(app, /path="\/terms" element=\{<Terms \/>\}/);
});

test("AC 1: the pages render with no one signed in, and link to each other", async () => {
  const privacy = await render("src/pages/Legal.tsx", "Privacy");
  const terms = await render("src/pages/Legal.tsx", "Terms");
  assert.match(privacy, /<h1>Privacy Disclosure<\/h1>/);
  assert.match(privacy, /href="\/terms"/);
  assert.match(terms, /<h1>Terms of Use<\/h1>/);
  assert.match(terms, /href="\/privacy"/);
});

test("AC 1: the sign-in footer links to both pages", async () => {
  const html = await render("src/pages/Legal.tsx", "Privacy");  // rendered inside AuthShell
  assert.match(html, /class="auth-footer">.*href="\/privacy"[^>]*>Privacy<.*href="\/terms"[^>]*>Terms</);
});

test("AC 2: Privacy lists the account data stored and every data provider", async () => {
  const html = await render("src/pages/Legal.tsx", "Privacy");
  for (const item of ["Email address", "Sector interests", "Watchlist"]) assert.match(html, new RegExp(item));
  for (const provider of ["Finnhub", "SEC EDGAR", "Financial Modeling Prep", "Clerk of the U.S. House", "ARK Invest", "Nasdaq", "GDELT", "Bluesky"]) {
    assert.match(html, new RegExp(provider));
  }
});

test("AC 3: Terms states that Perennial gives information, not financial advice", async () => {
  const html = await render("src/pages/Legal.tsx", "Terms");
  assert.match(html, /Perennial gives information, not financial advice\./);
});

test("AC 4: the sign-up form links to both pages before Create account", async () => {
  const html = await render("src/pages/Signup.tsx");
  const terms = html.search(/href="\/terms"[^>]*>Terms of Use/);
  const privacy = html.search(/href="\/privacy"[^>]*>Privacy Disclosure/);
  const create = html.indexOf(">Create account<");
  assert.ok(terms > 0 && privacy > 0, "both links are on the form");
  assert.ok(terms < create && privacy < create, "the links come before the Create account button");
});

test("AC 1: Settings links to both pages", async () => {
  const settingsLoader = await tsxLoader({
    "../components/AppShell": "export default function AppShell({ children }) { return children; }",
    "../components/NotificationLoading.css": CSS,
  });
  try {
    const { default: Settings } = await settingsLoader.load("src/pages/Settings.tsx");
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Settings)));
    assert.match(html, /href="\/privacy"[^>]*>Privacy Disclosure/);
    assert.match(html, /href="\/terms"[^>]*>Terms of Use/);
  } finally {
    await settingsLoader.cleanup();
  }
});
