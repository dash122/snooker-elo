"use client";
import { useEffect, useMemo, type ReactNode } from "react";
import { Button, EmptyState, IconButton, Surface } from "../components/ui/Primitives";
import { PlayerBadge } from "../UiBits";
import { useT } from "../components/I18nProvider";
import { trackEvent } from "../../lib/analytics-events";
import type { RecordMatch, RecordPlayer } from "../../lib/club-record";
import { daysLeftInSeason, IMPROVED_MIN_MATCHES, seasonSummary, shiftSeason, type SeasonLine } from "../../lib/season";
import { monthLabel, nameIn, seasonShare, signed, type RecapShare } from "./cards";
import StandingsTable from "./StandingsTable";

const SHOWN_STANDINGS = 10;

/** 每月賽季: this month's honours, and any earlier month's results. */
export default function SeasonPanel({ month, currentMonth, firstMonth, today, players, matches, ownPlayerId, onMonth, onPlayer, onRivalry, onShare }: {
  month: string; currentMonth: string; firstMonth: string; today: string; players: RecordPlayer[]; matches: RecordMatch[]; ownPlayerId?: string;
  onMonth: (month: string) => void; onPlayer: (id: string) => void; onRivalry: (a: string, b: string) => void; onShare: (share: RecapShare) => void;
}) {
  const t = useT();
  const season = useMemo(() => seasonSummary(players, matches, month), [players, matches, month]);
  useEffect(() => { trackEvent("season_view", { month }); }, [month]);
  const open = month === currentMonth, left = daysLeftInSeason(month, today);
  const rival = season.rivalries[0];
  const badge = (id: string) => <PlayerBadge player={players.find(player => player.id === id) ?? {}} />;

  const honour = (key: string, title: string, rule: string, lines: SeasonLine[], unit: (value: number) => string) => {
    const mine = ownPlayerId ? lines.findIndex(line => line.id === ownPlayerId) : -1;
    return <Honour key={key} title={title} rule={rule}>
      {lines.length ? <ol>{lines.slice(0, 3).map((line, index) => <li key={line.id}>
        <button type="button" onClick={() => onPlayer(line.id)}><i aria-hidden="true">{index + 1}</i>{badge(line.id)}<span>{nameIn(t, players, line.id)}</span><b>{unit(line.value)}</b></button>
      </li>)}</ol> : <p className="season__none">{open ? t("仍然懸空，等你來拿。") : t("本月未有得主")}</p>}
      {mine >= 3 && <p className="season__mine">{t("你現時第 {rank} 位 · {value}", { rank: mine + 1, value: unit(lines[mine].value) })}</p>}
    </Honour>;
  };

  return <section className="home-view-panel season" aria-labelledby="season-title">
    <div className="season__head">
      <IconButton type="button" label={t("上一個月")} disabled={month <= firstMonth} onClick={() => onMonth(shiftSeason(month, -1))}>‹</IconButton>
      <div><h2 id="season-title">{t("{month}賽季", { month: monthLabel(t, month) })}</h2><small>{open ? left > 0 ? t("尚餘 {n} 日", { n: left }) : t("今日最後一日") : t("已完結")}</small></div>
      <IconButton type="button" label={t("下一個月")} disabled={month >= currentMonth} onClick={() => onMonth(shiftSeason(month, 1))}>›</IconButton>
    </div>
    {!season.matches ? <EmptyState title={t("本月未有比賽")} description={t("記錄第一場正式比賽，賽季就會開始。")} /> : <>
      <p className="season__facts">{t("{players} 人 · {matches} 場 · {frames} 局", { players: season.players, matches: season.matches, frames: season.frames })}</p>
      <Surface as="article" className="season__honour">
        <header><h3>{t("本月榜單")}</h3><small>{t("先比勝場，再比淨局")}</small></header>
        <StandingsTable key={month} label={t("本月榜單")} table={season.table} players={players} limit={SHOWN_STANDINGS} ownPlayerId={ownPlayerId} onPlayer={onPlayer} />
      </Surface>
      <div className="season__grid">
        {honour("improved", t("進步最大"), t("本月 ELO 淨升幅，至少 {n} 場", { n: IMPROVED_MIN_MATCHES }), season.improved, value => signed(value))}
        {honour("breaks", t("最高單桿"), t("本月最高一桿"), season.breaks, String)}
        {honour("opponents", t("最多對手"), t("本月對戰過的不同對手"), season.opponents, value => t("{n} 位", { n: value }))}
        <Honour title={t("最佳對手戲")} rule={t("交手最多而又最難分高下")}>
          {rival ? <button type="button" className="season__rival" onClick={() => onRivalry(rival.a, rival.b)}>
            <span>{badge(rival.a)}<small>{nameIn(t, players, rival.a)}</small></span>
            <b>{rival.winsA}–{rival.winsB}<small>{t("{n} 場", { n: rival.played })}</small></b>
            <span>{badge(rival.b)}<small>{nameIn(t, players, rival.b)}</small></span>
          </button> : <p className="season__none">{t("同一對手再打一場，就有機會上榜。")}</p>}
        </Honour>
      </div>
      <Button type="button" variant="secondary" onClick={() => onShare(seasonShare(t, season, players, `${window.location.origin}/?season=${month}`))}>{open ? t("分享目前戰況") : t("分享賽季回顧")}</Button>
    </>}
  </section>;
}

function Honour({ title, rule, children }: { title: string; rule: string; children: ReactNode }) {
  return <Surface as="article" className="season__honour"><header><h3>{title}</h3><small>{rule}</small></header>{children}</Surface>;
}
