"use client";

import { useDepot } from "@/store/provider";
import { AlertsCard } from "./AlertsCard";
import { CollectionsCard, StorageCard } from "./KpiCards";
import { NextSailingCard } from "./NextSailingCard";
import { ShippingForecastCard } from "./ShippingForecastCard";
import { StatusOverviewCard } from "./StatusOverviewCard";

/** The floating cards of the Overview preset (PRD §5). */
export function OverviewCards() {
  const active = useDepot((s) => s.ui.activePreset === "overview");
  if (!active) return null;

  return (
    <>
      <div className="absolute bottom-4 left-[84px] z-10 flex flex-col gap-3">
        <StatusOverviewCard />
        <ShippingForecastCard />
      </div>
      <div className="absolute top-24 right-[68px] z-10 flex flex-col gap-3">
        <StorageCard />
        <CollectionsCard />
        <AlertsCard />
      </div>
      <div className="absolute right-[356px] bottom-4 z-10">
        <NextSailingCard />
      </div>
    </>
  );
}
