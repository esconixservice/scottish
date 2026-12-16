"use client";

import { useLiveUpdates } from "@/hooks/use-live-updates";

/** Mounted once per public page: polls the change counter and refreshes stale data. */
export function LiveUpdates() {
  useLiveUpdates();
  return null;
}
