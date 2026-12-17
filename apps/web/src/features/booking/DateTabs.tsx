"use client";

import { formatBusinessDate, formatShortDate, type IsoDate } from "@scottish/shared";
import { motion } from "framer-motion";
import { useEffect, useRef } from "react";

interface DateTabsProps {
  dates: IsoDate[];
  today: IsoDate;
  selected: IsoDate;
  onSelect: (date: IsoDate) => void;
}

/** Day chips: Today, Tomorrow, then weekday names. */
export function DateTabs({ dates, today, selected, onSelect }: DateTabsProps) {
  // With a long booking window the row scrolls: keep the chosen day in view (after a refresh, say).
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected]);

  return (
    <div role="radiogroup" aria-label="Choose a day" className="no-scrollbar -mx-4 flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain px-4 lg:mx-0 lg:px-0">
      {dates.map((date) => {
        const active = date === selected;
        const label = formatBusinessDate(date, today);
        const short = formatShortDate(date);
        const [weekday, ...rest] = short.split(" ");
        const title = label === short ? weekday : label;
        return (
          <button
            key={date}
            ref={active ? activeRef : undefined}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${label}, ${short}`}
            onClick={() => onSelect(date)}
            className={`relative flex min-w-20 flex-1 shrink-0 flex-col items-center rounded-2xl px-3 py-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-felt-bright ${
              active ? "text-text" : "text-text/75 hover:text-text"
            }`}
          >
            {active ? (
              <motion.span layoutId="date-tab" aria-hidden className="absolute inset-0 rounded-2xl bg-felt" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
            ) : (
              <span aria-hidden className="absolute inset-0 rounded-2xl border border-text/12" />
            )}
            <span className="relative text-sm font-bold">{title}</span>
            <span className={`relative text-[11px] font-medium ${active ? "text-text/85" : "text-muted"}`}>{rest.join(" ")}</span>
          </button>
        );
      })}
    </div>
  );
}
