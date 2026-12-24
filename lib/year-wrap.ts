import { officialMatches, ownSides, dayOf, standingsAfter, tally, type OwnSide, type RecordMatch, type RecordPlayer, type Tally } from "./club-record.ts";

/** The Christmas wrap-up: one player's year, told from their own matches. */
export type WrapStyle = "marathon" | "social" | "builder" | "climber" | "decider" | "rookie";
export type YearWrap = {
  year: number; record: Tally; framesWon: number; framesLost: number; days: number; opponents: number;
  /** Share of the club's active players this member out-played by number of matches, 0–100. */
  busierThan: number;
  busiestMonth: { month: string; matches: number };
  rating: { start: number; end: number; peak: number; peakDay: string; series: number[] };
  rank: number;
  rival: ({ id: string } & Tally) | null;
  longestStreak: number;
  /** The win against the opponent rated furthest above them on the day. */
  giantKill: { opponentId: string; gap: number; own: number; other: number; day: string } | null;
  bestBreak: { value: number; opponentId: string; day: string } | null;
  style: WrapStyle;
};
export type ClubYear = { year: number; matches: number; frames: number; players: number; days: number };

/** The year being wrapped, or null outside the window: 18 December to 15 January. */
export function wrapYear(today: string): number | null {
  const [year, month, day] = today.split("-").map(Number);
  if (month === 12 && day >= 18) return year;
  if (month === 1 && day <= 15) return year - 1;
  return null;
}

const inYear = (matches: RecordMatch[], year: number) => officialMatches(matches).filter(match => dayOf(match).startsWith(`${year}-`));

export function clubYear(matches: RecordMatch[], year: number): ClubYear {
  const played = inYear(matches, year);
  return {
    year, matches: played.length, frames: played.reduce((sum, match) => sum + match.scoreA + match.scoreB, 0),
    players: new Set(played.flatMap(match => [match.a, match.b])).size, days: new Set(played.map(dayOf)).size,
  };
}

function longestWinStreak(sides: OwnSide[]) {
  let best = 0, run = 0;
  for (const side of sides) { run = side.result === "W" ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}
const closeShare = (sides: OwnSide[]) => sides.filter(side => Math.abs(side.own - side.other) === 1 && side.own + side.other >= 3).length / sides.length;
const opponentsOf = (sides: OwnSide[]) => new Set(sides.map(side => side.opponentId)).size;
const bestOf = (sides: OwnSide[]) => sides.reduce((best, side) => Math.max(best, side.bestBreak), 0);
const netGain = (sides: OwnSide[]) => sides.at(-1)!.after - sides[0].before;

/** Named after whichever part of the game this player stands highest in the club for, so the label is
 *  about them rather than about who plays most. */
function styleOf(playerId: string, all: Map<string, OwnSide[]>): WrapStyle {
  const mine = all.get(playerId)!;
  if (mine.length < 5) return "rookie";
  const field = [...all.values()].filter(sides => sides.length >= 5);
  const traits: [WrapStyle, (sides: OwnSide[]) => number][] = [
    ["builder", bestOf], ["climber", netGain], ["social", opponentsOf], ["decider", closeShare], ["marathon", sides => sides.length],
  ];
  let chosen: WrapStyle = "marathon", position = Infinity;
  for (const [style, score] of traits) {
    const own = score(mine);
    if (own <= 0) continue;
    const ahead = field.filter(sides => score(sides) > own).length;
    if (ahead < position) { position = ahead; chosen = style; }
  }
  return chosen;
}

export function yearWrap(players: RecordPlayer[], matches: RecordMatch[], playerId: string, year: number): YearWrap | null {
  const played = inYear(matches, year);
  const all = new Map(players.map(player => [player.id, ownSides(played, player.id)] as const).filter(([, sides]) => sides.length));
  const sides = all.get(playerId);
  if (!sides) return null;

  const others = [...all].filter(([id]) => id !== playerId);
  const months = new Map<string, number>(), rivals = new Map<string, OwnSide[]>();
  for (const side of sides) {
    months.set(side.day.slice(0, 7), (months.get(side.day.slice(0, 7)) ?? 0) + 1);
    rivals.set(side.opponentId, [...(rivals.get(side.opponentId) ?? []), side]);
  }
  const [month, count] = [...months].sort((x, y) => y[1] - x[1] || y[0].localeCompare(x[0]))[0];
  const known = new Set(players.map(player => player.id));
  const rival = [...rivals].filter(([id, met]) => known.has(id) && met.length >= 2).sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]))[0];
  const peak = sides.reduce((top, side) => side.after > top.after ? side : top);
  const kill = sides.filter(side => known.has(side.opponentId) && side.result === "W" && side.opponentBefore - side.before >= 1)
    .sort((x, y) => (y.opponentBefore - y.before) - (x.opponentBefore - x.before))[0];
  const bestBreak = sides.reduce((top, side) => side.bestBreak > top.bestBreak ? side : top);
  const ordered = officialMatches(matches).filter(match => dayOf(match) <= `${year}-12-31`);

  return {
    year, record: tally(sides),
    framesWon: sides.reduce((sum, side) => sum + side.own, 0), framesLost: sides.reduce((sum, side) => sum + side.other, 0),
    days: new Set(sides.map(side => side.day)).size, opponents: opponentsOf(sides),
    busierThan: others.length ? Math.round(others.filter(([, theirs]) => theirs.length < sides.length).length / others.length * 100) : 0,
    busiestMonth: { month, matches: count },
    rating: {
      start: Math.round(sides[0].before), end: Math.round(sides.at(-1)!.after), peak: Math.round(Math.max(peak.after, sides[0].before)),
      peakDay: peak.after >= sides[0].before ? peak.day : sides[0].day, series: [sides[0].before, ...sides.map(side => side.after)],
    },
    rank: standingsAfter(players, ordered, ordered.length).find(row => row.id === playerId)?.rank ?? 0,
    rival: rival ? { id: rival[0], ...tally(rival[1]) } : null,
    longestStreak: longestWinStreak(sides),
    giantKill: kill ? { opponentId: kill.opponentId, gap: Math.round(kill.opponentBefore - kill.before), own: kill.own, other: kill.other, day: kill.day } : null,
    bestBreak: bestBreak.bestBreak > 0 ? { value: bestBreak.bestBreak, opponentId: bestBreak.opponentId, day: bestBreak.day } : null,
    style: styleOf(playerId, all),
  };
}
