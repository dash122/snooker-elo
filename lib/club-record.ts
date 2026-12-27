/** Shared readings of the club's match list: the order results happened in, one player's side of a
 *  match, and the table as it stood at any point. The after-match screen, club night, the monthly
 *  season and the year wrap-up all read the club through these, so they cannot disagree. */

export type RecordPlayer = {
  id: string; name: string; short: string; colour?: string | null; avatar?: string | null;
  rating: number; initialRating: number; active: boolean;
};

export type RecordMatch = {
  id: string; a: string; b: string; mode?: string; status: string;
  scoreA: number; scoreB: number; playedOn: string; createdAt: string;
  beforeA: number; beforeB: number; afterA: number; afterB: number;
  highBreaks?: { playerId: string; value: number }[];
};

export type Outcome = "W" | "D" | "L";
export type OwnSide = {
  match: RecordMatch; opponentId: string; own: number; other: number; result: Outcome;
  before: number; after: number; delta: number; opponentBefore: number; bestBreak: number; day: string;
};
export type Tally = { played: number; wins: number; draws: number; losses: number };

export const dayOf = (match: Pick<RecordMatch, "playedOn" | "createdAt">) => match.playedOn || match.createdAt.slice(0, 10);

/** Confirmed rated matches, oldest first, in the order the rating replay applies them. 2v2 is
 *  entertainment only and never counts. */
export function officialMatches<M extends RecordMatch>(matches: M[]): M[] {
  return matches.filter(match => match.status === "confirmed" && match.mode !== "2v2" && match.a !== match.b)
    .sort((x, y) => dayOf(x).localeCompare(dayOf(y)) || x.createdAt.localeCompare(y.createdAt));
}

export function ownSide(match: RecordMatch, id: string): OwnSide | null {
  if (match.a !== id && match.b !== id) return null;
  const isA = match.a === id;
  const own = isA ? match.scoreA : match.scoreB, other = isA ? match.scoreB : match.scoreA;
  const before = isA ? match.beforeA : match.beforeB, after = isA ? match.afterA : match.afterB;
  return {
    match, opponentId: isA ? match.b : match.a, own, other,
    result: own > other ? "W" : own < other ? "L" : "D",
    before, after, delta: after - before, opponentBefore: isA ? match.beforeB : match.beforeA,
    bestBreak: bestBreakIn(match, id), day: dayOf(match),
  };
}

export const ownSides = (ordered: RecordMatch[], id: string) =>
  ordered.flatMap(match => { const side = ownSide(match, id); return side ? [side] : []; });

export function bestBreakIn(match: RecordMatch, id: string) {
  return (match.highBreaks ?? []).reduce((best, item) =>
    item.playerId === id && item.value > best && item.value <= 147 ? item.value : best, 0);
}

export function tally(sides: Pick<OwnSide, "result">[]): Tally {
  const count = (result: Outcome) => sides.filter(side => side.result === result).length;
  return { played: sides.length, wins: count("W"), draws: count("D"), losses: count("L") };
}

export type StandingLine = Tally & { id: string; frameDiff: number; delta: number };

/** The club-night table for any set of matches (an evening, a calendar day, a month): most wins first,
 *  then frame difference, rating gained and matches played. A full tie keeps the order of `ids`. */
export function standings(played: RecordMatch[], ids: string[]): StandingLine[] {
  return ids.map(id => {
    const sides = ownSides(played, id);
    return {
      id, ...tally(sides),
      frameDiff: sides.reduce((sum, side) => sum + side.own - side.other, 0),
      delta: sides.reduce((sum, side) => sum + side.delta, 0),
    };
  }).sort((x, y) => y.wins - x.wins || y.frameDiff - x.frameDiff || y.delta - x.delta || y.played - x.played);
}

/** Everyone's position after the first `count` matches of `ordered`, by the leaderboard's own order:
 *  rating, then matches played, then name. */
export function standingsAfter(players: RecordPlayer[], ordered: RecordMatch[], count: number) {
  const rating = new Map(players.map(player => [player.id, player.initialRating]));
  const played = new Map<string, number>();
  for (const match of ordered.slice(0, count)) {
    rating.set(match.a, match.afterA); rating.set(match.b, match.afterB);
    for (const id of [match.a, match.b]) played.set(id, (played.get(id) ?? 0) + 1);
  }
  return [...players]
    .sort((x, y) => rating.get(y.id)! - rating.get(x.id)! || (played.get(y.id) ?? 0) - (played.get(x.id) ?? 0) || x.name.localeCompare(y.name))
    .map((player, index) => ({ id: player.id, rating: rating.get(player.id)!, rank: index + 1 }));
}

export const pairKey = (x: string, y: string) => x < y ? `${x}|${y}` : `${y}|${x}`;
