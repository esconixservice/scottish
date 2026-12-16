import { formatHour, type UnitSlotsDto } from "@scottish/shared";

export type UnitLiveState =
  | { kind: "maintenance" }
  | { kind: "busy"; until: number }
  | { kind: "booked"; until: number }
  | { kind: "free"; nextBookingAt: number | null }
  | { kind: "closed" };

const isTaken = (state: string) => state === "booked" || state === "pending" || state === "busy";

/**
 * What a unit is doing right now, from today's slot grid: in play (walk-in
 * timer), booked (with when it frees up), free (with the next booking), or closed.
 */
export function unitLiveState(entry: UnitSlotsDto, now: Date): UnitLiveState {
  const { unit, slots } = entry;
  const time = now.getTime();
  if (unit.status === "maintenance") return { kind: "maintenance" };

  const busyUntil = unit.status === "busy" && unit.busyUntil ? Date.parse(unit.busyUntil) : 0;
  if (busyUntil > time) return { kind: "busy", until: busyUntil };

  const index = slots.findIndex((slot) => time >= Date.parse(slot.startsAt) && time < Date.parse(slot.endsAt));
  // Outside opening hours: before opening or after closing.
  if (index === -1) return { kind: "closed" };

  if (isTaken(slots[index]!.state)) {
    let end = index;
    while (end + 1 < slots.length && isTaken(slots[end + 1]!.state)) end += 1;
    return { kind: "booked", until: Date.parse(slots[end]!.endsAt) };
  }
  const next = slots.slice(index + 1).find((slot) => isTaken(slot.state));
  return { kind: "free", nextBookingAt: next ? Date.parse(next.startsAt) : null };
}

/** "8 PM" for an instant, in club time. */
export function clockLabel(instant: number): string {
  const ist = new Date(instant + 330 * 60_000);
  return formatHour(ist.getUTCHours() + ist.getUTCMinutes() / 60);
}
