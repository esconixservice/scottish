"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronUp } from "lucide-react";
import dynamic from "next/dynamic";
import { getImageProps } from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { readThemeColors, type ThemeColors } from "@/hooks/use-theme-colors";
import { BRAND } from "@/lib/brand";
import { markIntroDone, resetIntro, useIntroVisit } from "./intro-state";

/** three.js is fetched only here, only in the browser, only when the intro actually plays. */
const IntroScene = dynamic(() => import("./IntroScene"), { ssr: false, loading: () => null });

type Mode = "3d" | "2d";
type Phase = "idle" | "striking" | "leaving" | "gone";

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Full-screen intro over the home page, every time the home page opens. The page renders and loads underneath
 * the whole time; this layer only covers it. Swipe up, scroll, tap/click or
 * press Enter/Space/↓ to take the shot; "Skip" jumps straight in.
 */
export function IntroGate() {
  const visit = useIntroVisit();
  // Runs on every visit to the home page, including a return through the site's links (Next.js keeps a visited page
  // alive in the background and re-runs its effects when it shows again). A finished intro starts over: the new visit
  // number remounts the layer fresh. A layout effect, so the page never flashes before the intro covers it.
  useLayoutEffect(() => {
    resetIntro();
  }, []);
  return <IntroLayer key={visit} />;
}

function IntroLayer() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [mode, setMode] = useState<Mode | null>(null);
  const [colors, setColors] = useState<ThemeColors | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [flash, setFlash] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const touchStartY = useRef<number | null>(null);

  // Decide once mounted: reduced motion or no WebGL → 2D.
  useEffect(() => {
    const decide = () => {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setMode(!reduced && supportsWebGL() ? "3d" : "2d");
      setColors(readThemeColors());
    };
    const frame = requestAnimationFrame(decide);
    return () => cancelAnimationFrame(frame);
  }, []);

  const leave = useCallback(() => {
    setPhase((current) => (current === "gone" ? current : "leaving"));
  }, []);

  const play = useCallback(() => {
    if (phase !== "idle") return;
    // 2D fallback (or a scene that hasn't finished loading): a simple fade.
    if (mode !== "3d" || !sceneReady) {
      setPhase("leaving");
      return;
    }
    setPhase("striking");
  }, [phase, mode, sceneReady]);

  // Gestures: swipe up (touch), wheel/trackpad scroll, keyboard.
  useEffect(() => {
    if (phase !== "idle") return;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) > 8) play();
    };
    const onTouchStart = (event: TouchEvent) => {
      touchStartY.current = event.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (event: TouchEvent) => {
      const start = touchStartY.current;
      const y = event.touches[0]?.clientY;
      if (start !== null && y !== undefined && start - y > 36) play();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest("[data-intro-skip]")) return;
      if (["Enter", " ", "ArrowDown", "ArrowUp", "PageDown"].includes(event.key)) {
        event.preventDefault();
        play();
      }
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKey);
    };
  }, [phase, play]);

  useEffect(() => {
    if (phase === "idle") layer.current?.focus({ preventScroll: true });
  }, [phase]);

  // Let the home page start its entrance as the intro slides away. Only on "leaving": a finished layer that Next.js shows
  // again from the background re-runs this effect with "gone", and must not release the next visit's entrance.
  useEffect(() => {
    if (phase === "leaving") markIntroDone();
  }, [phase]);

  if (phase === "gone") return null;

  return (
    <AnimatePresence onExitComplete={() => setPhase("gone")}>
      {phase !== "leaving" && (
        <motion.div
          key="intro"
          ref={layer}
          data-intro-overlay
          data-intro-open
          role="dialog"
          aria-modal="true"
          aria-label={`${BRAND.name} intro`}
          tabIndex={-1}
          onClick={play}
          className="fixed inset-0 z-[100] cursor-pointer touch-none overflow-hidden bg-ink outline-none select-none"
          initial={false}
          exit={{ y: "-100%", opacity: 0 }}
          transition={{ duration: 0.6, ease: [0.65, 0, 0.35, 1] }}
        >
          {/* 2D table: the fallback, and the placeholder while three.js loads. */}
          <StaticTable visible={mode !== "3d" || !sceneReady} />

          {mode === "3d" && colors && (
            <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: sceneReady ? 1 : 0 }} transition={{ duration: 0.5 }}>
              <IntroScene
                colors={colors}
                striking={phase === "striking"}
                onReady={() => setSceneReady(true)}
                onImpact={() => {
                  setFlash(true);
                  window.setTimeout(() => setFlash(false), 140);
                }}
                onExit={leave}
              />
            </motion.div>
          )}

          {/* Impact flash. */}
          <div aria-hidden className={`pointer-events-none absolute inset-0 bg-text transition-opacity duration-150 ${flash ? "opacity-15" : "opacity-0"}`} />

          {/* Logo above the ball. */}
          <motion.div
            className="pointer-events-none absolute inset-x-0 top-[calc(var(--safe-top)+9vh)] flex flex-col items-center px-6 text-center"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: phase === "striking" ? 0 : 1, y: 0 }}
            transition={{ duration: phase === "striking" ? 0.3 : 0.8, delay: phase === "striking" ? 0 : 0.15 }}
          >
            <BrandLogo priority className="w-56 md:w-80" />
          </motion.div>

          {/* Hint. */}
          <motion.div
            className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--safe-bottom)+7vh)] flex flex-col items-center text-text"
            initial={{ opacity: 0 }}
            animate={{ opacity: phase === "striking" ? 0 : 1 }}
            transition={{ duration: 0.4, delay: phase === "striking" ? 0 : 0.6 }}
          >
            <ChevronUp aria-hidden className="size-6 text-yellow motion-safe:animate-chevron-up" />
            <p className="mt-1 text-sm font-semibold tracking-wide">
              <span className="pointer-fine:hidden">Swipe up to play</span>
              <span className="hidden pointer-fine:inline">Scroll or click to play</span>
            </p>
          </motion.div>

          <button
            type="button"
            data-intro-skip
            onClick={(event) => {
              event.stopPropagation();
              leave();
            }}
            className="absolute top-[calc(var(--safe-top)+14px)] right-4 h-9 cursor-pointer rounded-full border border-text/20 bg-ink/40 px-4 text-xs font-bold text-text backdrop-blur outline-none hover:border-text/45 focus-visible:ring-2 focus-visible:ring-felt-bright"
          >
            Skip
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * A still of the 3D scene (rendered from it, landscape and portrait): shown
 * while three.js loads, and instead of it for reduced motion or no WebGL.
 */
const { srcSet: wideStill } = getImageProps({ src: "/intro/table-wide.webp", alt: "", width: 1600, height: 1000, sizes: "100vw" }).props;
const { srcSet: tallStill, ...stillProps } = getImageProps({ src: "/intro/table-tall.webp", alt: "", width: 750, height: 1624, sizes: "100vw" }).props;

function StaticTable({ visible }: { visible: boolean }) {
  return (
    <div aria-hidden className={`absolute inset-0 transition-opacity duration-500 ${visible ? "opacity-100" : "opacity-0"}`}>
      <picture>
        <source media="(orientation: landscape)" srcSet={wideStill} />
        <img {...stillProps} srcSet={tallStill} alt="" loading="eager" fetchPriority="high" className="absolute inset-0 size-full object-cover" />
      </picture>
    </div>
  );
}
