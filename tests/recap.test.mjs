import test from "node:test";
import assert from "node:assert/strict";
import { afterMatch, unseenResults } from "../lib/after-match.ts";
import { nextPairings, nightDate, nightLink, nightSummary, readNightLink } from "../lib/club-night.ts";
import { daysLeftInSeason, isMonth, seasonSummary, shiftSeason } from "../lib/season.ts";
import { clubYear, wrapYear, yearWrap } from "../lib/year-wrap.ts";
import { storySvg } from "../lib/story-card.ts";
import { createTranslator } from "../lib/i18n/translate.ts";

/* A club whose ratings move by a flat 10 (winner up, loser down), so every expectation can be read off
   the list of results. */
function club(ids, results, start = {}) {
  const rating = Object.fromEntries(ids.map(id => [id, start[id] ?? 1500]));
  const matches = results.map(([a, b, scoreA, scoreB, playedOn, extra = {}], index) => {
    const delta = extra.mode === "2v2" ? 0 : 10 * Math.sign(scoreA - scoreB);
    const match = {
      id: `m${index + 1}`, a, b, scoreA, scoreB, playedOn, status: "confirmed", createdAt: `${playedOn}T12:${String(index).padStart(2, "0")}:00Z`,
      beforeA: rating[a], beforeB: rating[b], afterA: rating[a] + delta, afterB: rating[b] - delta, ...extra,
    };
    rating[a] += delta; rating[b] -= delta;
    return match;
  });
  const players = ids.map(id => ({ id, name: id.toUpperCase(), short: id, initialRating: start[id] ?? 1500, rating: rating[id], active: true }));
  return { players, matches };
}

test("after a match: each player sees their own side, rank move and head-to-head", () => {
  const { players, matches } = club(["a", "b", "c"], [["a", "b", 1, 3, "2026-12-01"], ["a", "b", 3, 1, "2026-12-02"]], { a: 1500, b: 1495, c: 1300 });
  const win = afterMatch(players, matches, "m2", "a"), loss = afterMatch(players, matches, "m2", "b");
  assert.deepEqual([win.side.own, win.side.other, win.side.result, win.side.delta], [3, 1, "W", 10]);
  assert.deepEqual([loss.side.own, loss.side.other, loss.side.result, loss.side.delta], [1, 3, "L", -10]);
  assert.deepEqual([win.rankBefore, win.rankAfter, loss.rankBefore, loss.rankAfter], [2, 1, 1, 2]);
  assert.deepEqual(win.headToHead, { played: 2, wins: 1, draws: 0, losses: 1 });
  assert.equal(win.hook.kind, "h2h-lead");
  assert.equal(afterMatch(players, matches, "m2", "c"), null, "not a participant");
});
test("after a match: one win behind asks for the equaliser, and a close player above is the next target", () => {
  const behind = club(["a", "b"], [["a", "b", 1, 3, "2026-12-01"]]);
  assert.deepEqual(afterMatch(behind.players, behind.matches, "m1", "a").hook, { kind: "h2h-level" });
  const chase = club(["a", "b", "c"], [["a", "b", 3, 0, "2026-12-01"]], { a: 1500, b: 1400, c: 1530 });
  assert.deepEqual(afterMatch(chase.players, chase.matches, "m1", "a").hook, { kind: "rank", rank: 1, name: "C", gap: 20 });
});
test("after a match: feats only count what had happened by then", () => {
  const breaks = value => ({ highBreaks: [{ playerId: "a", value }] });
  const { players, matches } = club(["a", "b"], [["a", "b", 2, 0, "2026-12-01", breaks(30)], ["a", "b", 2, 0, "2026-12-02", breaks(41)], ["a", "b", 2, 0, "2026-12-03"], ["a", "b", 2, 0, "2026-12-04", breaks(60)]]);
  assert.deepEqual(afterMatch(players, matches, "m1", "a").feats, [{ kind: "first" }, { kind: "break", value: 30, previous: 0 }]);
  assert.deepEqual(afterMatch(players, matches, "m2", "a").feats, [{ kind: "break", value: 41, previous: 30 }]);
  assert.deepEqual(afterMatch(players, matches, "m3", "a").feats, [{ kind: "streak", count: 3 }]);
});
test("2v2 entertainment games never reach the after-match screen", () => {
  const { players, matches } = club(["a", "b"], [["a", "b", 2, 0, "2026-12-01", { mode: "2v2" }]]);
  assert.equal(afterMatch(players, matches, "m1", "a"), null);
});
test("new results: the first visit announces nothing, later ones only what is new and mine", () => {
  const { matches } = club(["a", "b", "c"], [["a", "b", 2, 0, "2026-12-01"], ["b", "c", 2, 0, "2026-12-02"], ["c", "a", 2, 0, "2026-12-03"]]);
  assert.deepEqual(unseenResults(matches, "a", null), []);
  assert.deepEqual(unseenResults(matches, "a", ["m1"]).map(match => match.id), ["m3"]);
});

