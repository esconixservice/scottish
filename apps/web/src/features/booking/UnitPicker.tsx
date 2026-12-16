"use client";

import { UNIT_NOUNS, type UnitSlotsDto, type UnitType } from "@scottish/shared";
import { motion } from "framer-motion";
import { StatusPill } from "@/components/StatusPill";
import { formatCountdown, useNow } from "@/hooks/use-now";
import { unitLiveState } from "./live-state";

interface UnitPickerProps {
  type: UnitType;
  units: UnitSlotsDto[];
  selectedId: string | undefined;
  isToday: boolean;
  onSelect: (unitId: string) => void;
}

/** Horizontal strip of tables/stations with their live status (today only). */
export function UnitPicker({ type, units, selectedId, isToday, onSelect }: UnitPickerProps) {
  const now = useNow(1000);

  return (
    <div role="radiogroup" aria-label={`Choose a ${UNIT_NOUNS[type]}`} className="no-scrollbar -mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0">
      {units.map((entry, index) => {
        const selected = entry.unit.id === selectedId;
        const state = isToday && now ? unitLiveState(entry, now) : null;
        const maintenance = entry.unit.status === "maintenance";
        let pill = <StatusPill variant={maintenance ? "maintenance" : "available"} size="sm" label={maintenance ? undefined : "Open"} />;
        if (state?.kind === "busy" || state?.kind === "booked") {
          pill = <StatusPill variant="busy" size="sm" label={`${state.kind === "busy" ? "In play" : "Booked"} · ${formatCountdown(new Date(state.until), now!)}`} />;
        } else if (state?.kind === "free") {
          pill = <StatusPill variant="available" size="sm" label="Free now" />;
        } else if (state?.kind === "closed") {
          pill = <StatusPill variant="full" size="sm" label="Closed now" />;
        }
        return (
          <motion.button
            key={entry.unit.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onSelect(entry.unit.id)}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className={`relative w-[44%] min-w-36 shrink-0 snap-start overflow-hidden rounded-card-sm border p-3.5 text-left transition-[border-color,background-color,transform] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-felt-bright active:scale-[0.97] lg:w-auto ${
              selected ? "border-felt-bright bg-felt/15" : "border-text/10 bg-surface hover:border-text/25"
            }`}
          >
            <span className="block truncate font-display text-lg leading-tight font-semibold text-text">{entry.unit.name}</span>
            <span className="mt-2 block">{pill}</span>
            {selected && <span aria-hidden className="absolute top-3 right-3 size-2 rounded-full bg-felt-bright" />}
          </motion.button>
        );
      })}
    </div>
  );
}
