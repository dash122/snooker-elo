/* Which colour each side of a match scoreboard glows in. A member's own colour always wins. Most
   members never pick one and are stored as the club default, so two of them would paint the board a
   single flat green; those sides get a steady colour drawn from their id instead. */

export type BoardSide = { id: string; colour?: string | null };

const hash = (id: string) => {
  let value = 7;
  for (const letter of id) value = (value * 31 + letter.codePointAt(0)!) >>> 0;
  return value;
};

/** Colour ids for sides A and B, always different unless both members chose the same one. */
export function boardColours(a: BoardSide, b: BoardSide, palette: readonly string[], fallback: string): [string, string] {
  const spare = palette.filter(id => id !== fallback);
  const chosen = (side: BoardSide) => side.colour && spare.includes(side.colour) ? side.colour : null;
  const steady = (side: BoardSide) => spare[hash(side.id) % spare.length];
  const first = chosen(a) ?? steady(a), second = chosen(b) ?? steady(b);
  if (first !== second || (chosen(a) && chosen(b))) return [first, second];
  // A few steps along the palette, because neighbours in it are close in hue.
  const shifted = spare[(spare.indexOf(first) + 5) % spare.length];
  return chosen(b) ? [shifted, second] : [first, shifted];
}
