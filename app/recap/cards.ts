import type { Translator } from "../../lib/i18n/translate";
import { msg } from "../../lib/i18n/translate";
import { calendarDateLabel, monthYearLabel } from "../../lib/i18n/format";
import type { RecordPlayer } from "../../lib/club-record";
import type { NightSummary } from "../../lib/club-night";
import type { SeasonSummary } from "../../lib/season";
import type { WrapStyle, YearWrap } from "../../lib/year-wrap";
import type { RecapStoryCard } from "../../lib/story-card";

/** Everything the share sheet needs for a recap. The picture and the WhatsApp text are built from the
 *  same summary, so they cannot quote different numbers. */
export type RecapShare = { kind: "night" | "season" | "wrap"; card: RecapStoryCard; message: string; url: string; title: string };

export const nameIn = (t: Translator, players: RecordPlayer[], id: string) => players.find(player => player.id === id)?.name ?? t("已移除球員");
export const signed = (value: number) => {
  const whole = Math.round(Math.abs(value));
  return whole ? `${value > 0 ? "+" : "−"}${whole}` : "0";
};
export const dayLabel = (t: Translator, day: string) => calendarDateLabel(day.slice(0, 4), day.slice(5, 7), day.slice(8, 10), t.locale);
export const monthLabel = (t: Translator, month: string) => monthYearLabel(month.slice(0, 4), month.slice(5, 7), t.locale);

export const WRAP_STYLES: Record<WrapStyle, { title: string; body: string }> = {
  builder: { title: msg("單桿建築師"), body: msg("一上手就捨不得離開球檯，單桿度數在球會名列前茅。") },
  climber: { title: msg("攀登者"), body: msg("全年 ELO 升幅在球會名列前茅，每一局都在進步。") },
  social: { title: msg("球會交際王"), body: msg("誰來都奉陪，你對戰過的對手比大部分會員都多。") },
  decider: { title: msg("決勝局專家"), body: msg("你的比賽經常打到最後一局才分勝負，心臟夠強。") },
  marathon: { title: msg("球檯鐵人"), body: msg("球檯就是你的主場，出場次數在球會名列前茅。") },
  rookie: { title: msg("新星登場"), body: msg("故事才剛剛開始，明年就看你的了。") },
};

export function nightShare(t: Translator, night: NightSummary, players: RecordPlayer[], url: string): RecapShare {
  const leader = night.table[0], day = dayLabel(t, night.date);
  const lines = night.table.filter(line => line.played).slice(0, 5);
  const title = t("{day} 球會夜", { day });
  return {
    kind: "night", title, url,
    message: [
      `🎱 ${title}`,
      t("{players} 人 · {matches} 場 · {frames} 局", { players: night.roster.length, matches: night.matches.length, frames: night.frames }),
      ...lines.map((line, index) => `${index + 1}. ${nameIn(t, players, line.id)} ${t("{wins} 勝 {losses} 負", { wins: line.wins, losses: line.losses })}`),
      ...(night.topBreak ? [t("最高單桿 {value}（{name}）", { value: night.topBreak.value, name: nameIn(t, players, night.topBreak.playerId) })] : []),
      url,
    ].join("\n"),
    card: {
      kind: "recap", ribbon: t("球會夜"), title: leader && leader.wins ? nameIn(t, players, leader.id) : title,
      subtitle: leader && leader.wins ? t("{day} 之星 · {wins} 勝 {losses} 負", { day, wins: leader.wins, losses: leader.losses }) : t("旗鼓相當的一晚"),
      person: null, hero: { value: String(night.matches.length), label: t("場比賽 · 共 {frames} 局", { frames: night.frames }) },
      rows: lines.map((line, index) => ({
        label: t("第 {rank} 名", { rank: index + 1 }), detail: nameIn(t, players, line.id),
        value: t("{wins} 勝 {losses} 負", { wins: line.wins, losses: line.losses }),
      })),
      footer: "SNOOKER ELO  ·  CLUB NIGHT", festive: false, url,
    },
  };
}

