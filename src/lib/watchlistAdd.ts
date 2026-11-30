// S3-04: saving a ticker to the watchlist.
// No React or browser state here, so it can be tested on its own.
import { AuthApiError } from "../api/auth";

/** AC 4: there is no signed-in session to save to. Its message is shown on the login page. */
export class SignInRequiredError extends Error {
  constructor() {
    super("Sign in to add companies to your watchlist.");
    this.name = "SignInRequiredError";
  }
}

/**
 * Resolves only once the API has saved `ticker` (AC 1); any other outcome rejects, so the
 * caller leaves its list alone (AC 5). `addRemote` is null when nobody is signed in. A 401
 * means the session ended, so it asks for a sign-in too, not for another try.
 */
export async function saveTicker(
  ticker: string,
  addRemote: ((ticker: string) => Promise<unknown>) | null,
): Promise<void> {
  if (!addRemote) throw new SignInRequiredError();
  try {
    await addRemote(ticker);
  } catch (error) {
    if (error instanceof AuthApiError && error.status === 401) throw new SignInRequiredError();
    throw error;
  }
}
