"use client";
import { flushSync } from "react-dom";

/** Script-driven motion. The global reduced-motion rule in foundation.css only reaches CSS, so
 *  everything here asks for itself. */
export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let current: ViewTransition | null = null;

/** Run `update` so that `from` grows into whatever `to` finds afterwards, as one box called `name`.
 *  Where the browser has no view transitions, or the reader prefers less motion, the update simply happens. */
export function morph(name: string, from: () => HTMLElement | null, to: () => HTMLElement | null, update: () => void) {
  if (typeof document.startViewTransition !== "function" || prefersReducedMotion()) { update(); return; }
  const start = from();
  if (start) start.style.viewTransitionName = name;
  const transition = document.startViewTransition(() => {
    flushSync(update);
    if (start) start.style.viewTransitionName = "";
    const end = to();
    if (!end) return;
    end.style.viewTransitionName = name;
    // This was the entrance. The mark stays for as long as the overlay does: lifting it afterwards would
    // let the overlay's own entrance animation start, and the page would arrive a second time.
    end.closest<HTMLElement>("[data-overlay-backdrop]")?.setAttribute("data-morphed", "");
  });
  current = transition;
  // A skipped transition (a hidden tab, a second tap) still applied its update; there is nothing to report.
  transition.ready.catch(() => {});
  transition.finished.catch(() => {}).finally(() => {
    if (current !== transition) return;
    current = null;
    const end = to();
    if (end) end.style.viewTransitionName = "";
  });
}