export function seasonShare(t: Translator, season: SeasonSummary, players: RecordPlayer[], url: string): RecapShare {
  const label = monthLabel(t, season.month), title = t("{month}賽季", { month: label });
  const rival = season.rivalries[0];
  const rows = [
    season.improved[0] && { label: t("進步最大"), detail: nameIn(t, players, season.improved[0].id), value: `${signed(season.improved[0].value)} ELO` },
    season.breaks[0] && { label: t("最高單桿"), detail: nameIn(t, players, season.breaks[0].id), value: String(season.breaks[0].value) },
    season.opponents[0] && { label: t("最多對手"), detail: nameIn(t, players, season.opponents[0].id), value: t("{n} 位", { n: season.opponents[0].value }) },
    rival && { label: t("最佳對手戲"), detail: `${nameIn(t, players, rival.a)} × ${nameIn(t, players, rival.b)}`, value: t("{n} 場", { n: rival.played }) },
  ].filter((row): row is { label: string; detail: string; value: string } => Boolean(row));
  return {
    kind: "season", title, url,
    message: [`🏆 ${title}`, t("{players} 人 · {matches} 場 · {frames} 局", { players: season.players, matches: season.matches, frames: season.frames }),
      ...rows.map(row => `${row.label} · ${row.detail} · ${row.value}`), url].join("\n"),
    card: {
      kind: "recap", ribbon: t("每月賽季"), title: label, subtitle: t("{players} 位球員 · {nights} 個打球日", { players: season.players, nights: season.nights }),
      person: null, hero: { value: String(season.matches), label: t("場比賽 · 共 {frames} 局", { frames: season.frames }) },
      rows, footer: "SNOOKER ELO  ·  SEASON RECAP", festive: false, url,
    },
  };
}

export function wrapShare(t: Translator, wrap: YearWrap, player: RecordPlayer, players: RecordPlayer[], url: string): RecapShare {
  const { record, rating, rival, bestBreak } = wrap;
  const style = t(WRAP_STYLES[wrap.style].title), change = rating.end - rating.start;
  const rows = [
    { label: t("全年 ELO"), detail: `${rating.start} → ${rating.end}`, value: signed(change) || "0" },
    { label: t("戰績"), detail: t("{wins} 勝 {draws} 和 {losses} 負", { wins: record.wins, draws: record.draws, losses: record.losses }), value: `${Math.round(record.wins / record.played * 100)}%` },
    rival && { label: t("最強勁敵"), detail: nameIn(t, players, rival.id), value: t("{n} 場", { n: rival.played }) },
    bestBreak && { label: t("最高單桿"), detail: dayLabel(t, bestBreak.day), value: String(bestBreak.value) },
    { label: t("年度球風"), detail: style, value: `#${wrap.rank}` },
  ].filter((row): row is { label: string; detail: string; value: string } => Boolean(row));
  const title = t("{name} 的 {year} 桌球年", { name: player.name, year: wrap.year });
  return {
    kind: "wrap", title, url,
    message: [`🎄 ${title}`, t("全年 {n} 場比賽，年度球風：{style}", { n: record.played, style }),
      t("ELO {start} → {end}", { start: rating.start, end: rating.end }),
      ...(bestBreak ? [t("最高單桿 {highestBreak}", { highestBreak: bestBreak.value })] : []), url].join("\n"),
    card: {
      kind: "recap", ribbon: t("{year} 年度回顧", { year: wrap.year }), title: player.name, subtitle: style,
      person: { name: player.name, short: player.short, colour: player.colour ?? null, avatar: player.avatar ?? null },
      hero: { value: String(record.played), label: t("場比賽 · 共 {frames} 局", { frames: wrap.framesWon + wrap.framesLost }) },
      rows, footer: `SNOOKER ELO  ·  ${wrap.year} WRAPPED`, festive: true, url,
    },
  };
}
