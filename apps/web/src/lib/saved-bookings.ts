"use client";

import { useSyncExternalStore } from "react";

/** A booking made on this device: its id and code are enough to fetch its latest status. */
export interface SavedBooking {
  id: string;
  code: string;
}

const STORAGE_KEY = "scottish.bookings";
/** Oldest entries drop off past this many. */
const MAX_SAVED = 30;
const EMPTY: SavedBooking[] = [];
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedList: SavedBooking[] = EMPTY;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): SavedBooking[] {
  if (!raw) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return EMPTY;
    return value.filter(
      (entry): entry is SavedBooking =>
        typeof entry === "object" && entry !== null && typeof entry.id === "string" && /^[a-f\d]{24}$/i.test(entry.id) && typeof entry.code === "string",
    );
  } catch {
    return EMPTY;
  }
}

function getSnapshot(): SavedBooking[] {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedList = parse(raw);
  }
  return cachedList;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Remembers a booking right after it is made, newest first. */
export function saveBooking(entry: SavedBooking): void {
  const next = [entry, ...getSnapshot().filter((saved) => saved.id !== entry.id)].slice(0, MAX_SAVED);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or storage disabled: the booking can still be found by phone and code.
  }
  listeners.forEach((listener) => listener());
}

/** Drops bookings the server no longer knows (e.g. after a database reset). */
export function forgetBookings(ids: string[]): void {
  if (ids.length === 0) return;
  const next = getSnapshot().filter((saved) => !ids.includes(saved.id));
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore: nothing else to do.
  }
  listeners.forEach((listener) => listener());
}

/** Empty on the server and until hydration, then the bookings saved on this device. */
export function useSavedBookingList(): SavedBooking[] {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}

/** The saved code for one booking id, or null (not hydrated yet, or not made on this device). */
export function useSavedBookingCode(id: string | null): string | null {
  const list = useSavedBookingList();
  return id ? (list.find((saved) => saved.id === id)?.code ?? null) : null;
}
