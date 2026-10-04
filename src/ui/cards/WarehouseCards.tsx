"use client";

import { ArrowRight, Package, X } from "lucide-react";
import { useMemo } from "react";
import { JOB_STATUS_LABEL } from "@/domain/types";
import {
  inboundAtDock,
  inspectVault,
  rackOccupancy,
  vaultLegend,
  type LegendEntry,
  type VaultColourMode,
} from "@/domain/warehouse";
import { SELECTED_COLOUR, TINT_COLOUR } from "@/scene/palette";
import { useDepot } from "@/store/provider";
import { formatNumber, formatSimDay, formatSimTime, plural } from "../format";
import { Card, CardTitle } from "../primitives/Card";
import { HatchProgress } from "../primitives/HatchProgress";
import { useEscape } from "../useEscape";
import { ReceivingCard } from "./ReceivingCard";

/** The floating cards of the Warehouse preset (PRD §5). */
export function WarehouseCards() {
  const active = useDepot((s) => s.ui.activePreset === "warehouse");
  const receiving = useDepot((s) => s.ui.receiving !== null);
  if (!active) return null;

  return (
    <>
      <div className="absolute top-24 right-[68px] z-10 flex flex-col gap-3">
        <RackOccupancyCard />
        <InboundAtDockCard />
      </div>
      <div className="absolute bottom-4 left-[84px] z-10 flex flex-col gap-3">
        {receiving ? (
          <ReceivingCard />
        ) : (
          <>
            <VaultJobCard />
            <VaultColourCard />
          </>
        )}
      </div>
    </>
  );
}

