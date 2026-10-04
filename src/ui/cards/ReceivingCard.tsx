"use client";

import { AlertTriangle, Minus, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { hasNote, isQuarantine, vaultCountRange, type ReceivingPlan } from "@/domain/receiving";
import { useDepot } from "@/store/provider";
import { formatNumber, plural } from "../format";
import { Card } from "../primitives/Card";
import { useEscape } from "../useEscape";

/**
 * The Receive flow over the Warehouse view (PRD §6.2): confirm the vault count,
 * check or re-pick where each vault goes, note any damage and quarantine a vault.
 */
export function ReceivingCard() {
  const receiving = useDepot((s) => s.ui.receiving);
  const depot = useDepot((s) => s.depot);
  const covered = useDepot((s) => s.ui.panel !== null);
  const setReceivingCount = useDepot((s) => s.setReceivingCount);
  const setReceivingNote = useDepot((s) => s.setReceivingNote);
  const setReceivingQuarantine = useDepot((s) => s.setReceivingQuarantine);
  const selectReceivingVault = useDepot((s) => s.selectReceivingVault);
  const confirmReceiving = useDepot((s) => s.confirmReceiving);
  const cancelReceiving = useDepot((s) => s.cancelReceiving);
  /** The plan the depot last refused; any edit makes a new plan and clears the message. */
  const [refused, setRefused] = useState<ReceivingPlan | null>(null);

  // Only a job still waiting at the dock can be received.
  const job = receiving && depot.jobs.find((j) => j.ref === receiving.plan.jobRef && j.status === "collected");
  const range = useMemo(() => (job ? vaultCountRange(depot, job.ref) : null), [depot, job]);

  useEscape(receiving !== null && !covered, cancelReceiving);

  if (!receiving || !job || !range) return null;
  const { plan, activeVault } = receiving;
  const count = plan.slots.length;
  const noted = hasNote(plan);

  const confirm = () => setRefused(confirmReceiving() ? null : plan);

  return (
    <Card className="w-80 p-4" role="dialog" aria-label={`Receive ${job.ref}`}>
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="text-[11px] font-semibold text-accent">Receiving</span>
          <span className="text-[15px] font-semibold">{job.ref}</span>
          <span className="truncate text-xs text-muted">
            {job.customer} · {formatNumber(job.surveyM3)} m³
          </span>
        </div>
        <button
          type="button"
          onClick={cancelReceiving}
          aria-label="Cancel receiving"
          className="-mt-1 -mr-1 rounded-lg p-1 text-muted hover:bg-canvas hover:text-ink"
        >
          <X size={15} />
        </button>
      </div>

      <div className="mt-3 flex items-center gap-2 text-[13px]">
        <span className="flex-1">
          <span className="font-medium">Vaults</span>
          <span className="block text-[11px] text-muted">Survey planned {plural(job.vaultCount, "vault")}</span>
        </span>
        <StepButton label="One vault fewer" disabled={count <= range.min} onClick={() => setReceivingCount(count - 1)}>
          <Minus size={14} />
        </StepButton>
        <span aria-live="polite" className="w-6 text-center text-base font-bold tabular-nums">
          {count}
        </span>
        <StepButton label="One vault more" disabled={count >= range.max} onClick={() => setReceivingCount(count + 1)}>
          <Plus size={14} />
        </StepButton>
      </div>

      <p className="mt-3 text-[11px] text-muted">Click an empty slot in 3D to move the highlighted vault there.</p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {plan.slots.map((slotId, i) => {
          const active = i === activeVault;
          const quarantined = isQuarantine(slotId);
          return (
            <li
              key={i}
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs ${
                active ? "border-accent bg-accent-soft" : "border-line/70 bg-white/80"
              }`}
            >
              <button
                type="button"
                aria-pressed={active}
                onClick={() => selectReceivingVault(i)}
                className="flex flex-1 items-center gap-2 text-left"
              >
                <span className={`font-semibold ${active ? "text-accent" : ""}`}>V{i + 1}</span>
                <span className={`tabular-nums ${quarantined ? "font-semibold text-crit" : ""}`}>
                  {quarantined ? `Quarantine ${slotId}` : slotId}
                </span>
              </button>
              <label
                className={`flex items-center gap-1 text-[11px] ${noted ? "text-muted" : "text-muted/50"}`}
                title={noted ? undefined : "Note the damage first"}
              >
                <input
                  type="checkbox"
                  checked={quarantined}
                  disabled={!noted}
                  onChange={(e) => setReceivingQuarantine(i, e.target.checked)}
                  className="accent-crit"
                />
                Quarantine
              </label>
            </li>
          );
        })}
      </ul>

      <label className="mt-3 block text-[11px] text-muted" htmlFor="receiving-note">
        Damage / exception note (optional)
      </label>
      <textarea
        id="receiving-note"
        rows={2}
        value={plan.note}
        onChange={(e) => setReceivingNote(e.target.value)}
        placeholder="e.g. Wardrobe door split in transit"
        className="mt-1 w-full resize-none rounded-xl border border-line bg-white/80 px-2.5 py-1.5 text-xs outline-none focus:border-accent"
      />
      {noted && (
        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-crit">
          <AlertTriangle size={12} /> Raises a damage alert
        </p>
      )}

      {refused === plan && (
        <p role="alert" className="mt-2 text-[11px] font-medium text-crit">
          The depot has changed since these slots were picked. Pick again and confirm.
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={cancelReceiving}
          className="flex-1 rounded-xl border border-line bg-white/80 py-2 text-xs font-semibold hover:border-accent/50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={confirm}
          className="flex-[2] rounded-xl bg-accent py-2 text-xs font-semibold text-white hover:bg-accent/90"
        >
          Confirm · {plural(count, "vault")} in
        </button>
      </div>
    </Card>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-7 items-center justify-center rounded-lg border border-line bg-white/80 hover:border-accent/50 disabled:opacity-40 disabled:hover:border-line"
    >
      {children}
    </button>
  );
}