test("club night: past midnight still belongs to the evening before", () => {
  assert.equal(nightDate(new Date(2026, 11, 25, 1, 30)), "2026-12-24");
  assert.equal(nightDate(new Date(2026, 11, 25, 19, 0)), "2026-12-25");
});
test("club night: only the chosen group's games on that date count, in finishing order", () => {
  const { players, matches } = club(["a", "b", "c", "d"], [["a", "b", 3, 0, "2026-12-24"], ["b", "c", 3, 1, "2026-12-24"], ["c", "d", 3, 0, "2026-12-24"], ["a", "c", 3, 0, "2026-12-23"]]);
  const night = nightSummary(matches, "2026-12-24", ["a", "b", "c"]);
  assert.deepEqual([night.matches.length, night.frames], [2, 7]);
  assert.deepEqual(night.table.map(line => [line.id, line.wins, line.losses, line.frameDiff]), [["a", 1, 0, 3], ["b", 1, 1, -1], ["c", 0, 1, -2]]);
  assert.deepEqual(nightSummary(matches, "2026-12-24", []).roster, ["a", "b", "c", "d"], "nobody chosen: whoever played");
  assert.deepEqual(nextPairings(night, players)[0], { a: "a", b: "c", metTonight: 0 });
  assert.deepEqual(nextPairings(night, players, "c").map(pair => [pair.a, pair.b]), [["c", "a"], ["c", "b"]], "a member is always listed first");
});
test("club night: the shared link carries the group and rejects junk", () => {
  const link = new URL(nightLink("https://x.hk", "2026-12-24", ["a", "b"]));
  assert.deepEqual(readNightLink(link.search), { date: "2026-12-24", roster: ["a", "b"] });
  assert.equal(readNightLink("?night=tonight"), null);
  assert.equal(readNightLink(""), null);
});

test("season: months step across years and count down", () => {
  assert.deepEqual([shiftSeason("2026-12", 1), shiftSeason("2026-01", -1)], ["2027-01", "2025-12"]);
  assert.deepEqual([daysLeftInSeason("2026-12", "2026-12-24"), daysLeftInSeason("2026-12", "2026-12-31"), daysLeftInSeason("2026-11", "2026-12-24")], [7, 0, 0]);
  assert.deepEqual([isMonth("2026-12"), isMonth("2026-13"), isMonth(null)], [true, false, false]);
});
test("season: honours come from that month alone", () => {
  const { players, matches } = club(["a", "b", "c"], [
    ["a", "b", 3, 0, "2026-11-30", { highBreaks: [{ playerId: "a", value: 90 }] }],
    ["a", "b", 3, 0, "2026-12-01"], ["b", "a", 3, 0, "2026-12-02"], ["a", "c", 3, 0, "2026-12-03", { highBreaks: [{ playerId: "c", value: 44 }] }], ["a", "c", 3, 0, "2026-12-04"], ["a", "c", 3, 0, "2026-12-05"],
  ]);
  const season = seasonSummary(players, matches, "2026-12");
  assert.deepEqual([season.matches, season.players, season.nights], [5, 3, 5]);
  assert.equal(season.table.length, 3);
  assert.equal(season.table[0].id, "a", "most wins leads the month");
  assert.equal(season.table.reduce((sum, line) => sum + line.played, 0), 10, "two sides per match, none from other months");
  assert.deepEqual(season.improved.map(line => [line.id, line.value]), [["a", 30]], "b played too few, c went down");
  assert.deepEqual(season.breaks.map(line => [line.id, line.value]), [["c", 44]]);
  assert.deepEqual(season.opponents[0], { id: "a", value: 2 });
  assert.deepEqual([season.rivalries[0].a, season.rivalries[0].b, season.rivalries[0].winsA, season.rivalries[0].winsB], ["a", "b", 1, 1], "level beats one-sided");
});

