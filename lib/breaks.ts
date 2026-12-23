export type HighBreak = { playerId: string; value: number };

/** A match's breaks grouped by player, highest first. Players follow `order` (the scoreline's
    sides), so the list does not reshuffle with whoever happened to be recorded first. */
export function groupBreaks(breaks: HighBreak[] | undefined, order: string[] = []) {
  const groups = new Map<string, number[]>();
  for (const { playerId, value } of breaks ?? []) {
    if (!(value > 0)) continue;
    const values = groups.get(playerId);
    if (values) values.push(value); else groups.set(playerId, [value]);
  }
  const rank = (id: string) => { const index = order.indexOf(id); return index < 0 ? order.length : index; };
  return [...groups]
    .map(([playerId, values]) => ({ playerId, values: values.sort((a, b) => b - a) }))
    .sort((a, b) => rank(a.playerId) - rank(b.playerId));
}
