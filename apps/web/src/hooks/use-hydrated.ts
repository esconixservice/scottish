import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** False on the server and during hydration, true afterwards: gate client-only values with it. */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);
