import { JOB_STATUS_LABEL, type JobStatus } from "@/domain/types";

/** One colour per lifecycle stage, from the status palette (PRD §5). */
export const STAGE_COLOR: Record<JobStatus, string> = {
  booked: "#cfcfe6",
  "collection-scheduled": "var(--color-transit)",
  collected: "var(--color-warn)",
  "in-warehouse": "var(--color-accent)",
  allocated: "#b3b1fb",
  loaded: "#3e3bb5",
  sailed: "var(--color-ok)",
};

/** A job's lifecycle stage as a small pill with its stage colour. */
export function StatusPill({ status }: { status: JobStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/90 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap">
      <span className="size-2 rounded-full" style={{ background: STAGE_COLOR[status] }} />
      {JOB_STATUS_LABEL[status]}
    </span>
  );
}
