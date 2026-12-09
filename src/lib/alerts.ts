import type { ScoreAlert } from "../api/auth";

const points = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

export function alertText(alert: ScoreAlert) {
  const direction = alert.current > alert.previous ? "rose" : "fell";
  return `Confidence Score ${direction} from ${points(alert.previous)} to ${points(alert.current)}`;
}

export function alertDate(alert: ScoreAlert) {
  return new Date(alert.at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function badgeLabel(unread: number) {
  return unread > 9 ? "9+" : String(unread);
}
