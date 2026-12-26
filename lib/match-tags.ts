import { msg } from "./i18n/translate.ts";

/* 比賽標籤 -- short notes members leave on a match after it is played.

   A tag is about the match as a whole ("袋口緊": the table was tight) or about one player in it
   ("遲到": they turned up late). Each member adds a given tag once; the same tag from two members is
   shown once with a count, so "遲到 ×2" means two people noticed rather than one person shouting.

   Tags are social, not rating data. They never touch ELO, and they live in their own table rather
   than in the club document, so adding one is a tiny write instead of a whole-document save. */

export type MatchTag = {
  id: string;
  matchId: string;
  /** The player the tag is about, or null for a tag about the match (table, venue, conditions). */
  playerId: string | null;
  label: string;
  authorId: string;
  createdAt: string;
};

export type TagTone = "positive" | "neutral" | "caution";
export type TagPreset = { label: string; tone: TagTone };

/* Suggestions, not a closed list: a member can always type their own. Positive tags sit first so the
   picker does not open on a row of complaints. The picker shows one titled row per tone. Labels are
   stored on tags, so rename one only with a migration. */
export const PLAYER_TAG_PRESETS: TagPreset[] = [
  { label: msg("準時"), tone: "positive" },
  { label: msg("球品好"), tone: "positive" },
  { label: msg("手感火熱"), tone: "positive" },
  { label: msg("有風度"), tone: "positive" },
  { label: msg("友善健談"), tone: "positive" },
  { label: msg("專注"), tone: "positive" },
  { label: msg("鬥志強"), tone: "positive" },
  { label: msg("大翻盤"), tone: "positive" },
  { label: msg("長台準"), tone: "positive" },
  { label: msg("走位好"), tone: "positive" },
  { label: msg("進步明顯"), tone: "positive" },
  { label: msg("樂於指導"), tone: "positive" },
  { label: msg("防守強"), tone: "neutral" },
  { label: msg("進攻型"), tone: "neutral" },
  { label: msg("出桿快"), tone: "neutral" },
  { label: msg("出桿慢"), tone: "neutral" },
  { label: msg("運氣球多"), tone: "neutral" },
  { label: msg("狀態起伏"), tone: "neutral" },
  { label: msg("慢熱"), tone: "neutral" },
  { label: msg("遲到"), tone: "caution" },
  { label: msg("臨時取消"), tone: "caution" },
  { label: msg("發脾氣"), tone: "caution" },
  { label: msg("拍枱摔桿"), tone: "caution" },
  { label: msg("說粗口"), tone: "caution" },
  { label: msg("黑面"), tone: "caution" },
  { label: msg("不認輸"), tone: "caution" },
  { label: msg("干擾對手"), tone: "caution" },
  { label: msg("頻看手機"), tone: "caution" },
  { label: msg("無故離場"), tone: "caution" },
  { label: msg("爭議判決"), tone: "caution" },
];

export const MATCH_TAG_PRESETS: TagPreset[] = [
  { label: msg("球枱狀態好"), tone: "positive" },
  { label: msg("激戰"), tone: "positive" },
  { label: msg("精彩對局"), tone: "positive" },
  { label: msg("氣氛好"), tone: "positive" },
  { label: msg("友誼賽"), tone: "positive" },
  { label: msg("袋口緊"), tone: "neutral" },
  { label: msg("袋口鬆"), tone: "neutral" },
  { label: msg("枱布快"), tone: "neutral" },
  { label: msg("枱布慢"), tone: "neutral" },
  { label: msg("庫邊彈"), tone: "neutral" },
  { label: msg("一面倒"), tone: "neutral" },
  { label: msg("防守戰"), tone: "neutral" },
  { label: msg("打到決勝局"), tone: "neutral" },
  { label: msg("燈光暗"), tone: "caution" },
  { label: msg("環境嘈吵"), tone: "caution" },
  { label: msg("枱面不平"), tone: "caution" },
  { label: msg("公桿差"), tone: "caution" },
  { label: msg("球不乾淨"), tone: "caution" },
  { label: msg("太熱"), tone: "caution" },
  { label: msg("空間狹窄"), tone: "caution" },
  { label: msg("等枱太久"), tone: "caution" },
  { label: msg("超時趕收枱"), tone: "caution" },
];

