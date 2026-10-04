"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useStore } from "zustand";
import { createDepotStore, type DepotStore, type DepotStoreApi } from "./depot-store";
import { safeLocalStorage } from "./safe-storage";

const DepotStoreContext = createContext<DepotStoreApi | null>(null);
/** False until the saved state has been read back; outside a provider there is nothing to wait for. */
const HydratedContext = createContext(true);

export function DepotStoreProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(() => createDepotStore(safeLocalStorage));
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    // Hydrate after mount so the server render and first client render agree on the seed.
    void Promise.resolve(store.persist.rehydrate()).finally(() => setHydrated(true));
  }, [store]);
  return (
    <DepotStoreContext.Provider value={store}>
      <HydratedContext.Provider value={hydrated}>{children}</HydratedContext.Provider>
    </DepotStoreContext.Provider>
  );
}

export function useDepot<T>(selector: (state: DepotStore) => T): T {
  const store = useContext(DepotStoreContext);
  if (!store) throw new Error("useDepot must be used inside <DepotStoreProvider>");
  return useStore(store, selector);
}

/** Whether the saved depot has been read back, so the HUD isn't showing the seed in its place. */
export const useHydrated = () => useContext(HydratedContext);
