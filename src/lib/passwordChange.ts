import { AuthApiError } from "../api/auth";

// S3-07: what the Change Password page does with a failed save. Supabase asking for a fresh
// sign-in (403 reauthentication_needed, AC 4) signs the user out and sends them to sign in with
// the API's message; anything else, such as "Invalid current password." (AC 3), shows on the form.
export type PasswordChangeFailure =
  | { kind: "sign_in_again"; notice: string }
  | { kind: "error"; message: string };

export function passwordChangeFailure(caught: unknown): PasswordChangeFailure {
  if (!(caught instanceof AuthApiError)) return { kind: "error", message: "Unable to change your password." };
  if (caught.status === 403 && caught.code === "reauthentication_needed") {
    return { kind: "sign_in_again", notice: caught.message };
  }
  return { kind: "error", message: caught.message };
}
