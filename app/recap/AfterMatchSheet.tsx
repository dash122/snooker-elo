"use client";
import { useEffect, useMemo } from "react";
import { Sheet } from "../components/ui/Overlay";
import { Button, Chip, StatTile } from "../components/ui/Primitives";
import { CountUp, PlayerBadge } from "../UiBits";
import { useT } from "../components/I18nProvider";
import { trackEvent } from "../../lib/analytics-events";
import { afterMatch, type Feat, type Hook } from "../../lib/after-match";
import type { RecordMatch, RecordPlayer } from "../../lib/club-record";
import type { Translator } from "../../lib/i18n/translate";
import { nameIn, signed } from "./cards";

function featText(t: Translator, feat: Feat) {
  switch (feat.kind) {
    case "first": return t("首場正式比賽");
    case "break": return feat.previous ? t("個人最高單桿 {value}（之前 {previous}）", { value: feat.value, previous: feat.previous }) : t("首個單桿紀錄 {value}", { value: feat.value });
    case "streak": return t("{count} 連勝", { count: feat.count });
    case "milestone": return t("第 {count} 場正式比賽", { count: feat.count });
    case "peak": return t("個人 ELO 新高 {rating}", { rating: feat.rating });
  }
}
function hookText(t: Translator, hook: Hook, opponent: string) {
  switch (hook.kind) {
    case "h2h-level": return t("再贏一場，就能追平 {name}。", { name: opponent });
    case "h2h-lead": return t("你與 {name} 打成平手，下一場決定誰領先。", { name: opponent });
    case "h2h-defend": return t("你只領先 {name} 一場，對方隨時追平。", { name: opponent });
    case "rank": return t("距離第 {rank} 名的 {name} 只差 {gap} 分。", { rank: hook.rank, name: hook.name, gap: hook.gap });
    case "rematch": return t("下一場再和 {name} 較量？", { name: opponent });
  }
}

/** What the result just saved, or just arrived, meant to this player and why to play the next one. */
export default function AfterMatchSheet({ matchId, playerId, players, matches, saving, own, fromNight, canRecord, onAgain, onNight, onShare, onClose }: {
  matchId: string; playerId: string; players: RecordPlayer[]; matches: RecordMatch[]; saving: boolean;
  /** Whether `playerId` is the person reading, rather than someone an admin recorded for. */
  own: boolean; fromNight: boolean; canRecord: boolean;
  onAgain: (opponentId: string) => void; onNight: () => void; onShare: () => void; onClose: () => void;
}) {
  const t = useT();
  const moment = useMemo(() => afterMatch(players, matches, matchId, playerId), [players, matches, matchId, playerId]);
  useEffect(() => { trackEvent("after_match_view", { own }); }, [matchId, own]);
  if (!moment) return null;
  const { side, rankBefore, rankAfter, headToHead, feats, hook } = moment;
  const me = players.find(player => player.id === playerId), them = players.find(player => player.id === side.opponentId);
  const opponent = nameIn(t, players, side.opponentId);
  const title = !own ? t("賽果已記錄") : side.result === "W" ? t("漂亮的一仗！") : side.result === "L" ? t("下次討回來") : t("旗鼓相當");
  const climbed = rankBefore - rankAfter;
  return <Sheet open title={title} onClose={onClose} className="after-match">
    <div className="after-match__score" role="group" aria-label={`${me?.name ?? ""} ${side.own}–${side.other} ${opponent}`}>
      <span><PlayerBadge player={me ?? {}} /><small>{me?.name}</small></span>
      <b aria-hidden="true">{side.own}<i>–</i>{side.other}</b>
      <span><PlayerBadge player={them ?? {}} /><small>{opponent}</small></span>
    </div>
    <div className="after-match__rating">
      <StatTile label="ELO" value={<><CountUp from={Math.round(side.before)} value={Math.round(side.after)} /> <em className={side.delta >= 0 ? "is-up" : "is-down"}>{signed(side.delta) || "0"}</em></>} />
      <StatTile label={t("排名")} value={<>#<CountUp from={rankBefore} value={rankAfter} /> {climbed !== 0 && <em className={climbed > 0 ? "is-up" : "is-down"}><span aria-hidden="true">{climbed > 0 ? "▲" : "▼"}{Math.abs(climbed)}</span><span className="ds-sr-only">{climbed > 0 ? t("上升 {n} 位", { n: climbed }) : t("下跌 {n} 位", { n: -climbed })}</span></em>}</>} />
      <StatTile label={t("對賽 勝-和-負")} value={`${headToHead.wins}-${headToHead.draws}-${headToHead.losses}`} />
    </div>
    {feats.length > 0 && <div className="after-match__feats">{feats.map(feat => <Chip key={feat.kind} tone="accent">{featText(t, feat)}</Chip>)}</div>}
    {own && <p className="after-match__hook"><small>{t("下一個目標")}</small>{hookText(t, hook, opponent)}</p>}
    <div className="after-match__actions">
      {fromNight
        ? <Button type="button" loading={saving} onClick={onNight}>{t("返回球會夜")}</Button>
        : canRecord && <Button type="button" loading={saving} onClick={() => { trackEvent("after_match_again"); onAgain(side.opponentId); }}>{t("再記一場")}</Button>}
      <Button type="button" variant="secondary" disabled={saving} onClick={onShare}>{t("分享賽果")}</Button>
      <Button type="button" variant="quiet" onClick={onClose}>{t("完成")}</Button>
    </div>
  </Sheet>;
}
