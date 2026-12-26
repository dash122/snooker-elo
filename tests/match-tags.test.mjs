import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  MATCH_TAG_PRESETS, PLAYER_TAG_PRESETS, TAG_MAX_LENGTH, canRemoveTag, canTagMatch, countTagLabels, rankTaggedPlayers, editTagGroup, groupMatchTags, removeTagGroup, matchParticipants, normaliseTagLabel, summarisePlayerTags, tagTone, validateTagLabel,
} from "../lib/match-tags.ts";

const tag = (id, matchId, playerId, label, authorId) => ({ id, matchId, playerId, label, authorId, createdAt: "2026-12-01T00:00:00.000Z" });

test("labels are trimmed, de-hashed and bounded by visible characters", () => {
  assert.equal(normaliseTagLabel("  #袋口   緊 "), "袋口 緊");
  assert.equal(normaliseTagLabel("＃遲到"), "遲到");
  assert.equal(normaliseTagLabel(42), "");
  assert.deepEqual(validateTagLabel("球".repeat(TAG_MAX_LENGTH)), { ok: true, label: "球".repeat(TAG_MAX_LENGTH) });
  assert.equal(validateTagLabel("球".repeat(TAG_MAX_LENGTH + 1)).ok, false);
  assert.equal(validateTagLabel("   ").ok, false);
  assert.equal(validateTagLabel("https://x.co").ok, false);
  assert.equal(validateTagLabel("<b>").ok, false);
});

test("only players in the match, or an admin, can tag it; nobody tags a voided match", () => {
  const match = { a: "p1", b: "p2", a2: null, b2: undefined, status: "confirmed" };
  assert.deepEqual(matchParticipants(match), ["p1", "p2"]);
  assert.ok(canTagMatch(match, "p1", false));
  assert.ok(!canTagMatch(match, "p3", false));
  assert.ok(!canTagMatch(match, undefined, false));
  assert.ok(canTagMatch(match, undefined, true));
  assert.ok(!canTagMatch({ ...match, status: "void" }, "p1", true));
  assert.ok(canTagMatch({ a: "p1", b: "p2", a2: "p3", b2: "p4", status: "confirmed" }, "p4", false));
});

test("only the author or an admin can take a tag back", () => {
  assert.ok(canRemoveTag({ authorId: "p1" }, "p1", false));
  assert.ok(!canRemoveTag({ authorId: "p1" }, "p2", false));
  assert.ok(canRemoveTag({ authorId: "p1" }, "p2", true));
});

test("the same tag from several members folds into one chip with a count", () => {
  const tags = [
    tag("1", "m1", "p2", "遲到", "p1"),
    tag("2", "m1", "p2", "遲到", "p3"),
    tag("3", "m1", null, "袋口緊", "p2"),
    tag("4", "m1", "p1", "準時", "p2"),
  ];
  const groups = groupMatchTags(tags, "p1", ["p1", "p2"]);
  assert.deepEqual(groups.map(g => [g.playerId, g.label, g.count]), [[null, "袋口緊", 1], ["p1", "準時", 1], ["p2", "遲到", 2]]);
  assert.equal(groups.find(g => g.label === "遲到").mine.id, "1");
  assert.equal(groups.find(g => g.label === "袋口緊").mine, null);
  assert.equal(tagTone("遲到"), "caution");
  assert.equal(tagTone("準時"), "positive");
  assert.equal(tagTone("自訂"), "neutral");
});

test("a profile counts each tag once per match, not once per author", () => {
  const tags = [
    tag("1", "m1", "p2", "遲到", "p1"),
    tag("2", "m1", "p2", "遲到", "p3"),
    tag("3", "m2", "p2", "遲到", "p1"),
    tag("4", "m3", "p2", "準時", "p1"),
    tag("5", "m3", null, "袋口緊", "p1"),
    tag("6", "m3", "p1", "準時", "p2"),
  ];
  assert.deepEqual(summarisePlayerTags(tags, "p2").map(s => [s.label, s.matches, s.count]), [["遲到", 2, 3], ["準時", 1, 1]]);
  const tied = [tag("1", "m1", "p2", "遲到", "p1"), tag("2", "m2", "p2", "準時", "p1"), tag("3", "m3", "p2", "自訂", "p1")];
  assert.deepEqual(summarisePlayerTags(tied, "p2").map(s => s.label), ["準時", "自訂", "遲到"], "ties lead with the positive tag");
});

