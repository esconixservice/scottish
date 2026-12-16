import type { ReactNode } from "react";
import { LiveUpdates } from "@/components/site/LiveUpdates";
import { SiteHeader } from "@/components/site/SiteHeader";

/**
 * Public site frame: the header and the page. No navbar, no footer. The home
 * page marks itself with data-fullscreen, which locks the frame to exactly one
 * screen (no scrolling); /book and /my-bookings scroll normally.
 */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col has-[[data-fullscreen]]:h-dvh has-[[data-fullscreen]]:overflow-hidden">
      <LiveUpdates />
      <SiteHeader />
      <main id="main" className="flex min-h-0 flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}
