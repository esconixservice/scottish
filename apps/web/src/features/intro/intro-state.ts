"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether the intro is out of the way, so the home page can play its
 * entrance animation where people see it rather than under the intro.
 * True once the intro starts leaving; reset each time the intro mounts.
 */
let done = false;
/** Bumped each time a finished intro is started over, to remount it fresh. */
let visit = 0;
const listeners = new Set<() => void>();

export function markIntroDone(): void {
  if (done) return;
  done = true;
  listeners.forEach((listener) => listener());
}

export function resetIntro(): void {
  if (!done) return;
  done = false;
  visit += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): boolean {
  return done;
}

export function useIntroDone(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

export function useIntroVisit(): number {
  return useSyncExternalStore(subscribe, () => visit, () => 0);
}
