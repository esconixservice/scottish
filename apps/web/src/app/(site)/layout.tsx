import type { ReactNode } from "react";
import { LiveUpdates } from "@/components/site/LiveUpdates";
import { SiteBackdrop } from "@/components/site/SiteBackdrop";
import { SiteHeader } from "@/components/site/SiteHeader";

/**
 * Public site frame: the header and the page. No navbar, no footer. Every
 * page scrolls normally; while the home page is on screen it marks this frame
 * with data-home, which locks it to exactly one screen (see globals.css).
 */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div data-site-frame className="flex min-h-dvh flex-col">
      <SiteBackdrop />
      <LiveUpdates />
      <SiteHeader />
      <main id="main" className="flex min-h-0 flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}
