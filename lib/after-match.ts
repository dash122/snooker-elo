import { officialMatches, ownSides, standingsAfter, tally, type OwnSide, type RecordMatch, type RecordPlayer, type Tally } from "./club-record.ts";

/** What a result meant to one of the two players, and the reason to play the next one. */
export type Feat =
  | { kind: "first" }
  | { kind: "break"; value: number; previous: number }
  | { kind: "streak"; count: number }
  | { kind: "milestone"; count: number }
  | { kind: "peak"; rating: number };

export type Hook =
  /** One win behind, level, or one ahead against this opponent. */
  | { kind: "h2h-level" } | { kind: "h2h-lead" } | { kind: "h2h-defend" }
  | { kind: "rank"; rank: number; name: string; gap: number }
  | { kind: "rematch" };

export type AfterMatch = {
  side: OwnSide; rankBefore: number; rankAfter: number; headToHead: Tally; feats: Feat[]; hook: Hook;
};

const MILESTONES = new Set([5, 10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500]);
/** A gap wider than this is not "one good match away", so it is not offered as the next target. */
const REACHABLE_GAP = 40;

export function afterMatch(players: RecordPlayer[], matches: RecordMatch[], matchId: string, playerId: string): AfterMatch | null {
  const ordered = officialMatches(matches);
  const index = ordered.findIndex(match => match.id === matchId);
  if (index < 0) return null;
  /* Only what had happened by then: a result read a day later, or one logged for an earlier date,
     must not claim credit for matches that came after it. */
  const sides = ownSides(ordered.slice(0, index + 1), playerId);
  const side = sides.at(-1);
  if (!side || side.match.id !== matchId) return null;
  const earlier = sides.slice(0, -1);

  const before = standingsAfter(players, ordered, index), after = standingsAfter(players, ordered, index + 1);
  const rankBefore = before.find(row => row.id === playerId)?.rank ?? 0;
  const rankAfter = after.find(row => row.id === playerId)?.rank ?? 0;
  const headToHead = tally(sides.filter(item => item.opponentId === side.opponentId));

  const feats: Feat[] = [];
  if (!earlier.length) feats.push({ kind: "first" });
  const previousBreak = Math.max(0, ...earlier.map(item => item.bestBreak));
  if (side.bestBreak > previousBreak) feats.push({ kind: "break", value: side.bestBreak, previous: previousBreak });
  let streak = 0;
  for (let i = sides.length - 1; i >= 0 && sides[i].result === "W"; i--) streak++;
  if (streak >= 3) feats.push({ kind: "streak", count: streak });
  if (earlier.length >= 5 && side.after > Math.max(sides[0].before, ...earlier.map(item => item.after))) feats.push({ kind: "peak", rating: Math.round(side.after) });
  if (MILESTONES.has(sides.length)) feats.push({ kind: "milestone", count: sides.length });

  return { side, rankBefore, rankAfter, headToHead, feats, hook: nextHook(players, after, playerId, headToHead) };
}

function nextHook(players: RecordPlayer[], table: ReturnType<typeof standingsAfter>, playerId: string, record: Tally): Hook {
  const difference = record.wins - record.losses;
  if (difference === -1) return { kind: "h2h-level" };
  if (difference === 0 && record.played > 1) return { kind: "h2h-lead" };
  const position = table.findIndex(row => row.id === playerId);
  const above = position > 0 ? table[position - 1] : null;
  const gap = above ? Math.max(1, Math.ceil(above.rating - table[position].rating)) : Infinity;
  if (above && gap <= REACHABLE_GAP) return { kind: "rank", rank: above.rank, name: players.find(player => player.id === above.id)?.name ?? "", gap };
  if (difference === 1 && record.played > 1) return { kind: "h2h-defend" };
  return { kind: "rematch" };
}

/** Results that arrived since this device last looked. `seen` is null the first time, when the whole
 *  back catalogue is taken as read rather than announced as news. */
export function unseenResults(matches: RecordMatch[], playerId: string, seen: string[] | null): RecordMatch[] {
  if (!seen) return [];
  const known = new Set(seen);
  return officialMatches(matches).filter(match => (match.a === playerId || match.b === playerId) && !known.has(match.id)).reverse();
}
