"use client";
import { useEffect, useMemo, useState } from "react";
import { Sheet } from "../components/ui/Overlay";
import { Button, InlineNotice, SectionLabel } from "../components/ui/Primitives";
import { PlayerBadge } from "../UiBits";
import { useT } from "../components/I18nProvider";
import { trackEvent } from "../../lib/analytics-events";
import { nextPairings, nightLink, nightSummary } from "../../lib/club-night";
import { officialMatches, ownSides, type RecordMatch, type RecordPlayer } from "../../lib/club-record";
import { whatsappUrl } from "../play/share";
import { dayLabel, nameIn, nightShare, signed, type RecapShare } from "./cards";

const SHOWN_PAIRINGS = 3;

export default function NightSheet({ date, live, roster, players, matches, ownPlayerId, isAdmin, handicapFor, onRoster, onRecord, onShare, onClose }: {
  date: string;
  /** False for a past evening opened from a link: the table is history, so nothing can be added to it. */
  live: boolean;
  roster: string[]; players: RecordPlayer[]; matches: RecordMatch[]; ownPlayerId?: string; isAdmin: boolean;
  /** Suggested points `a` gives `b`; negative when `b` gives. */
  handicapFor: (a: string, b: string) => number;
  onRoster: (ids: string[]) => void; onRecord: (a: string, b: string) => void; onShare: (share: RecapShare) => void; onClose: () => void;
}) {
  const t = useT();
  const known = useMemo(() => roster.filter(id => players.some(player => player.id === id)), [roster, players]);
  const night = useMemo(() => nightSummary(matches, date, known), [matches, date, known]);
  const [picking, setPicking] = useState(live && !night.roster.length);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { trackEvent("night_view", { live }); }, [live]);
  const name = (id: string) => nameIn(t, players, id);
  const title = live ? t("今晚球會夜") : t("{day} 球會夜", { day: dayLabel(t, date) });
  const url = () => nightLink(window.location.origin, date, night.roster);

  if (picking) return <Sheet open title={t("今晚有誰？")} onClose={onClose} className="night">
    <RosterPicker players={players} matches={matches} ownPlayerId={ownPlayerId} initial={night.roster.length ? night.roster : ownPlayerId ? [ownPlayerId] : []}
      onSave={ids => { trackEvent("night_roster_saved", { size: ids.length }); onRoster(ids); setPicking(false); }} />
  </Sheet>;

  /* A member can only record games they played in, so they are offered their own next opponents; an
     admin runs the whole evening. */
  const mine = ownPlayerId && night.roster.includes(ownPlayerId) ? ownPlayerId : undefined;
  const pairings = live && (isAdmin || mine) ? nextPairings(night, players, isAdmin ? undefined : mine) : [];
  const terms = (a: string, b: string) => {
    const points = handicapFor(a, b);
    if (!points) return t("平手對戰");
    return t("{giver} 讓 {points} 分", { giver: name(points > 0 ? a : b), points: Math.abs(points) });
  };
  return <Sheet open title={title} onClose={onClose} className="night">
    <p className="night__summary">{t("{players} 人 · {matches} 場 · {frames} 局", { players: night.roster.length, matches: night.matches.length, frames: night.frames })}{night.topBreak && <> · {t("最高單桿 {value}（{name}）", { value: night.topBreak.value, name: name(night.topBreak.playerId) })}</>}</p>
    <table className="night__table">
      <thead><tr><th scope="col">{t("球員")}</th><th scope="col">{t("勝-和-負")}</th><th scope="col">{t("淨局")}</th><th scope="col">ELO</th></tr></thead>
      <tbody>{night.table.map(line => <tr key={line.id}>
        <th scope="row"><span><PlayerBadge player={players.find(player => player.id === line.id) ?? {}} />{name(line.id)}</span></th>
        <td>{line.played ? `${line.wins}-${line.draws}-${line.losses}` : "–"}</td>
        <td>{line.played ? signed(line.frameDiff) || "0" : "–"}</td>
        <td className={line.delta >= .5 ? "is-up" : line.delta <= -.5 ? "is-down" : undefined}>{line.played ? signed(line.delta) || "0" : "–"}</td>
      </tr>)}</tbody>
    </table>
    {live && <Button type="button" variant="quiet" className="night__edit" onClick={() => setPicking(true)}>{t("更改名單")}</Button>}

    {pairings.length > 0 && <section>
      <SectionLabel sticky={false}>{t("下一場")}</SectionLabel>
      <ul className="night__list">{pairings.slice(0, showAll ? undefined : SHOWN_PAIRINGS).map(pair => <li key={`${pair.a}|${pair.b}`}>
        <span><b>{pair.a === mine ? name(pair.b) : t("{a} 對 {b}", { a: name(pair.a), b: name(pair.b) })}</b>
          <small>{terms(pair.a, pair.b)} · {pair.metTonight ? t("今晚已打 {n} 場", { n: pair.metTonight }) : t("今晚未交手")}</small></span>
        <Button type="button" variant="secondary" aria-label={t("記錄 {a} 對 {b}", { a: name(pair.a), b: name(pair.b) })} onClick={() => onRecord(pair.a, pair.b)}>{t("記錄")}</Button>
      </li>)}</ul>
      {pairings.length > SHOWN_PAIRINGS && !showAll && <Button type="button" variant="quiet" onClick={() => setShowAll(true)}>{t("顯示全部 {n} 個組合", { n: pairings.length })}</Button>}
      {!isAdmin && <p className="night__note">{t("每位球員只能記錄自己參與的比賽。把連結分享給球友，大家就能一起更新。")}</p>}
    </section>}
    {live && !pairings.length && night.roster.length > 0 && <InlineNotice title={t("加入今晚球會夜")}>{ownPlayerId ? t("把自己加入名單，便可由這裡記錄比賽。") : t("登入會員後，便可由這裡記錄比賽。")}</InlineNotice>}

    {night.matches.length > 0 && <section>
      <SectionLabel sticky={false}>{t("賽果")}</SectionLabel>
      <ul className="night__results">{night.matches.map(match => <li key={match.id}>
        <span className={match.scoreA > match.scoreB ? "is-winner" : undefined}>{name(match.a)}</span><b>{match.scoreA}–{match.scoreB}</b><span className={match.scoreB > match.scoreA ? "is-winner" : undefined}>{name(match.b)}</span>
      </li>)}</ul>
    </section>}

    <div className="night__actions">
      {live && <Button type="button" variant="secondary" onClick={() => { trackEvent("share_opened", { kind: "night-link" }); window.open(whatsappUrl(`${t("今晚球會夜，即時戰況：")}\n${url()}`), "_blank", "noopener"); }}>{t("分享連結給球友")}</Button>}
      {night.matches.length > 0 && <Button type="button" onClick={() => onShare(nightShare(t, night, players, url()))}>{t("分享戰報")}</Button>}
    </div>
  </Sheet>;
}

