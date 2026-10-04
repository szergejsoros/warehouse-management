"use client";

import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, Check, Crosshair, X } from "lucide-react";
import { useMemo, useState } from "react";
import { jobDetail, listJobs, LONG_STORAGE_DAYS, type JobListQuery, type JobSortKey, type StepperStep } from "@/domain/jobs";
import { JOB_STAGES, jobsByStage } from "@/domain/overview";
import { locateJob } from "@/domain/search";
import { CONTAINER_STATUS_LABEL, JOB_STATUS_LABEL, type JobStatus } from "@/domain/types";
import { useDepot } from "@/store/provider";
import { formatNumber, formatSimDay, formatSimTime, plural } from "../format";
import { STAGE_COLOR, StatusPill } from "../primitives/StatusPill";

/**
 * The Jobs panel (PRD §5.1): a frosted-glass sheet over ~85% of the screen,
 * with the scene blurred behind it. Shows the job list, or one job's detail.
 * Esc (handled by the Sidebar, which owns the panels) or a click on the blurred scene closes it.
 */
export function JobsPanel() {
  const open = useDepot((s) => s.ui.panel === "jobs");
  const openJobRef = useDepot((s) => s.ui.openJobRef);
  const closePanel = useDepot((s) => s.closePanel);
  if (!open) return null;

  return (
    <>
      <div aria-hidden className="absolute inset-0 z-20 bg-canvas/20 backdrop-blur-[6px]" onClick={closePanel} />
      <section
        role="dialog"
        aria-label={openJobRef ? `Job ${openJobRef}` : "Jobs"}
        className="absolute top-24 right-4 bottom-4 left-[84px] z-20 flex flex-col overflow-hidden rounded-3xl border border-white/70 bg-white/60 shadow-card backdrop-blur-xl"
      >
        {openJobRef ? <JobDetailView jobRef={openJobRef} /> : <JobList />}
      </section>
    </>
  );
}

function CloseButton() {
  const closePanel = useDepot((s) => s.closePanel);
  return (
    <button
      type="button"
      onClick={closePanel}
      aria-label="Close panel"
      className="rounded-xl p-2 text-muted hover:bg-canvas hover:text-ink"
    >
      <X size={18} />
    </button>
  );
}

const COLUMNS: { key: JobSortKey | null; label: string; align?: "right" }[] = [
  { key: "ref", label: "Job" },
  { key: "customer", label: "Customer" },
  { key: null, label: "From (London)" },
  { key: null, label: "To (Sydney)" },
  { key: "surveyM3", label: "Volume", align: "right" },
  { key: null, label: "Vaults", align: "right" },
  { key: "status", label: "Status" },
  { key: "daysInStore", label: "In store", align: "right" },
];

