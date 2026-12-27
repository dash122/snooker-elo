"use client";
import { useLocale, useT } from "../components/I18nProvider";
import type { Dashboard } from "../../lib/play/dashboard";
import { dayParts } from "./format";

/** The next seven days as one row, shared by the board and the composer. All seven always fit, so a
    busy day is never hidden off screen. The number is that day's live sessions (full ones included);
    a dot marks a day that has only people looking for a game. The server anchors the row to today,
    so the order never moves. */
export default function DayStrip({ dates, value, today, onChange }: { dates: Dashboard["dates"]; value: string; today: string; onChange: (date: string) => void }) {
  const t = useT();
  const locale = useLocale();
  return (
    <div className="play-daystrip" role="group" aria-label={t("日子")}>
      {dates.map((d) => {
        const p = dayParts(d.date, locale);
        const people = d.wants + d.open;
        const weekday = d.date === today ? t("今天") : p.weekday;
        const label = [weekday, locale === "en" ? `${p.day} ${p.month}` : `${p.month}${p.day}`, t("{n} 場約戰", { n: d.sessions }), people > 0 ? t("{n} 位想打球或有空", { n: people }) : ""].filter(Boolean).join(locale === "en" ? ", " : "，");
        return (
          <button key={d.date} type="button" className="play-day" aria-pressed={d.date === value} aria-label={label} onClick={() => onChange(d.date)}>
            <small>{weekday}</small>
            <b>{Number(d.date.slice(8))}</b>
            <i className={d.sessions > 0 ? "count" : people > 0 ? "dot" : undefined}>{d.sessions > 0 ? d.sessions : null}</i>
          </button>
        );
      })}
    </div>
  );
}
