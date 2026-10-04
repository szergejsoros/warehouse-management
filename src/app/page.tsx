import { Scene } from "@/scene/Scene";
import { IsoPlaceholder } from "@/ui/background/IsoPlaceholder";
import { OverviewCards } from "@/ui/cards/OverviewCards";
import { WarehouseCards } from "@/ui/cards/WarehouseCards";
import { Sidebar } from "@/ui/Sidebar";
import { TopBar } from "@/ui/TopBar";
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
      </main>
    </DepotStoreProvider>
  );
}
