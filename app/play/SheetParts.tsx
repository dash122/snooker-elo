"use client";
import type { ReactNode } from "react";

const PATHS = {
  calendar: "M5 6h14v14H5zM5 10h14M9 3v4M15 3v4",
  pin: "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6.5 6.5 0 0 1 3.5 5.5",
  heart: "M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z",
  table: "M3 6h18v12H3zM12 6v12M3 6l1.5 1.5M21 6l-1.5 1.5M3 18l1.5-1.5M21 18l-1.5-1.5",
  options: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  chevron: "m9 5 7 7-7 7",
} as const;
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => <svg className="play-icon" aria-hidden="true" viewBox="0 0 24 24"><path d={PATHS[name]} /></svg>;

/** One decision in a sheet: an icon, a short heading, and its controls. */
export function Step({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return <section className="play-step"><h3><Icon name={icon} />{title}</h3>{children}</section>;
}

/** Optional details, closed by default. The closed row says what is currently set. */
export function Fold({ icon, title, summary, open, onOpen, children }: { icon: IconName; title: string; summary?: string; open?: boolean; onOpen?: () => void; children: ReactNode }) {
  return (
    <details className="play-fold" open={open || undefined} onToggle={(e) => { if (e.currentTarget.open) onOpen?.(); }}>
      <summary><Icon name={icon} /><span><b>{title}</b>{summary && <small>{summary}</small>}</span><Icon name="chevron" /></summary>
      <div className="play-fold-body">{children}</div>
    </details>
  );
}

/** A visible label over a choice group, which already carries the same name for assistive tech. */
export function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return <div><span className="play-label" aria-hidden="true">{label}</span>{children}</div>;
}
