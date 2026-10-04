"use client";

import { TriangleAlert } from "lucide-react";
import { useMemo } from "react";
import { conflictOf, deriveAlerts, locateAlert } from "@/domain/alerts";
import { fillStats } from "@/domain/consolidation";
import { conflictMessage } from "@/domain/scheduling";
import { DAY } from "@/domain/time";
import { ALERT_TYPE_LABEL, type Alert, type DepotState } from "@/domain/types";
import { useDepot } from "@/store/provider";
import { formatCountdown, formatNumber, formatSimDay } from "../format";
import { Card, CardTitle } from "../primitives/Card";

/** The alerts active now, recomputed whenever the depot changes. */
export function useAlerts(): Alert[] {
  const depot = useDepot((s) => s.depot);
  return useMemo(() => deriveAlerts(depot), [depot]);
}

/** One line of context under an alert's target: who or how full, and how long. */
function alertDetail(state: DepotState, alert: Alert): string {
  const job = state.jobs.find((j) => j.ref === alert.target.id);
  switch (alert.type) {
    case "cutoff-approaching": {
      const container = state.containers.find((c) => c.id === alert.target.id)!;
      const { cutoffAt } = state.sailings.find((s) => s.id === container.sailingId)!;
      const fill = Math.round(fillStats(state, container.id).fillPct);
      return `${fill}% full · cut-off in ${formatCountdown(cutoffAt - state.simTime)}`;
    }
    case "cutoff-missed": {
      const container = state.containers.find((c) => c.id === alert.target.id)!;
      const { sailsAt } = state.sailings.find((s) => s.id === container.sailingId)!;
      return `Not sealed · shut out when it sails ${formatSimDay(sailsAt)}`;
    }
    case "scheduling-conflict": {
      const conflict = conflictOf(state, alert);
      if (!conflict) return "";
      const first = state.jobs.find((j) => j.ref === conflict.jobRefs[0])!;
      return `${conflictMessage(state, conflict)} · ${formatSimDay(first.collection!.start)}`;
    }
    case "overweight": {
      const container = state.containers.find((c) => c.id === alert.target.id)!;
      return `${formatNumber(fillStats(state, container.id).grossKg)} / ${formatNumber(container.maxPayloadKg)} kg`;
    }
    case "long-storage":
      return `${job?.customer} · ${Math.floor((state.simTime - job!.receivedAt!) / DAY)} days`;
    default:
      return job?.customer ?? "";
  }
}

/** Alerts as rows, as in the reference "Shipping Alerts"; clicking one flies the camera to its target. */
export function AlertList({ onPick }: { onPick?: () => void }) {
  const depot = useDepot((s) => s.depot);
  const goTo = useDepot((s) => s.goTo);
  const alerts = useAlerts();

  if (alerts.length === 0) return <p className="px-1 py-2 text-sm text-muted">All clear.</p>;
  return (
    <ul className="flex flex-col gap-1.5">
      {alerts.map((alert) => (
        <li key={alert.id}>
          <button
            type="button"
            onClick={() => {
              goTo(locateAlert(depot, alert));
              onPick?.();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl border border-line/70 bg-white/80 px-3 py-2 text-left text-[13px] hover:border-accent/40 hover:bg-accent-soft/60"
          >
            <TriangleAlert
              size={16}
              className="shrink-0"
              style={{ color: alert.severity === "critical" ? "var(--color-crit)" : "var(--color-warn)" }}
              aria-label={alert.severity}
            />
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="font-semibold">{alert.target.id}</span>
              <span className="truncate text-[11px] text-muted">{alertDetail(depot, alert)}</span>
            </span>
            <span className="text-xs whitespace-nowrap text-muted">{ALERT_TYPE_LABEL[alert.type]}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The Overview's Alerts card (PRD §6.5). */
export function AlertsCard() {
  const count = useAlerts().length;
  return (
    <Card className="w-72 p-4">
      <CardTitle aside={`${count} active`}>Alerts</CardTitle>
      <div className="mt-3">
        <AlertList />
      </div>
    </Card>
  );
}
