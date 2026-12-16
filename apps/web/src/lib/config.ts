/**
 * Runtime configuration. The API lives in this same Next.js app under /api,
 * so the browser always calls its own origin (localhost, a phone on the LAN,
 * and Vercel alike).
 */
export const API_BASE = "/api";

/** Background refetch for data queries. */
export const LIVE_REFETCH_MS = 15_000;

/** How often screens check the change counter; changes show up within this time. */
export const LIVE_POLL_MS = 4_000;
