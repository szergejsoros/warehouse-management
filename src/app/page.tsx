import { Scene } from "@/scene/Scene";
import { IsoPlaceholder } from "@/ui/background/IsoPlaceholder";
import { LoadPlannerCards } from "@/ui/cards/LoadPlannerCards";
import { OverviewCards } from "@/ui/cards/OverviewCards";
import { SeaCards } from "@/ui/cards/SeaCards";
import { WarehouseCards } from "@/ui/cards/WarehouseCards";
import { YardCards } from "@/ui/cards/YardCards";
import { CrewBoardPanel } from "@/ui/panels/CrewBoardPanel";
import { JobsPanel } from "@/ui/panels/JobsPanel";
import { Sidebar } from "@/ui/Sidebar";
import { TopBar } from "@/ui/TopBar";
import { ZoomControl } from "@/ui/ZoomControl";
import { DepotStoreProvider } from "@/store/provider";

export default function Home() {
  return (
    <DepotStoreProvider>
      <main className="relative h-screen min-w-[1280px] overflow-hidden">
        <IsoPlaceholder className="absolute inset-0 h-full w-full" />
        <Scene className="absolute inset-0" />
        <TopBar />
        <Sidebar />
        <OverviewCards />
        <WarehouseCards />
        <YardCards />
        <LoadPlannerCards />
        <SeaCards />
        <CrewBoardPanel />
        <JobsPanel />
        <ZoomControl />
      </main>
    </DepotStoreProvider>
  );
}
