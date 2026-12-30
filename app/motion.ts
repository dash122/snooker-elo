"use client";
import { flushSync } from "react-dom";

/** Script-driven motion. The global reduced-motion rule in foundation.css only reaches CSS, so
 *  everything here asks for itself. */
export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let current: ViewTransition | null = null;

/** Run `update` so that `from` grows into whatever `to` finds afterwards. `parts` maps a transition name
 *  to a selector inside each end ("" is the end itself). Where the browser has no view transitions, or
 *  the reader prefers less motion, the update simply happens. */
export function morph(kind: string, parts: Record<string, string>, from: () => HTMLElement | null, to: () => HTMLElement | null, update: () => void) {
  if (typeof document.startViewTransition !== "function" || prefersReducedMotion()) { update(); return; }
  const name = (root: HTMLElement | null, on: boolean) => {
    for (const [part, selector] of Object.entries(parts)) {
      const element = selector ? root?.querySelector<HTMLElement>(selector) : root;
      if (element) element.style.viewTransitionName = on ? part : "";
    }
  };
  const start = from();
  name(start, true);
  document.documentElement.dataset.morph = kind;
  const transition = document.startViewTransition(() => {
    flushSync(update);
    name(start, false);
    name(to(), true);
  });
  current = transition;
  // A skipped transition (a hidden tab, a second tap) still applied its update; there is nothing to report.
  transition.ready.catch(() => {});
  transition.finished.catch(() => {}).finally(() => {
    if (current !== transition) return;
    current = null;
    name(to(), false);
    delete document.documentElement.dataset.morph;
  });
}
