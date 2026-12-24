"use client";
import type { ReactNode } from "react";
import { useT } from "../components/I18nProvider";

export type Highlight = { id: string; ball: "red" | "yellow" | "green" | "blue" | "pink"; title: ReactNode; detail: ReactNode; onOpen: () => void };

/** What is new or happening, as one short list above the leaderboard. Each row is a single line of
 *  news that opens the full thing, so the table still starts in the first screenful. */
export default function Highlights({ items }: { items: Highlight[] }) {
  const t = useT();
  if (!items.length) return null;
  return <section className="club-news" aria-label={t("最新動態")}>
    {items.map(item => <button key={item.id} type="button" className="club-news__row" onClick={item.onOpen}>
      <i className={`ball ball--${item.ball}`} aria-hidden="true" />
      <span><b>{item.title}</b><small>{item.detail}</small></span>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
    </button>)}
  </section>;
}