test("year wrap: open 18 December to 15 January, always for the year that is ending", () => {
  assert.deepEqual(["2026-12-17", "2026-12-18", "2026-12-24", "2027-01-15", "2027-01-16"].map(wrapYear), [null, 2026, 2026, 2026, null]);
});
test("year wrap: tells one player's year from that year's matches only", () => {
  const { players, matches } = club(["a", "b", "c"], [
    ["a", "b", 0, 3, "2025-12-31"], ["a", "b", 3, 2, "2026-03-01"], ["a", "b", 3, 0, "2026-03-02", { highBreaks: [{ playerId: "a", value: 52 }] }],
    ["b", "a", 3, 1, "2026-04-01"], ["a", "c", 4, 2, "2026-04-02"], ["a", "c", 0, 1, "2027-01-02"],
  ], { a: 1500, b: 1500, c: 1700 });
  const wrap = yearWrap(players, matches, "a", 2026);
  assert.deepEqual(wrap.record, { played: 4, wins: 3, draws: 0, losses: 1 });
  assert.deepEqual([wrap.framesWon, wrap.framesLost, wrap.days, wrap.opponents], [11, 7, 4, 2]);
  assert.deepEqual([wrap.rating.start, wrap.rating.end, wrap.rating.peak, wrap.rating.peakDay], [1490, 1510, 1510, "2026-03-02"]);
  assert.deepEqual(wrap.rival, { id: "b", played: 3, wins: 2, draws: 0, losses: 1 });
  assert.deepEqual([wrap.giantKill.opponentId, wrap.giantKill.gap], ["c", 200]);
  assert.deepEqual(wrap.bestBreak, { value: 52, opponentId: "b", day: "2026-03-02" });
  assert.equal(wrap.longestStreak, 2);
  assert.equal(wrap.style, "rookie", "under five matches");
  assert.equal(clubYear(matches, 2026).matches, 4);
});
test("year wrap: a member with no matches has no personal wrap, and one match is enough for one", () => {
  const { players, matches } = club(["a", "b", "c"], [["a", "b", 1, 3, "2026-05-01"]]);
  assert.equal(yearWrap(players, matches, "c", 2026), null);
  const wrap = yearWrap(players, matches, "a", 2026);
  assert.deepEqual([wrap.rival, wrap.giantKill, wrap.bestBreak, wrap.longestStreak, wrap.rating.peak], [null, null, null, 0, 1500]);
});

test("the recap card draws, escapes names and only decorates the festive one", () => {
  const card = festive => ({ kind: "recap", ribbon: "2026", title: "A & <B>", subtitle: "s", person: null, hero: { value: "12", label: "l" }, rows: [{ label: "x", value: "1", detail: "y" }], footer: "F", festive, url: "" });
  const draw = festive => storySvg(createTranslator("zh-Hant"), card(festive), () => "#155e52");
  assert.match(draw(false), /A &amp; &lt;B&gt;/);
  assert.ok(draw(true).length > draw(false).length);
});