function RosterPicker({ players, matches, ownPlayerId, initial, onSave }: { players: RecordPlayer[]; matches: RecordMatch[]; ownPlayerId?: string; initial: string[]; onSave: (ids: string[]) => void }) {
  const t = useT();
  const [chosen, setChosen] = useState<string[]>(initial);
  const [query, setQuery] = useState("");
  /* The people this member actually plays come first, then the club's most recent faces. */
  const ordered = useMemo(() => {
    const recent = new Map<string, number>(), official = officialMatches(matches);
    official.forEach((match, index) => { recent.set(match.a, index); recent.set(match.b, index); });
    if (ownPlayerId) ownSides(official, ownPlayerId).forEach((side, index) => recent.set(side.opponentId, official.length + index));
    if (ownPlayerId) recent.set(ownPlayerId, Infinity);
    return players.filter(player => player.active || initial.includes(player.id))
      .sort((x, y) => (recent.get(y.id) ?? -1) === (recent.get(x.id) ?? -1) ? x.name.localeCompare(y.name) : (recent.get(y.id) ?? -1) > (recent.get(x.id) ?? -1) ? 1 : -1);
  }, [players, matches, ownPlayerId, initial]);
  const needle = query.trim().toLocaleLowerCase();
  const shown = ordered.filter(player => !needle || `${player.name} ${player.short}`.toLocaleLowerCase().includes(needle));
  const toggle = (id: string) => setChosen(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  return <>
    <p className="night__note">{t("選擇今晚在場的球友，即可看到今晚的榜單和下一場建議。")}</p>
    <input className="night__search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t("搜尋球員")} aria-label={t("搜尋球員")} />
    <div className="night__roster" role="group" aria-label={t("今晚在場的球員")}>
      {shown.map(player => <button key={player.id} type="button" aria-pressed={chosen.includes(player.id)} onClick={() => toggle(player.id)}><PlayerBadge player={player} /><span>{player.name}</span></button>)}
      {!shown.length && <p className="night__note">{t("沒有符合的球員")}</p>}
    </div>
    <div className="night__save"><Button type="button" disabled={chosen.length < 2} onClick={() => onSave(chosen)}>{chosen.length < 2 ? t("至少選擇兩位球員") : t("開始（{n} 人）", { n: chosen.length })}</Button></div>
  </>;
}
