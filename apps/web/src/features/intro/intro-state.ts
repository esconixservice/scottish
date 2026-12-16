"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether the intro is out of the way, so the home page can play its
 * entrance where people see it rather than under the intro.
 *
 * Module state: it lives as long as the page does. The intro plays only when
 * this page load started on the home page (opening the site, a manual
 * refresh); once it has left, this stays true, so coming back to the home
 * page through the site's links (the logo, Back) skips it.
 */
let done = false;
const listeners = new Set<() => void>();

export function markIntroDone(): void {
  if (done) return;
  done = true;
  listeners.forEach((listener) => listener());
}

/** True once the intro has played (or been skipped) in this page load. */
export function isIntroDone(): boolean {
  return done;
}

/**
 * Whether the browser loaded (or reloaded) the home page itself, rather than
 * another page and then followed a link home. The navigation entry keeps the
 * URL the document was loaded with; in-app navigation doesn't change it.
 */
export function pageLoadedOnHome(): boolean {
  const entry = performance.getEntriesByType("navigation")[0];
  if (!entry) return true;
  try {
    return new URL(entry.name).pathname === "/";
  } catch {
    return true;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useIntroDone(): boolean {
  return useSyncExternalStore(subscribe, () => done, () => false);
}
