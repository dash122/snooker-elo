import { localDate } from "./local-date.ts";
import { bestBreakIn, dayOf, officialMatches, ownSides, pairKey, tally, type RecordMatch, type RecordPlayer } from "./club-record.ts";

/** Club night: the matches a group plays on one evening, read as a small table of its own.
 *
 *  Nothing about a night is stored on the server. The results are ordinary matches; who is here is
 *  kept on the device that chose it and carried in the shared link. */

/** A session that runs past midnight still belongs to the evening it started. */
const ROLLOVER_HOURS = 5;
export const nightDate = (now: Date = new Date()) => localDate(0, new Date(now.getTime() - ROLLOVER_HOURS * 36e5));

export type NightLine = { id: string; played: number; wins: number; draws: number; losses: number; frameDiff: number; delta: number };
export type NightSummary = {
  date: string; roster: string[]; matches: RecordMatch[]; frames: number; table: NightLine[];
  topBreak: { playerId: string; value: number } | null;
};

export function nightSummary(matches: RecordMatch[], date: string, chosen: string[]): NightSummary {
  const tonight = officialMatches(matches).filter(match => dayOf(match) === date);
  /* With nobody picked yet, whoever has already played today is the night. Once a group is chosen it
     is the whole truth, so another group's evening elsewhere never leaks into this table. */
  const roster = chosen.length ? [...new Set(chosen)] : [...new Set(tonight.flatMap(match => [match.a, match.b]))];
  const here = new Set(roster);
  const played = tonight.filter(match => here.has(match.a) && here.has(match.b));
  const table = roster.map(id => {
    const sides = ownSides(played, id);
    return {
      id, ...tally(sides),
      frameDiff: sides.reduce((sum, side) => sum + side.own - side.other, 0),
      delta: sides.reduce((sum, side) => sum + side.delta, 0),
    };
  }).sort((x, y) => y.wins - x.wins || y.frameDiff - x.frameDiff || y.delta - x.delta || y.played - x.played || roster.indexOf(x.id) - roster.indexOf(y.id));
  let topBreak: NightSummary["topBreak"] = null;
  for (const match of played) for (const id of [match.a, match.b]) {
    const value = bestBreakIn(match, id);
    if (value > (topBreak?.value ?? 0)) topBreak = { playerId: id, value };
  }
  return { date, roster, matches: played.reverse(), frames: played.reduce((sum, match) => sum + match.scoreA + match.scoreB, 0), table, topBreak };
}

export type Pairing = { a: string; b: string; metTonight: number };

/** Who should play next: pairs who have not met tonight, then those who have waited longest, then the
 *  closest ratings. `forPlayer` narrows it to one person's opponents. */
export function nextPairings(night: NightSummary, players: RecordPlayer[], forPlayer?: string): Pairing[] {
  const rating = new Map(players.map(player => [player.id, player.rating]));
  const met = new Map<string, number>(), games = new Map<string, number>();
  for (const match of night.matches) {
    met.set(pairKey(match.a, match.b), (met.get(pairKey(match.a, match.b)) ?? 0) + 1);
    for (const id of [match.a, match.b]) games.set(id, (games.get(id) ?? 0) + 1);
  }
  const pairs: Pairing[] = [];
  night.roster.forEach((a, index) => night.roster.slice(index + 1).forEach(b => {
    if (forPlayer && a !== forPlayer && b !== forPlayer) return;
    const [first, second] = b === forPlayer ? [b, a] : [a, b];
    pairs.push({ a: first, b: second, metTonight: met.get(pairKey(a, b)) ?? 0 });
  }));
  const load = (pair: Pairing) => (games.get(pair.a) ?? 0) + (games.get(pair.b) ?? 0);
  const gap = (pair: Pairing) => Math.abs((rating.get(pair.a) ?? 0) - (rating.get(pair.b) ?? 0));
  return pairs.sort((x, y) => x.metTonight - y.metTonight || load(x) - load(y) || gap(x) - gap(y));
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export function nightLink(origin: string, date: string, roster: string[]) {
  const query = new URLSearchParams({ night: date });
  if (roster.length) query.set("with", roster.join(","));
  return `${origin}/?${query}`;
}
export function readNightLink(search: string): { date: string; roster: string[] } | null {
  const query = new URLSearchParams(search), date = query.get("night") ?? "";
  if (!DATE.test(date)) return null;
  return { date, roster: (query.get("with") ?? "").split(",").filter(Boolean).slice(0, 40) };
}
