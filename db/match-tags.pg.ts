import { getSql } from "./sql";
import { msg } from "../lib/i18n/translate.ts";
import { TAG_LIMIT_PER_AUTHOR, canRemoveTag, canTagMatch, matchParticipants, validateTagLabel, type MatchTag, type TagRef } from "../lib/match-tags.ts";

/* 比賽標籤. Authorisation lives here, not in the client: only the players in a match (or an admin)
   can tag it, and a player tag must name someone who was in it. Those same people share the match's
   tags: any of them can reword or remove a chip, whoever added it. See supabase/migrations/20261223000000_match_tags.sql. */

export class MatchTagError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

type Row = { id: string; matchId: string; playerId: string | null; label: string; authorId: string; createdAt: Date | string };
const toTag = (row: Row): MatchTag => ({ ...row, id: String(row.id), createdAt: new Date(row.createdAt).toISOString() });

/** Postgres "undefined_table": the migration has not been applied yet. Reads degrade to no tags. */
export const isMissingTable = (error: unknown) => (error as { code?: string })?.code === "42P01";

/** Every tag on a match that still exists. One club's tags are small enough to send whole, the same
 *  way the club document sends every match; a club with years of history would page by date. */
export async function listMatchTags(): Promise<MatchTag[]> {
  const sql = getSql();
  const rows = await sql<Row[]>`
    SELECT t.id, t.match_id AS "matchId", t.player_id AS "playerId", t.label, t.author_id AS "authorId", t.created_at AS "createdAt"
    FROM match_tags t JOIN state_matches m ON m.id = t.match_id
    ORDER BY t.created_at`;
  return rows.map(toTag);
}

export async function addMatchTag(input: { actorId: string | undefined; isAdmin: boolean; matchId: string; playerId: string | null; label: unknown }): Promise<MatchTag> {
  const checked = validateTagLabel(input.label);
  if (!checked.ok) throw new MatchTagError(checked.error, 400);
  if (!input.actorId) throw new MatchTagError(msg("請先連結球員檔案。"), 403);
  const sql = getSql();
  const [match] = await sql<{ a: string; b: string; a2: string | null; b2: string | null; status: string }[]>`
    SELECT player_a AS a, player_b AS b, player_a2 AS a2, player_b2 AS b2, status FROM state_matches WHERE id=${input.matchId}`;
  if (!match) throw new MatchTagError(msg("找不到這場比賽。"), 404);
  if (!canTagMatch(match, input.actorId, input.isAdmin)) throw new MatchTagError(msg("只有參與這場比賽的球員可加標籤。"), 403);
  if (input.playerId && !matchParticipants(match).includes(input.playerId)) throw new MatchTagError(msg("只可標記這場比賽的球員。"), 400);
  const [{ count }] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM match_tags WHERE match_id=${input.matchId} AND author_id=${input.actorId}`;
  if (count >= TAG_LIMIT_PER_AUTHOR) throw new MatchTagError(msg("每場比賽最多可加 8 個標籤。"), 400);
  const [row] = await sql<Row[]>`
    INSERT INTO match_tags (match_id, player_id, label, author_id)
    VALUES (${input.matchId}, ${input.playerId}, ${checked.label}, ${input.actorId})
    ON CONFLICT (match_id, COALESCE(player_id, ''), label, author_id) DO UPDATE SET label = EXCLUDED.label
    RETURNING id, match_id AS "matchId", player_id AS "playerId", label, author_id AS "authorId", created_at AS "createdAt"`;
  return toTag(row);
}

type Actor = { actorId: string | undefined; isAdmin: boolean };

async function requireTaggable(actor: Actor, matchId: string) {
  const [match] = await getSql()<{ a: string; b: string; a2: string | null; b2: string | null; status: string }[]>`
    SELECT player_a AS a, player_b AS b, player_a2 AS a2, player_b2 AS b2, status FROM state_matches WHERE id=${matchId}`;
  if (!match) throw new MatchTagError(msg("找不到這場比賽。"), 404);
  if (!canTagMatch(match, actor.actorId, actor.isAdmin)) throw new MatchTagError(msg("只有參與這場比賽的球員或管理員可編輯標籤。"), 403);
  return match;
}

/** Rewords or re-aims every member's copy of a tag, keeping who added it. A member who already has
 *  the target tag keeps that one copy, which is also what the unique index requires. */
export async function editMatchTag(actor: Actor, from: TagRef, to: { playerId: string | null; label: unknown }): Promise<void> {
  // An unchanged label is not re-validated, so an older or longer tag can still be moved to another player.
  const checked = to.label === from.label ? { ok: true as const, label: from.label } : validateTagLabel(to.label);
  if (!checked.ok) throw new MatchTagError(checked.error, 400);
  const match = await requireTaggable(actor, from.matchId);
  if (to.playerId && !matchParticipants(match).includes(to.playerId)) throw new MatchTagError(msg("只可標記這場比賽的球員。"), 400);
  if (to.playerId === from.playerId && checked.label === from.label) return;
  await getSql().begin(async tx => {
    const merged = await tx`
      DELETE FROM match_tags t WHERE t.match_id=${from.matchId} AND t.player_id IS NOT DISTINCT FROM ${from.playerId}::text AND t.label=${from.label}
        AND EXISTS (SELECT 1 FROM match_tags o WHERE o.match_id=t.match_id AND o.author_id=t.author_id
          AND o.player_id IS NOT DISTINCT FROM ${to.playerId}::text AND o.label=${checked.label})`;
    const moved = await tx`
      UPDATE match_tags SET player_id=${to.playerId}::text, label=${checked.label}
      WHERE match_id=${from.matchId} AND player_id IS NOT DISTINCT FROM ${from.playerId}::text AND label=${from.label}`;
    if (!merged.count && !moved.count) throw new MatchTagError(msg("找不到這個標籤。"), 404);
  });
}

/** Removes a chip altogether, including copies other members added. */
export async function removeMatchTagGroup(actor: Actor, ref: TagRef): Promise<void> {
  await requireTaggable(actor, ref.matchId);
  await getSql()`DELETE FROM match_tags
    WHERE match_id=${ref.matchId} AND player_id IS NOT DISTINCT FROM ${ref.playerId}::text AND label=${ref.label}`;
}

/** Takes back one member's own copy (the tap-to-toggle on a chip). */
export async function removeMatchTag(input: { actorId: string | undefined; isAdmin: boolean; id: string }): Promise<void> {
  if (!/^\d+$/.test(input.id)) throw new MatchTagError(msg("找不到這個標籤。"), 404);
  const sql = getSql();
  const [tag] = await sql<{ authorId: string }[]>`SELECT author_id AS "authorId" FROM match_tags WHERE id=${input.id}`;
  if (!tag) return; // Already gone: taking back a tag twice is not an error.
  if (!canRemoveTag(tag, input.actorId, input.isAdmin)) throw new MatchTagError(msg("你只可以移除自己加的標籤。"), 403);
  await sql`DELETE FROM match_tags WHERE id=${input.id}`;
}
