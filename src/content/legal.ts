// S4-07: the Privacy Disclosure and Terms of Use text. Plain language, written from what the
// app does today; it has not been reviewed by a lawyer. Change the text here, not in the pages.

export const LEGAL_LAST_UPDATED = "December 2, 2026";

export type Item = { name: string; detail: string };

export const ACCOUNT_DATA: Item[] = [
  { name: "Email address", detail: "To sign you in and send account emails such as the confirmation link." },
  { name: "Full name", detail: "Shown on your profile." },
  { name: "Password", detail: "Held by our sign-in provider, Supabase, which stores it hashed. We never see it." },
  { name: "Sector interests and risk level", detail: "The choices you make during setup, used to tailor the dashboard." },
  { name: "Watchlist", detail: "The companies you add, so the list follows you across devices." },
  { name: "Notification settings", detail: "Which alerts you have turned on or off." },
];

export const DATA_PROVIDERS: Item[] = [
  { name: "Finnhub", detail: "Daily closing prices, company news and insider trades (SEC Form 4)." },
  { name: "SEC EDGAR", detail: "Company financial statements from annual filings." },
  { name: "Financial Modeling Prep", detail: "Senate trade disclosures and company descriptions." },
  { name: "Clerk of the U.S. House of Representatives", detail: "House members' periodic transaction reports." },
  { name: "ARK Invest (arkfunds.io)", detail: "ARK ETF holdings." },
  { name: "Nasdaq", detail: "Short interest." },
  { name: "GDELT Project", detail: "World news volume used for market events." },
  { name: "Bluesky, Mastodon and YouTube", detail: "Public posts used in the Sentiment Pulse." },
];

export const NOT_ADVICE =
  "Perennial gives information, not financial advice. Nothing in the app is a recommendation to buy, sell or hold any security.";
