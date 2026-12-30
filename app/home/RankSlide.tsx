import { useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "../motion";

/** The order each board was last seen in, kept for the visit so that coming back after recording a
 *  match shows who moved, not just the new table. */
const seen = new Map<string, string[]>();

/** Slides ranking rows from their previous place when the standings change. Sits beside the `.row`
 *  elements it moves, which must be in `order`. Give it only the unfiltered, default-sorted board:
 *  re-sorting and searching are the reader's own doing and should be instant. */
export function RankSlide({ board, order }: { board: string; order: string[] }) {
  const marker = useRef<HTMLSpanElement>(null), key = order.join("|");
  useLayoutEffect(() => {
    const now = key.split("|"), before = seen.get(board);
    seen.set(board, now);
    const rows = Array.from(marker.current?.parentElement?.querySelectorAll<HTMLElement>(":scope > .row") ?? []);
    // Someone joined, left or was filtered out: places no longer line up, so there is no honest slide.
    if (!before || before.length !== now.length || rows.length !== now.length || prefersReducedMotion()) return;
    const was = new Map(before.map((id, index) => [id, index]));
    if (now.some(id => !was.has(id))) return;
    const tops = rows.map(row => row.offsetTop);
    rows.forEach((row, index) => {
      const previous = was.get(now[index])!;
      if (previous === index) return;
      if (previous > index) row.dataset.rising = "";
      const animation = row.animate([{ transform: `translateY(${tops[previous] - tops[index]}px)` }, { transform: "none" }],
        { duration: 600, easing: "cubic-bezier(.22,.75,.25,1)", fill: "backwards", delay: 120 });
      animation.finished.catch(() => {}).finally(() => { delete row.dataset.rising; });
    });
  }, [board, key]);
  return <span ref={marker} hidden />;
}