/** Occupied positions per rack A–J and in the quarantine bays. */
function RackOccupancyCard() {
  const depot = useDepot((s) => s.depot);
  const rows = useMemo(() => rackOccupancy(depot), [depot]);
  const occupied = rows.reduce((n, r) => n + r.occupied, 0);
  const capacity = rows.reduce((n, r) => n + r.capacity, 0);

  return (
    <Card className="w-72 p-4">
      <CardTitle aside={`${occupied}/${capacity}`}>Occupancy by rack</CardTitle>
      <ul className="mt-3 flex flex-col gap-2">
        {rows.map(({ kind, label, occupied, capacity }) => {
          const quarantine = kind === "quarantine";
          const share = occupied / capacity;
          return (
            <li key={label} className="flex items-center gap-2.5 text-xs">
              <span className={`shrink-0 font-semibold ${quarantine ? "w-[68px]" : "w-4"}`}>{label}</span>
              <span className="flex-1">
                <HatchProgress
                  value={share}
                  size="sm"
                  tone={quarantine ? "crit" : share >= 0.9 ? "warn" : "accent"}
                  label={quarantine ? "Quarantine bays occupied" : `Rack ${label} occupied`}
                />
              </span>
              <span className="w-10 text-right text-muted tabular-nums">
                {occupied}/{capacity}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Collected jobs waiting at the dock to be received. */
function InboundAtDockCard() {
  const depot = useDepot((s) => s.depot);
  const jobs = useMemo(() => inboundAtDock(depot), [depot]);
  const receivingRef = useDepot((s) => s.ui.receiving?.plan.jobRef ?? null);
  const startReceiving = useDepot((s) => s.startReceiving);

  return (
    <Card className="w-72 p-4">
      <CardTitle aside={plural(jobs.reduce((n, j) => n + j.vaultCount, 0), "vault")}>Inbound at dock</CardTitle>
      {jobs.length === 0 ? (
        <p className="mt-3 text-sm text-muted">Nothing waiting at the dock.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5">
          {jobs.map((job) => (
            <li
              key={job.ref}
              className="flex items-center gap-2.5 rounded-xl border border-line/70 bg-white/80 px-3 py-2 text-[13px]"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#fdeee2] text-warn">
                <Package size={15} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="flex items-baseline gap-1.5">
                  <span className="shrink-0 font-semibold whitespace-nowrap">{job.ref}</span>
                  <span className="truncate text-[11px] text-muted">{job.customer}</span>
                </span>
                <span className="text-[11px] font-medium tabular-nums">
                  {plural(job.vaultCount, "vault")} · {formatNumber(job.surveyM3)} m³
                </span>
                <span className="text-[11px] text-muted tabular-nums">
                  {formatSimDay(job.collectedAt)} {formatSimTime(job.collectedAt)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => startReceiving(job.ref)}
                disabled={receivingRef === job.ref}
                aria-label={`Receive ${job.ref}`}
                className="rounded-lg bg-accent px-2 py-1 text-[11px] font-semibold text-white hover:bg-accent/90 disabled:bg-accent-soft disabled:text-accent"
              >
                {receivingRef === job.ref ? "Receiving" : "Receive"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const MODES: { id: VaultColourMode; label: string }[] = [
  { id: "status", label: "By status" },
  { id: "sailing", label: "By sailing" },
];

const STATUS_LABEL: Partial<Record<LegendEntry["tint"], string>> = {
  stored: "In store",
  allocated: "Allocated to sail",
  quarantine: "Quarantine",
  unallocated: "Not allocated",
};

const legendLabel = ({ tint, containerId, sailsAt }: LegendEntry) =>
  containerId && sailsAt !== undefined ? `${containerId} · sails ${formatSimDay(sailsAt)}` : STATUS_LABEL[tint];

/** Toggles how the 3D vaults are coloured, with the matching key. */
function VaultColourCard() {
  const depot = useDepot((s) => s.depot);
  const mode = useDepot((s) => s.ui.vaultColourMode);
  const setMode = useDepot((s) => s.setVaultColourMode);
  const legend = useMemo(() => vaultLegend(depot, mode), [depot, mode]);

  return (
    <Card className="w-80 p-4">
      <CardTitle aside="Click a vault to inspect">Vault colours</CardTitle>
      <div role="group" aria-label="Colour vaults" className="mt-3 flex rounded-xl bg-canvas/70 p-1">
        {MODES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
            className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
              mode === id ? "bg-white text-ink shadow-card" : "text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <ul className="mt-3 flex flex-col gap-1.5 text-xs">
        {legend.map((entry) => (
          <li key={entry.tint} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: TINT_COLOUR[entry.tint] }} />
            <span className="flex-1 text-muted">{legendLabel(entry)}</span>
            <span className="font-semibold tabular-nums">{entry.count}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** The job behind the clicked vault: ref, customer, m³, vault count and where its vaults are. */
function VaultJobCard() {
  const depot = useDepot((s) => s.depot);
  const selectedId = useDepot((s) => s.ui.selectedVaultId);
  const selectVault = useDepot((s) => s.selectVault);
  const openJob = useDepot((s) => s.openJob);
  // While a panel covers the card, Esc belongs to the panel.
  const covered = useDepot((s) => s.ui.panel !== null);
  const card = useMemo(() => (selectedId ? inspectVault(depot, selectedId) : null), [depot, selectedId]);

  useEscape(card !== null && !covered, () => selectVault(null));

  if (!card) return null;

  return (
    <Card className="w-80 p-4" role="dialog" aria-label={`Job ${card.ref}`}>
      <div className="flex items-start gap-2">
        <span className="mt-1 size-2.5 shrink-0 rounded-[3px]" style={{ background: SELECTED_COLOUR }} />
        <div className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="text-[15px] font-semibold">{card.ref}</span>
          <span className="truncate text-xs text-muted">{card.customer}</span>
        </div>
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-accent">
          {JOB_STATUS_LABEL[card.status]}
        </span>
        <button
          type="button"
          onClick={() => selectVault(null)}
          aria-label="Close job card"
          className="-mt-1 -mr-1 rounded-lg p-1 text-muted hover:bg-canvas hover:text-ink"
        >
          <X size={15} />
        </button>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-1.5 text-center">
        <Stat label="Volume" value={`${formatNumber(card.surveyM3)} m³`} />
        <Stat label="Vaults" value={String(card.vaultCount)} />
      </dl>
      <p className="mt-3 text-[11px] text-muted">Location</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {card.locations.map(({ vaultId, label }) => {
          const isSelected = vaultId === selectedId;
          return (
            <li
              key={vaultId}
              className={`rounded-lg border px-2 py-0.5 text-xs font-medium tabular-nums ${
                isSelected ? "border-accent bg-accent-soft text-accent" : "border-line bg-white/80"
              }`}
            >
              {label}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => openJob(card.ref)}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-accent py-2 text-xs font-semibold text-white hover:bg-accent/90"
      >
        Job details
        <ArrowRight size={14} />
      </button>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line/70 bg-white/80 py-2">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="text-sm font-bold tabular-nums">{value}</dd>
    </div>
  );
}
