// S3-07: a failed password change either shows the API's message on the form (AC 3, "Invalid
// current password.") or, when Supabase asks for a fresh sign-in (AC 4), signs the user out and
// sends them to the login page, which shows why.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { tsxLoader } from "./render-tsx.mjs";

let loader, auth, change, login;
beforeEach(async () => {
  loader = await tsxLoader();
  auth = await loader.load("src/api/auth.ts");
  change = await loader.load("src/lib/passwordChange.ts");
  login = await loader.load("src/pages/Login.tsx");
});
afterEach(async () => { await loader.cleanup(); });

test("AC 3: a wrong current password shows the API's message on the form", () => {
  const wrong = new auth.AuthApiError(400, "Invalid current password.", "invalid_current_password",
    { old_password: "Invalid current password." });
  assert.deepEqual(change.passwordChangeFailure(wrong), { kind: "error", message: "Invalid current password." });
});

test("AC 4: a fresh sign-in request sends the user to sign in again, with the API's message", () => {
  const reauth = new auth.AuthApiError(403, "Sign in again to change your password.", "reauthentication_needed");
  assert.deepEqual(change.passwordChangeFailure(reauth), {
    kind: "sign_in_again", notice: "Sign in again to change your password.",
  });
});

test("another 403 stays on the form", () => {
  const other = new auth.AuthApiError(403, "Password recovery verification is required.", undefined);
  assert.equal(change.passwordChangeFailure(other).kind, "error");
});

test("a network failure shows a generic message", () => {
  assert.deepEqual(change.passwordChangeFailure(new TypeError("fetch failed")), {
    kind: "error", message: "Unable to change your password.",
  });
});

const renderLogin = (state) => renderToStaticMarkup(createElement(MemoryRouter,
  { initialEntries: [{ pathname: "/login", state }] }, createElement(login.default)));

test("the login page shows the notice it was sent with", () => {
  assert.match(renderLogin({ notice: "Sign in again to change your password." }),
    /role="status">Sign in again to change your password\.</);
});

test("the login page shows no notice by default", () => {
  assert.doesNotMatch(renderLogin(undefined), /Sign in again/);
});
