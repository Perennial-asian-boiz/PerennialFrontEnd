// Pure text helpers for the Insights events (S4-01), kept apart so they are tested without
// rendering. Dates are shown in UTC so an event reads the same everywhere.

const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const TIME = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC",
});

function parse(value: string): Date | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDay(value: string): string {
  const date = parse(value);
  return date ? DAY.format(date) : "";
}

// "Dec 1" for a one-day event, "Dec 1 – Dec 2" otherwise.
export function dateRangeText(first: string, last: string): string {
  const from = formatDay(first);
  const to = formatDay(last);
  return from === to ? from : `${from} – ${to}`;
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

// "9 articles from 4 outlets"
export function countsText(articles: number, outlets: number): string {
  return `${plural(articles, "article")} from ${plural(outlets, "outlet")}`;
}

// "Updated Dec 7, 5:31 PM UTC"
export function asOfText(asOf: string): string {
  const date = parse(asOf);
  return date ? `Updated ${TIME.format(date)} UTC` : "";
}

// "Reuters · Dec 1"
export function articleMeta(outlet: string, publishedAt: string): string {
  const day = formatDay(publishedAt);
  return [outlet.trim(), day].filter(Boolean).join(" · ");
}

// S4-03 / S4-02: why a company is on an event's list, e.g. "Unfavourable coverage in 2 of
// this event's articles (−0.60)". The score is the average over those articles, −1 to 1.
export function coverageText(direction: "hurt" | "benefit", articles: number, score: number): string {
  const tone = direction === "hurt" ? "Unfavourable" : "Favourable";
  const sign = score < 0 ? "−" : "+";
  return `${tone} coverage in ${articles} of this event's articles (${sign}${Math.abs(score).toFixed(2)})`;
}

// A summary worth showing: trimmed, and not just the headline again. Shown as written,
// never rewritten; the page clamps it to a few lines.
export function shortDescription(summary: string | null | undefined, headline: string): string | null {
  const text = (summary ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const same = (a: string) => a.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return same(text) === same(headline) ? null : text;
}

// "Reuters, Yahoo, CNBC" or "Reuters, Yahoo, CNBC +2": the outlets, in order of first article.
export function sourcesText(outlets: string[], shown = 3): string {
  const distinct: string[] = [];
  for (const outlet of outlets.map((o) => o.trim()).filter(Boolean)) {
    if (!distinct.some((d) => d.toLowerCase() === outlet.toLowerCase())) distinct.push(outlet);
  }
  const rest = distinct.length - shown;
  return distinct.slice(0, shown).join(", ") + (rest > 0 ? ` +${rest}` : "");
}
