import type { NotificationSettings } from "../api/auth";

export const SAVE_FAILED = "Unable to save notification settings.";

export type SaveOutcome = { settings: NotificationSettings; error: string };

/** S4-06: show what the API saved (AC 2), or put the previous values back and say why (AC 4). */
export async function saveOrRevert(
  previous: NotificationSettings,
  next: NotificationSettings,
  save: (settings: NotificationSettings) => Promise<NotificationSettings>,
): Promise<SaveOutcome> {
  try {
    return { settings: await save(next), error: "" };
  } catch {
    return { settings: previous, error: SAVE_FAILED };
  }
}
