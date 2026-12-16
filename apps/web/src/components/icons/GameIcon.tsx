import type { UnitType } from "@scottish/shared";
import { Gamepad2 } from "lucide-react";
import type { SVGProps } from "react";
import { EightBallIcon } from "./EightBallIcon";

/** Snooker: a red ball and cue tip, drawn in lucide's stroke style. */
export function SnookerIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="8" cy="16" r="5" />
      <path d="M11.5 12.5 21 3" />
      <path d="m19 3 2 2" />
      <circle cx="17.5" cy="17.5" r="2.5" />
    </svg>
  );
}

export function GameIcon({ type, ...props }: { type: UnitType } & SVGProps<SVGSVGElement>) {
  if (type === "snooker") return <SnookerIcon {...props} />;
  if (type === "pool") return <EightBallIcon {...props} />;
  return <Gamepad2 {...(props as object)} />;
}
