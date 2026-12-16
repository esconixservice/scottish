"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { type ReactNode, useId, useRef } from "react";
import { useFocusTrap } from "@/hooks/use-focus-trap";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}

/**
 * Modal sheet that springs up from the bottom on phones and centres on larger screens. Traps
 * focus, closes on Escape or backdrop tap, and restores focus on close.
 */
export function BottomSheet({ open, onClose, title, description, children }: BottomSheetProps) {
  return (
    <AnimatePresence>
      {open && (
        <SheetBody onClose={onClose} title={title} description={description}>
          {children}
        </SheetBody>
      )}
    </AnimatePresence>
  );
}

function SheetBody({ onClose, title, description, children }: Omit<BottomSheetProps, "open">) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useFocusTrap(panelRef, true, onClose);

  return (
    <div className="fixed inset-0 z-[70] flex flex-col justify-end md:items-center md:justify-center md:p-8">
      <motion.button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        className="absolute inset-0 bg-ink/75 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className="relative max-h-[92dvh] overflow-y-auto rounded-t-card border-t border-text/10 bg-surface px-5 pt-3 pb-[calc(var(--safe-bottom)+20px)] shadow-card outline-none md:w-full md:max-w-lg md:rounded-card md:border md:px-7 md:py-6"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 380, damping: 36 }}
      >
        <span aria-hidden className="mx-auto mb-4 block h-1 w-10 rounded-full bg-text/20 md:hidden" />
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="font-display text-2xl leading-tight font-semibold text-text">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-sm text-muted">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-10 shrink-0 place-items-center rounded-full border border-text/15 text-text transition-transform outline-none hover:scale-105 focus-visible:ring-2 focus-visible:ring-felt-bright active:scale-95"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}
