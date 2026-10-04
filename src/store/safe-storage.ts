import type { StateStorage } from "zustand/middleware";

/**
 * A `StateStorage` over localStorage that never throws (PRD §6.7).
 *
 * Every write lands in memory first, then is copied to the backing storage if it
 * can be. Reads prefer what this session wrote, so the app keeps working in memory
 * when localStorage is blocked (private mode, SecurityError) or full (quota).
 */
export function createSafeStorage(getBacking: () => Storage | undefined): StateStorage {
  const memory = new Map<string, string | null>();
  const attempt = <T>(fn: (backing: Storage) => T): T | undefined => {
    try {
      const backing = getBacking();
      return backing ? fn(backing) : undefined;
    } catch {
      return undefined;
    }
  };

  return {
    getItem: (key) => (memory.has(key) ? memory.get(key)! : (attempt((b) => b.getItem(key)) ?? null)),
    setItem: (key, value) => {
      memory.set(key, value);
      attempt((b) => b.setItem(key, value));
    },
    removeItem: (key) => {
      memory.set(key, null);
      attempt((b) => b.removeItem(key));
    },
  };
}

/** Safe storage over the browser's localStorage; in-memory only on the server. */
export const safeLocalStorage = createSafeStorage(() =>
  typeof window === "undefined" ? undefined : window.localStorage,
);
