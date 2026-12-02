import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AuthShell } from "../components/AppShell";
import { ACCOUNT_DATA, DATA_PROVIDERS, LEGAL_LAST_UPDATED, NOT_ADVICE, type Item } from "../content/legal";
import "./Legal.css";

// S4-07: public pages (no sign-in), linked from the sign-in footer, the sign-up form and Settings.

function LegalPage({ title, other, children }: { title: string; other: { to: string; label: string }; children: ReactNode }) {
  return <AuthShell className="legal-auth-shell"><article className="legal-page">
    <h1>{title}</h1>
    <p className="legal-updated">Last updated {LEGAL_LAST_UPDATED}</p>
    {children}
    <p className="legal-see-also">See also the <Link to={other.to}>{other.label}</Link>.</p>
  </article></AuthShell>;
}

function ItemList({ items }: { items: Item[] }) {
  return <ul className="legal-list">{items.map((item) => <li key={item.name}><strong>{item.name}</strong>: {item.detail}</li>)}</ul>;
}

export function Privacy() {
  return <LegalPage title="Privacy Disclosure" other={{ to: "/terms", label: "Terms of Use" }}>
    <h2>What we store about you</h2>
    <p>When you create an account, Perennial stores:</p>
    <ItemList items={ACCOUNT_DATA} />
    <p>We use this only to run your account. We don't sell it or share it for advertising.</p>

    <h2>Where the market data comes from</h2>
    <p>The companies, prices, signals and news you see come from these providers:</p>
    <ItemList items={DATA_PROVIDERS} />
    <p>Searching or viewing a company doesn't send your personal details to these providers.</p>

    <h2>Where your data is kept</h2>
    <p>Your account and settings are stored in a database hosted by Supabase. Your browser keeps your session only until you sign out or close the tab.</p>

    <h2>Questions</h2>
    <p>Contact the Perennial team with any question about your data.</p>
  </LegalPage>;
}

export function Terms() {
  return <LegalPage title="Terms of Use" other={{ to: "/privacy", label: "Privacy Disclosure" }}>
    <h2>Not financial advice</h2>
    <p className="legal-disclaimer">{NOT_ADVICE}</p>
    <p>Scores, signals, sentiment and lists summarize public data. They can be late, incomplete or wrong. Check the sources and decide for yourself, or ask a licensed adviser.</p>

    <h2>What Perennial is</h2>
    <p>Perennial is a student project that gathers public information about companies in one place. It is not a broker, an investment adviser or a trading platform, and it can't place trades.</p>

    <h2>Using your account</h2>
    <p>Keep your password to yourself and use the app for your own research. We may change or stop parts of the app at any time.</p>

    <h2>Data from others</h2>
    <p>Market data belongs to the providers listed in the Privacy Disclosure and is shown under their terms.</p>
  </LegalPage>;
}
