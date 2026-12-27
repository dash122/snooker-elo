import { dayOf, officialMatches, ownSides, pairKey, standings, type RecordMatch, type RecordPlayer, type StandingLine } from "./club-record.ts";

/** A calendar month as a season: four honours that the top of the ELO table does not win by default. */
export type SeasonLine = { id: string; value: number; matchId?: string };
export type SeasonRivalry = { a: string; b: string; played: number; winsA: number; winsB: number; draws: number };
export type SeasonSummary = {
  month: string; matches: number; frames: number; players: number; nights: number;
  /** Everyone who played this month, in the club-night order. */
  table: StandingLine[];
  /** Net rating gained this month, best first; only players with enough matches to mean it. */
  improved: SeasonLine[];
  /** Different opponents faced. */
  opponents: SeasonLine[];
  breaks: SeasonLine[];
  rivalries: SeasonRivalry[];
};

export const IMPROVED_MIN_MATCHES = 3;
export const RIVALRY_MIN_MATCHES = 2;
export const monthOf = (date: string) => date.slice(0, 7);
export const isMonth = (value: string | null | undefined): value is string => /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? "");

export function shiftSeason(month: string, by: number) {
  const [year, index] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, index - 1 + by, 1));
  return date.toISOString().slice(0, 7);
}
export function daysLeftInSeason(month: string, today: string) {
  if (monthOf(today) !== month) return 0;
  return Math.round((Date.parse(`${shiftSeason(month, 1)}-01T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5) - 1;
}

export function seasonSummary(players: RecordPlayer[], matches: RecordMatch[], month: string): SeasonSummary {
  const known = new Set(players.map(player => player.id));
  const played = officialMatches(matches).filter(match => monthOf(dayOf(match)) === month && known.has(match.a) && known.has(match.b));
  const improved: SeasonLine[] = [], opponents: SeasonLine[] = [], breaks: SeasonLine[] = [];
  for (const { id } of players) {
    const sides = ownSides(played, id);
    if (!sides.length) continue;
    const gain = sides.reduce((sum, side) => sum + side.delta, 0);
    if (sides.length >= IMPROVED_MIN_MATCHES && Math.round(gain) > 0) improved.push({ id, value: Math.round(gain) });
    opponents.push({ id, value: new Set(sides.map(side => side.opponentId)).size });
    const best = sides.reduce((top, side) => side.bestBreak > top.bestBreak ? side : top);
    if (best.bestBreak > 0) breaks.push({ id, value: best.bestBreak, matchId: best.match.id });
  }
  const table = standings(played, [...new Set(played.flatMap(match => [match.a, match.b]))]);
  const gamesPlayed = (id: string) => played.filter(match => match.a === id || match.b === id).length;
  const byValue = (x: SeasonLine, y: SeasonLine) => y.value - x.value || gamesPlayed(y.id) - gamesPlayed(x.id) || x.id.localeCompare(y.id);

  const pairs = new Map<string, SeasonRivalry>();
  for (const match of played) {
    const key = pairKey(match.a, match.b), [a, b] = key.split("|");
    const pair = pairs.get(key) ?? { a, b, played: 0, winsA: 0, winsB: 0, draws: 0 };
    pair.played++;
    if (match.scoreA === match.scoreB) pair.draws++;
    else if ((match.scoreA > match.scoreB ? match.a : match.b) === a) pair.winsA++;
    else pair.winsB++;
    pairs.set(key, pair);
  }
  const lead = (pair: SeasonRivalry) => Math.abs(pair.winsA - pair.winsB);
  return {
    month, matches: played.length, players: table.length, table, nights: new Set(played.map(dayOf)).size,
    frames: played.reduce((sum, match) => sum + match.scoreA + match.scoreB, 0),
    improved: improved.sort(byValue), opponents: opponents.sort(byValue), breaks: breaks.sort(byValue),
    /* The best rivalry is met often and still undecided: every win of lead costs it a meeting. */
    rivalries: [...pairs.values()].filter(pair => pair.played >= RIVALRY_MIN_MATCHES)
      .sort((x, y) => (y.played - lead(y)) - (x.played - lead(x)) || y.played - x.played || x.a.localeCompare(y.a) || x.b.localeCompare(y.b)),
  };
}
