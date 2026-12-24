"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Sheet } from "../components/ui/Overlay";
import { Button } from "../components/ui/Primitives";
import { PlayerBadge } from "../UiBits";
import { useT } from "../components/I18nProvider";
import { trackEvent } from "../../lib/analytics-events";
import type { RecordMatch, RecordPlayer } from "../../lib/club-record";
import { clubYear, yearWrap, type YearWrap } from "../../lib/year-wrap";
import { dayLabel, monthLabel, nameIn, signed, WRAP_STYLES, wrapShare, type RecapShare } from "./cards";

/* The order a frame is cleared in. Each page of the year pots the next ball. */
const BALLS = ["red", "yellow", "green", "brown", "blue", "pink", "black", "white"] as const;
type Slide = { id: string; kicker: string; body: ReactNode };

/** The Christmas wrap-up: a member's year as a short story they tap through. */
export default function YearWrapStory({ year, player, players, matches, canRecord, onRecord, onShare, onClose }: {
  year: number; player: RecordPlayer; players: RecordPlayer[]; matches: RecordMatch[]; canRecord: boolean;
  onRecord: () => void; onShare: (share: RecapShare) => void; onClose: () => void;
}) {
  const t = useT();
  const wrap = useMemo(() => yearWrap(players, matches, player.id, year), [players, matches, player.id, year]);
  const club = useMemo(() => clubYear(matches, year), [matches, year]);
  const name = (id: string) => nameIn(t, players, id);
  const [step, setStep] = useState(0);
  useEffect(() => { trackEvent("wrap_view", { year }); }, [year]);

  const slides: Slide[] = [{
    id: "hello", kicker: t("聖誕快樂"),
    body: <><h3>{t("{name}，這是你的 {year} 桌球年", { name: player.name, year })}</h3><p>{wrap ? t("由第一局到最後一局，一起重溫。") : t("{year} 年你未有正式比賽，先看看球會的一年。", { year })}</p></>,
  }];
  if (wrap) slides.push(...ownSlides(wrap));
  slides.push({
    id: "club", kicker: t("球會的一年"),
    body: <><Big value={club.matches} unit={t("場比賽")} /><p>{t("{players} 位球員，在 {days} 個打球日合共打了 {frames} 局。", { players: club.players, days: club.days, frames: club.frames })}</p>{!wrap && <p>{t("明年的故事，由你的第一場開始。")}</p>}</>,
  });
  if (wrap) slides.push({
    id: "summary", kicker: t("{year} 年度回顧", { year }),
    body: <><PlayerBadge player={player} className="wrap__badge" /><h3>{t(WRAP_STYLES[wrap.style].title)}</h3>
      <dl className="wrap__facts">
        <div><dt>{t("比賽")}</dt><dd>{wrap.record.played}</dd></div>
        <div><dt>ELO</dt><dd>{signed(wrap.rating.end - wrap.rating.start) || "0"}</dd></div>
        <div><dt>{t("最高單桿")}</dt><dd>{wrap.bestBreak?.value ?? "–"}</dd></div>
        <div><dt>{t("最長連勝")}</dt><dd>{wrap.longestStreak}</dd></div>
      </dl><p>{t("多謝你陪球會打過這一年。明年球檯見！")}</p></>,
  });

  const last = slides.length - 1, current = Math.min(step, last), slide = slides[current];
  const completed = useRef(false);
  useEffect(() => { if (current === last && !completed.current) { completed.current = true; trackEvent("wrap_completed", { year }); } }, [current, last, year]);
  const go = (next: number) => setStep(Math.max(0, Math.min(last, next)));
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const move = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      /* The share sheet can be open on top of this one; its arrow keys are not ours. */
      if (move && document.querySelectorAll("[data-overlay-backdrop]").length === 1) setStep(now => Math.max(0, Math.min(last, now + move)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);
  const balls = slides.map((_, index) => index === last ? "white" : BALLS[index % BALLS.length]);

  function ownSlides(data: YearWrap): Slide[] {
    const { record, rating, rival, giantKill, bestBreak } = data, change = rating.end - rating.start;
    const list: Slide[] = [{
      id: "matches", kicker: t("你的出場"),
      body: <><Big value={record.played} unit={t("場比賽")} /><p>{t("{frames} 局、{days} 個打球日、{opponents} 位對手。", { frames: data.framesWon + data.framesLost, days: data.days, opponents: data.opponents })}</p>
        <p>{data.busierThan >= 50 ? t("比 {n}% 的球員打得更多。", { n: data.busierThan }) : t("最活躍的是 {month}，打了 {n} 場。", { month: monthLabel(t, data.busiestMonth.month), n: data.busiestMonth.matches })}</p></>,
    }, {
      id: "elo", kicker: t("你的 ELO 之旅"),
      body: <><Big value={signed(change) || "0"} unit="ELO" /><RatingLine series={rating.series} label={t("ELO 由 {start} 到 {end}，最高 {peak}", { start: rating.start, end: rating.end, peak: rating.peak })} />
        <p>{t("由 {start} 走到 {end}，年末排第 {rank}。", { start: rating.start, end: rating.end, rank: data.rank })}</p><p>{t("{day} 登上全年高位 {peak}。", { day: dayLabel(t, rating.peakDay), peak: rating.peak })}</p></>,
    }];
    if (rival) list.push({
      id: "rival", kicker: t("你的最強勁敵"),
      body: <><PlayerBadge player={players.find(item => item.id === rival.id) ?? {}} className="wrap__badge" /><h3>{name(rival.id)}</h3>
        <p>{t("你們交手 {n} 場，你 {wins} 勝 {draws} 和 {losses} 負。", { n: rival.played, wins: rival.wins, draws: rival.draws, losses: rival.losses })}</p>
        <p>{rival.wins > rival.losses ? t("這一年由你話事。") : rival.wins < rival.losses ? t("這筆帳，明年再算。") : t("不分高下，明年再戰。")}</p></>,
    });
    if (giantKill) list.push({
      id: "giant", kicker: t("年度爆冷"),
      body: <><Big value={`${giantKill.own}–${giantKill.other}`} unit="" /><h3>{t("擊敗 {name}", { name: name(giantKill.opponentId) })}</h3><p>{t("{day}，對手當時的 ELO 比你高 {gap} 分。", { day: dayLabel(t, giantKill.day), gap: giantKill.gap })}</p></>,
    });
    if (bestBreak) list.push({
      id: "break", kicker: t("你的最高單桿"),
      body: <><Big value={bestBreak.value} unit={t("分")} /><p>{t("{day}，對 {name}。", { day: dayLabel(t, bestBreak.day), name: name(bestBreak.opponentId) })}</p></>,
    });
    list.push({ id: "style", kicker: t("你的年度球風"), body: <><h3 className="wrap__style">{t(WRAP_STYLES[data.style].title)}</h3><p>{t(WRAP_STYLES[data.style].body)}</p></> });
    return list;
  }

  return <Sheet open title={t("{year} 年度回顧", { year })} onClose={onClose} className={`wrap wrap--${balls[current]}`}>
    <div className="wrap__snow" aria-hidden="true">{Array.from({ length: 14 }, (_, index) => <i key={index} />)}</div>
    <ol className="wrap__progress" aria-hidden="true">{balls.map((ball, index) => <li key={index} className={`ball ball--${ball}${index < current ? " is-potted" : index === current ? " is-current" : ""}`} />)}</ol>
    {/* The page itself is a shortcut for "next"; the buttons below do the same for keyboards. */}
    <div className="wrap__stage" aria-live="polite" onClick={() => current < last && go(current + 1)}>
      <div key={slide.id} className="wrap__slide">
        <i className={`ball ball--${balls[current]} wrap__bauble`} aria-hidden="true" />
        <div className="wrap__text"><p className="wrap__kicker">{slide.kicker}</p>{slide.body}</div>
      </div>
    </div>
    <div className="wrap__actions">
      {current > 0 && <Button type="button" variant="secondary" onClick={() => go(current - 1)}>{t("上一頁")}</Button>}
      {current < last ? <Button type="button" variant="featured" onClick={() => go(current + 1)}>{current === 0 ? t("開始") : t("下一頁")}</Button>
        : wrap ? <Button type="button" variant="featured" onClick={() => onShare(wrapShare(t, wrap, player, players, `${window.location.origin}/p/${encodeURIComponent(player.id)}`))}>{t("分享我的一年")}</Button>
        : canRecord ? <Button type="button" variant="featured" onClick={onRecord}>{t("記錄第一場比賽")}</Button>
        : <Button type="button" variant="featured" onClick={onClose}>{t("完成")}</Button>}
    </div>
  </Sheet>;
}

function Big({ value, unit }: { value: ReactNode; unit: string }) {
  return <p className="wrap__big"><b>{value}</b>{unit && <span>{unit}</span>}</p>;
}

function RatingLine({ series, label }: { series: number[]; label: string }) {
  const low = Math.min(...series), span = Math.max(1, Math.max(...series) - low);
  const point = (value: number, index: number) => `${(index / Math.max(1, series.length - 1) * 296 + 12).toFixed(1)},${(88 - (value - low) / span * 72).toFixed(1)}`;
  const top = series.indexOf(Math.max(...series)), [x, y] = point(series[top], top).split(",");
  return <svg className="wrap__line" viewBox="0 0 320 100" role="img" aria-label={label}><polyline points={series.map(point).join(" ")} /><circle cx={x} cy={y} r="6" /></svg>;
}
