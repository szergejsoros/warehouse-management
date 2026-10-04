"use client";

import { useMemo } from "react";
import { deriveKpis } from "@/domain/kpis";
import { collectionsProgress, storageSummary } from "@/domain/overview";
import { useDepot } from "@/store/provider";
import { Card, CardRow, CardTitle } from "../primitives/Card";
import { HatchProgress } from "../primitives/HatchProgress";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Vault occupancy, with what is waiting at the dock, allocated, or in quarantine. */
export function StorageCard() {
  const depot = useDepot((s) => s.depot);
  const { vaultsInStore, vaultCapacity } = useMemo(() => deriveKpis(depot), [depot]);
  const { atDock, allocated, quarantined } = useMemo(() => storageSummary(depot), [depot]);

  return (
    <Card className="w-72 p-4">
      <CardTitle aside={`${depot.site.code} ${depot.site.name}`}>Storage</CardTitle>
      <p className="mt-2 text-[30px] leading-none font-bold tabular-nums">
        {vaultsInStore}
        <span className="ml-1 text-sm font-medium text-muted">/ {vaultCapacity} vaults</span>
      </p>
      <div className="mt-3">
        <HatchProgress value={vaultsInStore / vaultCapacity} tone="warn" label="Vault positions occupied" />
      </div>
      <p className="mt-2 text-xs text-muted">{plural(vaultCapacity - vaultsInStore, "position")} free</p>
      <div className="mt-3 flex flex-col gap-1.5">
        <CardRow
          swatch="var(--color-warn)"
          label="At the dock"
          value={`${plural(atDock.jobs, "job")} · ${plural(atDock.vaults, "vault")}`}
        />
        <CardRow swatch="var(--color-accent)" label="Allocated to sail" value={plural(allocated, "vault")} />
        <CardRow swatch="var(--color-crit)" label="Quarantine" value={plural(quarantined, "vault")} />
      </div>
    </Card>
  );
}

/** This week's collections and how far through them the crews are. */
export function CollectionsCard() {
  const depot = useDepot((s) => s.depot);
  const { thisWeek, today, done } = useMemo(() => collectionsProgress(depot), [depot]);

  return (
    <Card className="w-72 p-4">
      <CardTitle>Collections this week</CardTitle>
      <p className="mt-2 text-[30px] leading-none font-bold tabular-nums">{thisWeek}</p>
      <p className="mt-2 text-xs text-muted">
        {today} today · {done} of {thisWeek} done
      </p>
      <div className="mt-3">
        <HatchProgress value={thisWeek ? done / thisWeek : 0} tone="ok" label="Collections done this week" />
      </div>
    </Card>
  );
}