/** Every job, filterable by lifecycle stage and sortable by column. */
function JobList() {
  const depot = useDepot((s) => s.depot);
  const openJob = useDepot((s) => s.openJob);
  const [status, setStatus] = useState<JobStatus | undefined>();
  const [sort, setSort] = useState<NonNullable<JobListQuery["sort"]>>({ key: "ref", dir: "asc" });
  const rows = useMemo(() => listJobs(depot, { status, sort }), [depot, status, sort]);
  const counts = useMemo(() => jobsByStage(depot), [depot]);

  const sortBy = (key: JobSortKey) =>
    setSort((s) => ({
      key,
      // Ages and volumes are most useful biggest first; names and refs A–Z.
      dir: s.key === key ? (s.dir === "asc" ? "desc" : "asc") : key === "daysInStore" || key === "surveyM3" ? "desc" : "asc",
    }));

  return (
    <>
      <header className="flex items-center gap-3 px-6 pt-5 pb-4">
        <h2 className="text-xl font-bold">Jobs</h2>
        <span className="text-sm text-muted">{plural(rows.length, "job")}</span>
        <div role="group" aria-label="Filter by status" className="ml-auto flex flex-wrap gap-1.5">
          <FilterChip active={!status} onClick={() => setStatus(undefined)} label="All" count={depot.jobs.length} />
          {JOB_STAGES.map((stage) => (
            <FilterChip
              key={stage}
              active={status === stage}
              onClick={() => setStatus(stage)}
              label={JOB_STATUS_LABEL[stage]}
              count={counts[stage]}
              swatch={STAGE_COLOR[stage]}
            />
          ))}
        </div>
        <CloseButton />
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-4 pb-4">
        <table className="w-full border-separate border-spacing-y-1 text-[13px]">
          <thead className="sticky top-0 z-10 bg-white/90 backdrop-blur">
            <tr>
              {COLUMNS.map(({ key, label, align }) => (
                <th
                  key={label}
                  scope="col"
                  aria-sort={key && sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                  className={`px-3 py-2 text-[11px] font-semibold text-muted ${align === "right" ? "text-right" : "text-left"}`}
                >
                  {key ? (
                    <button
                      type="button"
                      onClick={() => sortBy(key)}
                      className={`inline-flex items-center gap-1 hover:text-ink ${sort.key === key ? "text-ink" : ""}`}
                    >
                      {label}
                      {sort.key === key && (sort.dir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                    </button>
                  ) : (
                    label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((job) => (
              <tr
                key={job.ref}
                onClick={() => openJob(job.ref)}
                className="cursor-pointer bg-white/80 shadow-[0_1px_0_var(--color-line)] hover:bg-accent-soft/70 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl"
              >
                <td className="px-3 py-2.5 font-semibold">
                  {/* The row is clickable; this button is how keyboard users open it. */}
                  <button type="button" onClick={() => openJob(job.ref)} className="hover:text-accent">
                    {job.ref}
                  </button>
                </td>
                <td className="px-3 py-2.5 font-medium">{job.customer}</td>
                <td className="px-3 py-2.5 text-muted">{job.fromSuburb}</td>
                <td className="px-3 py-2.5 text-muted">{job.toSuburb}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(job.surveyM3)} m³</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{job.vaultCount}</td>
                <td className="px-3 py-2.5">
                  <StatusPill status={job.status} />
                </td>
                <td
                  className={`px-3 py-2.5 text-right tabular-nums ${
                    job.daysInStore !== null && job.daysInStore > LONG_STORAGE_DAYS ? "font-semibold text-warn" : "text-muted"
                  }`}
                >
                  {job.daysInStore === null ? "—" : `${job.daysInStore}d`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="py-10 text-center text-sm text-muted">No jobs at this stage.</p>}
      </div>
    </>
  );
}

function FilterChip({
  active,
  onClick,
  label,
  count,
  swatch,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  swatch?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
        active ? "border-accent bg-accent text-white" : "border-line bg-white/80 text-ink hover:border-accent/50"
      }`}
    >
      {swatch && <span className="size-2 rounded-full" style={{ background: swatch }} />}
      {label}
      <span className={`tabular-nums ${active ? "text-white/80" : "text-muted"}`}>{count}</span>
    </button>
  );
}

/** One job's detail (PRD §6.4). */
function JobDetailView({ jobRef }: { jobRef: string }) {
  const depot = useDepot((s) => s.depot);
  const openJob = useDepot((s) => s.openJob);
  const goTo = useDepot((s) => s.goTo);
  const detail = useMemo(() => jobDetail(depot, jobRef), [depot, jobRef]);

  if (!detail) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-muted">
        No job {jobRef}.
        <BackButton onClick={() => openJob(null)} />
      </div>
    );
  }

  const { job, vaults, stepper, crew, truck, container } = detail;
  const target = locateJob(depot, job);

  return (
    <>
      <header className="flex items-center gap-3 px-6 pt-5 pb-4">
        <BackButton onClick={() => openJob(null)} />
        <div className="flex flex-col leading-tight">
          <h2 className="text-xl font-bold">{job.ref}</h2>
          <span className="text-sm text-muted">{job.customer}</span>
        </div>
        <StatusPill status={job.status} />
        {job.damage && (
          <span className="inline-flex items-center gap-1 rounded-full bg-crit/10 px-2 py-0.5 text-[11px] font-semibold text-crit">
            <AlertTriangle size={12} /> Damage noted
          </span>
        )}
        <span className="ml-auto" />
        {target.kind !== "job" && (
          <button
            type="button"
            onClick={() => goTo(target)}
            className="flex items-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-white hover:bg-accent/90"
          >
            <Crosshair size={14} />
            {target.kind === "sea" ? "Show at sea" : "Show in 3D"}
          </button>
        )}
        <CloseButton />
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-6 pb-6">
        <Stepper steps={stepper} />
        <div className="mt-5 grid grid-cols-3 gap-4">
          <Section title="Customer">
            <Field label="Name">{job.customer}</Field>
            <Field label="Collection address (London)">
              {job.collectionAddress.street}
              <br />
              {job.collectionAddress.suburb}, {job.collectionAddress.postcode}
            </Field>
            <Field label="Delivery (Sydney)">{job.deliverySuburb}, NSW</Field>
          </Section>
          <Section title="Volume & weight">
            <div className="grid grid-cols-3 gap-2 text-center">
              <Stat label="Survey" value={`${formatNumber(job.surveyM3)} m³`} />
              <Stat label="Est. weight" value={`${formatNumber(job.estWeightKg)} kg`} />
              <Stat label="Vaults" value={String(job.vaultCount)} />
            </div>
            <Field label="Booked">{formatSimDay(job.bookedAt)}</Field>
            {job.receivedAt !== null && (
              <Field label="Received">
                {formatSimDay(job.receivedAt)} {formatSimTime(job.receivedAt)}
              </Field>
            )}
          </Section>
          <Section title="Assigned">
            <Field label="Crew">
              {crew ? (
                <>
                  Crew {crew.id} · lead {crew.lead}
                  <span className="block text-xs text-muted">
                    {crew.members.map((m) => `${m.name} (${m.role})`).join(", ")}
                  </span>
                </>
              ) : (
                <Muted>Not scheduled yet</Muted>
              )}
            </Field>
            <Field label="Truck">
              {truck ? (
                `${truck.reg} · ${truck.kind}, ${truck.capacityM3} m³`
              ) : (
                <Muted>Not scheduled yet</Muted>
              )}
            </Field>
            {job.collection && (
              <Field label="Collection">
                {formatSimDay(job.collection.start)} {formatSimTime(job.collection.start)}–
                {formatSimTime(job.collection.end)}
              </Field>
            )}
            <Field label="Container">
              {container ? (
                <>
                  {container.id} · {CONTAINER_STATUS_LABEL[container.status]}
                  <span className="block text-xs text-muted">
                    {container.vessel} {container.voyage} · sails {formatSimDay(container.sailsAt)}
                  </span>
                </>
              ) : (
                <Muted>Not allocated</Muted>
              )}
            </Field>
          </Section>
          <Section title={`Vaults · ${vaults.length}`} wide>
            {vaults.length === 0 ? (
              <Muted>No vaults yet: they are packed when the goods are received.</Muted>
            ) : (
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-left text-[11px] text-muted">
                    <th className="pb-1 font-semibold">Vault</th>
                    <th className="pb-1 font-semibold">Location</th>
                    <th className="pb-1 text-right font-semibold">Cargo</th>
                    <th className="pb-1 text-right font-semibold">Gross</th>
                  </tr>
                </thead>
                <tbody>
                  {vaults.map((v) => (
                    <tr key={v.id} className="border-t border-line/70">
                      <td className="py-1.5 font-medium">{v.id}</td>
                      <td className="py-1.5 tabular-nums">{v.location}</td>
                      <td className="py-1.5 text-right tabular-nums">{formatNumber(v.cargoM3)} m³</td>
                      <td className="py-1.5 text-right tabular-nums">{formatNumber(v.grossKg)} kg</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
          <Section title="Notes">
            {job.notes.length === 0 ? (
              <Muted>No notes.</Muted>
            ) : (
              <ul className="flex flex-col gap-2 text-[13px]">
                {job.notes.map((note) => (
                  <li key={note} className="rounded-xl border border-line/70 bg-white/80 px-3 py-2">
                    {note}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}

/** The WareTrack-style status stepper: one step per lifecycle stage, done up to the job's own. */
function Stepper({ steps }: { steps: StepperStep[] }) {
  return (
    <ol aria-label="Job progress" className="flex rounded-2xl border border-line/70 bg-white/80 px-4 py-4">
      {steps.map(({ stage, label, state, at }, i) => {
        return (
          <li
            key={stage}
            aria-current={state === "current" ? "step" : undefined}
            className="relative flex flex-1 flex-col items-center gap-1.5 text-center"
          >
            {i > 0 && (
              <span
                aria-hidden
                className={`absolute top-3.5 right-1/2 h-0.5 w-full -translate-y-1/2 ${
                  state === "upcoming" ? "bg-line" : "bg-accent"
                }`}
              />
            )}
            <span
              className={`relative flex size-7 items-center justify-center rounded-full text-xs font-bold ${
                state === "done"
                  ? "bg-accent text-white"
                  : state === "current"
                    ? "bg-white text-accent ring-4 ring-accent/30 outline-2 outline-accent"
                    : "bg-canvas text-muted"
              }`}
            >
              {state === "done" ? <Check size={14} strokeWidth={3} /> : i + 1}
            </span>
            <span className={`text-xs ${state === "upcoming" ? "text-muted" : "font-semibold"}`}>{label}</span>
            <span className="h-4 text-[11px] text-muted tabular-nums">{at !== null && formatSimDay(at)}</span>
          </li>
        );
      })}
    </ol>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-xl border border-line bg-white/80 px-2.5 py-1.5 text-xs font-semibold hover:border-accent/50"
    >
      <ArrowLeft size={14} /> All jobs
    </button>
  );
}

function Section({ title, wide, children }: { title: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <section className={`flex flex-col gap-3 rounded-2xl border border-line/70 bg-white/80 p-4 ${wide ? "col-span-2" : ""}`}>
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="text-[13px] leading-snug">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="font-medium">{children}</div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line/70 bg-white/80 py-2">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="text-sm font-bold tabular-nums">{value}</div>
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-[13px] font-normal text-muted">{children}</span>;
}
