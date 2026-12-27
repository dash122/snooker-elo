"use client";
import { useState } from "react";
import { Button } from "../components/ui/Primitives";
import { PlayerBadge } from "../UiBits";
import { useT } from "../components/I18nProvider";
import type { RecordPlayer, StandingLine } from "../../lib/club-record";
import { nameIn, signed } from "./cards";

/** The club-night leaderboard, shared by 球會夜 (an evening), the calendar (a day) and 每月賽季 (a month). */
export default function StandingsTable({ table, players, label, limit = Infinity, ownPlayerId, onPlayer }: {
  table: StandingLine[]; players: RecordPlayer[]; label?: string;
  /** Rows shown before "show all"; a member below the cut is told their position. */
  limit?: number; ownPlayerId?: string; onPlayer?: (id: string) => void;
}) {
  const t = useT();
  const [showAll, setShowAll] = useState(false);
  const cut = !showAll && table.length > limit;
  const mine = cut && ownPlayerId ? table.findIndex(line => line.id === ownPlayerId) : -1;
  const record = (line: StandingLine) => `${line.wins}-${line.draws}-${line.losses}`;
  return <>
    <table className="standings" aria-label={label}>
      <thead><tr><th scope="col">{t("球員")}</th><th scope="col">{t("勝-和-負")}</th><th scope="col">{t("淨局")}</th><th scope="col">ELO</th></tr></thead>
      <tbody>{(cut ? table.slice(0, limit) : table).map(line => {
        const player = players.find(item => item.id === line.id);
        const who = <><PlayerBadge player={player ?? {}} /><span>{nameIn(t, players, line.id)}</span></>;
        return <tr key={line.id}>
          <th scope="row">{onPlayer && player ? <button type="button" onClick={() => onPlayer(line.id)}>{who}</button> : <div>{who}</div>}</th>
          <td>{line.played ? record(line) : "–"}</td>
          <td>{line.played ? signed(line.frameDiff) || "0" : "–"}</td>
          <td className={line.delta >= .5 ? "is-up" : line.delta <= -.5 ? "is-down" : undefined}>{line.played ? signed(line.delta) || "0" : "–"}</td>
        </tr>;
      })}</tbody>
    </table>
    {mine >= limit && <p className="standings__mine">{t("你現時第 {rank} 位 · {value}", { rank: mine + 1, value: record(table[mine]) })}</p>}
    {cut && <Button type="button" variant="quiet" onClick={() => setShowAll(true)}>{t("顯示全部 {n} 位球員", { n: table.length })}</Button>}
  </>;
}
