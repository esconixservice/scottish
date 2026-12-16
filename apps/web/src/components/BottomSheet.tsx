"use client";

import { AnimatePresence, motion, type PanInfo, useDragControls } from "framer-motion";
import { X } from "lucide-react";
import { type PointerEvent, type ReactNode, useId, useRef } from "react";
import { useFocusTrap } from "@/hooks/use-focus-trap";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}

/** Dragged down this far (px), or flicked down this fast (px/s), the sheet closes. */
const CLOSE_DISTANCE = 110;
const CLOSE_VELOCITY = 600;

/**
 * Modal sheet that springs up from the bottom on phones and centres on larger screens. Traps
 * focus, closes on Escape or backdrop tap, and restores focus on close. On phones it also
 * closes by tapping the grab bar at the top or dragging the top of the sheet down; the drag
 * starts only from there, so the form inside still scrolls normally.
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
  const drag = useDragControls();
  // A drag that ends on the grab bar also fires its click: ignore that one.
  const dragged = useRef(false);

  // Phones only: on larger screens the sheet is a centred dialog.
  const startDrag = (event: PointerEvent) => {
    if (window.matchMedia("(min-width: 768px)").matches) return;
    drag.start(event);
  };
  const endDrag = (_: unknown, info: PanInfo) => {
    if (info.offset.y > CLOSE_DISTANCE || info.velocity.y > CLOSE_VELOCITY) onClose();
    window.setTimeout(() => (dragged.current = false), 0);
  };
  const tapBar = () => {
    if (!dragged.current) onClose();
  };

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
        drag="y"
        dragControls={drag}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.9 }}
        onDragStart={() => (dragged.current = true)}
        onDragEnd={endDrag}
      >
        {/* Grab bar: tap to close, or drag down. */}
        <button
          type="button"
          aria-label="Close"
          onClick={tapBar}
          onPointerDown={startDrag}
          className="-mx-5 -mt-3 mb-1 flex h-8 w-[calc(100%+2.5rem)] cursor-grab touch-none items-center justify-center outline-none active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-felt-bright md:hidden"
        >
          <span aria-hidden className="block h-1.5 w-12 rounded-full bg-text/30" />
        </button>
        <div className="mb-4 flex touch-none items-start justify-between gap-4 md:touch-auto" onPointerDown={startDrag}>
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
