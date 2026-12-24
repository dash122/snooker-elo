"use client";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { unseenResults } from "../../lib/after-match";
import type { RecordMatch } from "../../lib/club-record";

/* Small per-device memories: what this member has already been shown, and who is here tonight. All of
   it is safe to lose, so storage that is full or blocked is treated as empty. */
const listeners = new Set<() => void>();
const memory = new Map<string, string>();
function subscribe(notify: () => void) {
  listeners.add(notify); window.addEventListener("storage", notify);
  return () => { listeners.delete(notify); window.removeEventListener("storage", notify); };
}
function read(key: string) { try { return localStorage.getItem(key) ?? memory.get(key) ?? ""; } catch { return memory.get(key) ?? ""; } }
function write(key: string, value: string) {
  memory.set(key, value);
  try { localStorage.setItem(key, value); } catch { /* kept in memory for this visit */ }
  listeners.forEach(notify => notify());
}
const useStored = (key: string) => useSyncExternalStore(subscribe, () => read(key), () => "");
function parseIds(raw: string): string[] | null {
  try { const value = JSON.parse(raw); return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : null; } catch { return null; }
}

/** Whether a flag is set right now. For effects that run on load: during hydration the hook below still
 *  reports the server's empty answer, which would show a once-only screen every time. */
export const isFlagStored = (key: string) => read(key) === "1";
export function useStoredFlag(key: string): [boolean, () => void] {
  return [useStored(key) === "1", useCallback(() => write(key, "1"), [key])];
}

export function useNightRoster(date: string): [string[], (ids: string[]) => void] {
  const raw = useStored("elo-night");
  const roster = useMemo(() => {
    try { const value = JSON.parse(raw) as { date?: string; ids?: unknown }; return value.date === date ? parseIds(JSON.stringify(value.ids)) ?? [] : []; } catch { return []; }
  }, [raw, date]);
  return [roster, useCallback((ids: string[]) => write("elo-night", JSON.stringify({ date, ids })), [date])];
}

/** Results involving this member that arrived without them: recorded by an opponent, or on another
 *  device. The first visit takes the whole history as read. */
export function useSeenResults(playerId: string | undefined, matches: RecordMatch[], ready: boolean) {
  const key = `elo-seen-results-${playerId}`, raw = useStored(key);
  const seen = useMemo(() => parseIds(raw), [raw]);
  const unseen = useMemo(() => playerId && ready ? unseenResults(matches, playerId, seen) : [], [playerId, ready, matches, seen]);
  const all = useCallback(() => matches.filter(match => match.a === playerId || match.b === playerId).map(match => match.id), [matches, playerId]);
  useEffect(() => { if (playerId && ready && !parseIds(read(key))) write(key, JSON.stringify(all())); }, [playerId, ready, key, all]);
  const markSeen = useCallback((ids: string[]) => {
    const known = parseIds(read(key));
    /* Nothing stored yet means the history has not been taken as read; writing only these ids would
       turn every older result into news. */
    if (playerId) write(key, JSON.stringify([...new Set([...(known ?? all()), ...ids])]));
  }, [playerId, key, all]);
  return { unseen, markSeen };
}