export const TAG_TONE_TITLES: [TagTone, string][] = [["positive", msg("讚賞")], ["neutral", msg("特點")], ["caution", msg("留意")]];

/** Counted in characters a reader sees, so a Chinese tag and an English one get the same room. */
export const TAG_MAX_LENGTH = 12;
/** Per member, per match: enough for a real note, too few to turn one match into a wall of chips. */
export const TAG_LIMIT_PER_AUTHOR = 8;

const PRESET_TONES = new Map([...PLAYER_TAG_PRESETS, ...MATCH_TAG_PRESETS].map(preset => [preset.label, preset.tone]));
export function tagTone(label: string): TagTone { return PRESET_TONES.get(label) ?? "neutral"; }

/** Trims, collapses inner whitespace and drops a leading "#", which people type out of habit. */
export function normaliseTagLabel(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.normalize("NFC").trim().replace(/^[#＃]+/, "").replace(/\s+/g, " ").trim();
}

export function validateTagLabel(raw: unknown): { ok: true; label: string } | { ok: false; error: string } {
  const label = normaliseTagLabel(raw);
  if (!label) return { ok: false, error: msg("請輸入標籤內容。") };
  if ([...label].length > TAG_MAX_LENGTH) return { ok: false, error: msg("標籤最多 12 個字。") };
  if (/[<>{}\\]|https?:|www\./i.test(label)) return { ok: false, error: msg("標籤不可包含連結或特殊符號。") };
  return { ok: true, label };
}

export type TaggableMatch = { a: string; b: string; a2?: string | null; b2?: string | null; status: string };

export function matchParticipants(match: TaggableMatch): string[] {
  return [match.a, match.b, match.a2, match.b2].filter((id): id is string => Boolean(id));
}

/** Only the people who were at the table can tag it: they are the ones who know, and it keeps a
 *  tag like 遲到 from becoming something a stranger can pin on anyone. Admins can moderate. */
export function canTagMatch(match: TaggableMatch, viewerId: string | undefined, isAdmin: boolean): boolean {
  if (match.status === "void") return false;
  if (isAdmin) return true;
  return Boolean(viewerId && matchParticipants(match).includes(viewerId));
}

export function canRemoveTag(tag: Pick<MatchTag, "authorId">, viewerId: string | undefined, isAdmin: boolean): boolean {
  return isAdmin || Boolean(viewerId && tag.authorId === viewerId);
}

/** One chip: every member's copy of a label on one subject of one match. */
export type TagRef = { matchId: string; playerId: string | null; label: string };

const isCopyOf = (tag: MatchTag, ref: TagRef) => tag.matchId === ref.matchId && tag.playerId === ref.playerId && tag.label === ref.label;

export function removeTagGroup(tags: MatchTag[], ref: TagRef): MatchTag[] { return tags.filter(tag => !isCopyOf(tag, ref)); }

/** Rewords or re-aims a chip for everyone who added it. Where a member already has the target tag,
 *  their two copies merge into one, so nobody is counted twice. Mirrors `editMatchTag` on the server. */
export function editTagGroup(tags: MatchTag[], from: TagRef, to: Pick<TagRef, "playerId" | "label">): MatchTag[] {
  if (from.playerId === to.playerId && from.label === to.label) return tags;
  const target = { ...to, matchId: from.matchId };
  const already = new Set(tags.filter(tag => isCopyOf(tag, target)).map(tag => tag.authorId));
  return tags
    .filter(tag => !(isCopyOf(tag, from) && already.has(tag.authorId)))
    .map(tag => isCopyOf(tag, from) ? { ...tag, ...to } : tag);
}

export type TagGroup = { label: string; playerId: string | null; count: number; mine: MatchTag | null; tone: TagTone; ids: string[] };

/** Folds one match's tags into one chip per (subject, label): the count, and the viewer's own copy
 *  (so the chip knows whether tapping it should add or take back). Order: match tags, then players
 *  in the order given, then labels by how many people agreed. */
export function groupMatchTags(tags: MatchTag[], viewerId: string | undefined, playerOrder: string[] = []): TagGroup[] {
  const groups = new Map<string, TagGroup>();
  for (const tag of tags) {
    const key = `${tag.playerId ?? ""}\u0000${tag.label}`;
    const group = groups.get(key) ?? { label: tag.label, playerId: tag.playerId, count: 0, mine: null, tone: tagTone(tag.label), ids: [] };
    group.count++;
    group.ids.push(tag.id);
    if (viewerId && tag.authorId === viewerId) group.mine = tag;
    groups.set(key, group);
  }
  const rank = (playerId: string | null) => playerId == null ? -1 : (playerOrder.indexOf(playerId) + 1 || playerOrder.length + 1);
  return [...groups.values()].sort((x, y) => rank(x.playerId) - rank(y.playerId) || y.count - x.count || x.label.localeCompare(y.label));
}

/** On a profile, a tie goes to the kinder tag: a player's page should not open on a complaint. */
const TONE_ORDER: Record<TagTone, number> = { positive: 0, neutral: 1, caution: 2 };

export type PlayerTagSummary = { label: string; count: number; matches: number; tone: TagTone };

/** A player's reputation in tags: how many matches each label was attached to them in. Counting
 *  matches rather than tags means two people noticing one late arrival reads as once, not twice. */
export function summarisePlayerTags(tags: MatchTag[], playerId: string): PlayerTagSummary[] {
  const byLabel = new Map<string, { count: number; matches: Set<string> }>();
  for (const tag of tags) {
    if (tag.playerId !== playerId) continue;
    const entry = byLabel.get(tag.label) ?? { count: 0, matches: new Set<string>() };
    entry.count++;
    entry.matches.add(tag.matchId);
    byLabel.set(tag.label, entry);
  }
  return [...byLabel.entries()]
    .map(([label, entry]) => ({ label, count: entry.count, matches: entry.matches.size, tone: tagTone(label) }))
    .sort((x, y) => y.matches - x.matches || TONE_ORDER[x.tone] - TONE_ORDER[y.tone] || y.count - x.count || x.label.localeCompare(y.label));
}

export type TagRankRow = { playerId: string; total: number; tags: PlayerTagSummary[] };

/** Everyone who has been tagged, most-tagged first. Counts match the profile's: one label counts once
 *  per match however many people added it, so the two screens never disagree. Tied players share a
 *  total and keep the order of `playerIds`; players outside that list (deleted ones) are left out. */
export function rankTaggedPlayers(tags: MatchTag[], playerIds: string[], filter: { tone?: TagTone; label?: string } = {}): TagRankRow[] {
  return playerIds.map(playerId => {
    const own = summarisePlayerTags(tags, playerId)
      .filter(item => (!filter.tone || item.tone === filter.tone) && (!filter.label || item.label === filter.label));
    return { playerId, total: own.reduce((sum, item) => sum + item.matches, 0), tags: own };
  }).filter(row => row.total > 0).sort((x, y) => y.total - x.total);
}

/** How often each label was given across the ranked players, most common first. */
export function countTagLabels(rows: TagRankRow[]): { label: string; total: number }[] {
  const totals = new Map<string, number>();
  for (const row of rows) for (const item of row.tags) totals.set(item.label, (totals.get(item.label) ?? 0) + item.matches);
  return [...totals].map(([label, total]) => ({ label, total })).sort((x, y) => y.total - x.total || x.label.localeCompare(y.label));
}
