"use client";

import { motion } from "framer-motion";
import { type ReactNode, useEffect, useState } from "react";

/** False once the first page of a visit has shown. Client-only: never read on the server. */
let firstPage = true;

/**
 * Re-mounts on every public-site navigation: a quick cross-fade. The first
 * page of a visit shows at once (each screen runs its own entrance). Opacity
 * only, never a transform, so fixed backgrounds and sheets stay pinned.
 */
export default function SiteTemplate({ children }: { children: ReactNode }) {
  const [fade] = useState(() => typeof window !== "undefined" && !firstPage);
  useEffect(() => {
    firstPage = false;
  }, []);

  return (
    <motion.div className="flex min-h-0 flex-1 flex-col" initial={fade ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.35, ease: "easeOut" }}>
      {children}
    </motion.div>
  );
}
