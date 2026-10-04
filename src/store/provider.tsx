"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useStore } from "zustand";
import { createDepotStore, type DepotStore, type DepotStoreApi } from "./depot-store";
import { safeLocalStorage } from "./safe-storage";

const DepotStoreContext = createContext<DepotStoreApi | null>(null);

export function DepotStoreProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(() => createDepotStore(safeLocalStorage));
  useEffect(() => {
    // Hydrate after mount so the server render and first client render agree on the seed.
    void store.persist.rehydrate();
  }, [store]);
  return <DepotStoreContext.Provider value={store}>{children}</DepotStoreContext.Provider>;
}

export function useDepot<T>(selector: (state: DepotStore) => T): T {
  const store = useContext(DepotStoreContext);
  if (!store) throw new Error("useDepot must be used inside <DepotStoreProvider>");
  return useStore(store, selector);
}