test("the migration enforces one copy per author per subject and the length limit", async () => {
  const pg = new PGlite();
  await pg.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE TABLE state_players(id text PRIMARY KEY);
    CREATE TABLE state_matches(id text PRIMARY KEY);
    INSERT INTO state_players VALUES ('p1'),('p2');`);
  await pg.exec(readFileSync(new URL("../supabase/migrations/20261223000000_match_tags.sql", import.meta.url), "utf8"));
  const insert = (playerId, label, author = "p1") => pg.query(
    `INSERT INTO match_tags (match_id, player_id, label, author_id) VALUES ('m1', $1, $2, $3)
     ON CONFLICT (match_id, COALESCE(player_id, ''), label, author_id) DO UPDATE SET label = EXCLUDED.label RETURNING id`, [playerId, label, author]);
  const first = await insert(null, "袋口緊");
  const again = await insert(null, "袋口緊");
  assert.equal(again.rows[0].id, first.rows[0].id, "a repeat match-level tag is the same row");
  await insert("p2", "袋口緊");
  await insert(null, "袋口緊", "p2");
  assert.equal((await pg.query("SELECT count(*)::int AS n FROM match_tags")).rows[0].n, 3);
  await assert.rejects(insert(null, "球".repeat(13)));
  await pg.exec("DELETE FROM state_players WHERE id='p2'");
  assert.equal((await pg.query("SELECT count(*)::int AS n FROM match_tags")).rows[0].n, 1, "a deleted player's tags, written or received, go with them");
});

test("editing a chip changes every copy, keeps authors, and merges with an existing target", () => {
  const tags = [
    tag("1", "m1", "p2", "遲到", "p1"), tag("2", "m1", "p2", "遲到", "p2"),
    tag("3", "m1", "p2", "準時", "p2"), tag("4", "m2", "p2", "遲到", "p1"),
  ];
  const from = { matchId: "m1", playerId: "p2", label: "遲到" };
  assert.deepEqual(editTagGroup(tags, from, { playerId: "p2", label: "準時" }).map(x => [x.id, x.label, x.authorId]),
    [["1", "準時", "p1"], ["3", "準時", "p2"], ["4", "遲到", "p1"]]);
  assert.deepEqual(editTagGroup(tags, from, { playerId: null, label: "遲到" }).filter(x => x.playerId === null).map(x => x.id), ["1", "2"]);
  assert.equal(editTagGroup(tags, from, { playerId: "p2", label: "遲到" }), tags);
  assert.deepEqual(removeTagGroup(tags, from).map(x => x.id), ["3", "4"]);
});

test("every preset is a valid tag, unique, and distinct in each language", async () => {
  const { enStrings } = await import("../lib/i18n/messages/en-strings.ts");
  const { zhHansStrings } = await import("../lib/i18n/messages/zh-Hans-strings.ts");
  const labels = [...PLAYER_TAG_PRESETS, ...MATCH_TAG_PRESETS].map(preset => preset.label);
  for (const label of labels) assert.deepEqual(validateTagLabel(label), { ok: true, label });
  // Editing maps the shown text back to its stored label, so two presets must never read the same.
  for (const names of [labels, labels.map(l => enStrings[l]), labels.map(l => zhHansStrings[l])]) {
    assert.ok(names.every(Boolean));
    assert.equal(new Set(names).size, labels.length);
  }
});

test("tag stats rank players by tags per match, agree with profiles, and filter by kind or tag", () => {
  const tags = [
    tag("1", "m1", "p2", "遲到", "p1"), tag("2", "m1", "p2", "遲到", "p3"), tag("3", "m2", "p2", "遲到", "p1"),
    tag("4", "m1", "p1", "準時", "p2"), tag("5", "m2", "p1", "準時", "p2"), tag("6", "m3", "p1", "遲到", "p2"),
    tag("7", "m1", null, "袋口緊", "p1"), tag("8", "m1", "gone", "遲到", "p1"),
  ];
  const ids = ["p1", "p2", "p3"];
  const all = rankTaggedPlayers(tags, ids);
  assert.deepEqual(all.map(r => [r.playerId, r.total]), [["p1", 3], ["p2", 2]]);
  assert.deepEqual(all[1].tags, summarisePlayerTags(tags, "p2"));
  assert.deepEqual(rankTaggedPlayers(tags, ids, { label: "遲到" }).map(r => [r.playerId, r.total]), [["p2", 2], ["p1", 1]]);
  assert.deepEqual(rankTaggedPlayers(tags, ids, { tone: "positive" }).map(r => [r.playerId, r.total]), [["p1", 2]]);
  assert.deepEqual(countTagLabels(all), [{ label: "遲到", total: 3 }, { label: "準時", total: 2 }]);
});
