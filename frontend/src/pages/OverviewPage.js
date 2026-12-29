import React, { useEffect, useMemo } from "react";
import {
  IconArrowRight,
  IconBolt,
  IconCpu,
  IconLayers,
  IconPass,
  IconPlay,
  IconShield,
  IconTimeline,
} from "../components/ui/Icons";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FlashText, RevealSection } from "../components/ui/ScrollFlash";
import { deptBadgeClass, formatWindow, riskTier } from "../lib/format";
import { revealSound } from "../lib/revealSound";

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div
      style={{
        background: "var(--color-surface-elevated)",
        border: "1px solid var(--color-border-strong)",
        borderRadius: "var(--radius-md)",
        padding: "var(--space-2) var(--space-3)",
        boxShadow: "var(--shadow-md)",
        fontSize: "var(--font-size-xs)",
      }}
    >
      <div style={{ fontWeight: 600, marginBottom: 4, color: "var(--color-text-primary)" }}>
        {label}
      </div>
      {payload.map((entry) => (
        <div
          key={entry.dataKey}
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}
        >
          <span style={{ color: "var(--color-text-secondary)" }}>{entry.name}</span>
          <span className="mono" style={{ fontWeight: 600, color: entry.color }}>
            {entry.value} min
          </span>
        </div>
      ))}
    </div>
  );
}

export function OverviewPage({
  overview,
  latestRun,
  appReady = false,
  onRunOptimize,
  optimizing,
  onNavigate,
  onOpenNewRequest,
}) {
  // Play micro-flash ticks in exact sync with every Hero section line reveal
  useEffect(() => {
    if (!appReady) return undefined;
    const heroDelays = [0, 220, 380, 600, 720, 980, 1150, 1350, 1600, 1840];
    const timers = [];

    const fireHeroSequence = () => {
      heroDelays.forEach((delay, idx) => {
        timers.push(setTimeout(() => revealSound.playLineTick(idx), delay));
      });
    };

    const queued = revealSound.queueHeroIfLocked(() => {
      // Short synced micro-flash confirmation cadence on first unlock
      [0, 140, 280, 420].forEach((delay, idx) => {
        timers.push(setTimeout(() => revealSound.playLineTick(idx), delay));
      });
    });

    if (!queued) {
      fireHeroSequence();
    }

    return () => timers.forEach((t) => clearTimeout(t));
  }, [appReady]);
  const run = latestRun || overview?.latest_run;
  const counts = overview?.counts || {};
  const mlStats = overview?.ml_summary?.department_execution_stats || [];
  const deptBreakdown = overview?.department_breakdown || {};
  const highRisk = overview?.high_risk_requests || [];
  const trace = run?.agent_trace || [];

  const hStart = run?.horizon_start_min ?? 0;
  const hEnd = run?.horizon_end_min ?? 420;
  const hSpan = Math.max(60, hEnd - hStart);

  // Pull up to 6 real representative scheduled blocks for the hero timeline preview
  const previewBlocks = useMemo(() => {
    const scheduled = (latestRun?.blocks || []).filter((b) => b.status === "Scheduled");
    if (!scheduled.length) return [];
    const trd = scheduled.filter((b) => b.department === "TRD").slice(0, 2);
    const shared = scheduled.filter((b) => b.is_shared_block && b.department !== "TRD").slice(0, 2);
    const rest = scheduled
      .filter((b) => !trd.includes(b) && !shared.includes(b))
      .slice(0, Math.max(0, 5 - trd.length - shared.length));
    return [...trd, ...shared, ...rest].sort((a, b) => a.start_min - b.start_min);
  }, [latestRun]);

  const chartData = mlStats.map((d) => ({
    department: d.department,
    "Avg Planned": d.avg_planned_min,
    "Avg Actual (History)": d.avg_actual_min,
    "ML Predicted Req.": deptBreakdown[d.department]?.avg_predicted_min || d.avg_actual_min,
  }));

  const schedDisplay = run ? `${run.scheduled_count}/${run.total_requests}` : "--";
  const disruptDisplay = run ? `${run.train_disruption_min}m` : "--";
  const safetyDisplay = run?.validation_summary
    ? `${run.validation_summary.passed_checks}/${run.validation_summary.total_checks}`
    : "--";

  return (
    <div className="view-enter" style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      {/* =================================================================
          Golden-Ratio Mission-Control Hero Section (1.618fr : 1fr)
          With Bespoke Railway Locomotive Visual & Diagonal Sunbeam Shadows
          ================================================================= */}
      <RevealSection as="section" className="hero-console" aria-labelledby="hero-title">
        <div className="hero-meta-bar">
          <FlashText text="Corridor Block Control · SIH26027" baseDelayMs={0} stepMs={85} />
          <FlashText
            text={
              run
                ? `RUN ${run.id} · ${formatWindow(run.horizon_start_min, run.horizon_end_min)}`
                : "No Active Plan"
            }
            baseDelayMs={220}
            stepMs={85}
          />
        </div>

        {/* Full-Width Framed Locomotive Hero Banner */}
        <figure className="hero-train-frame" style={{ margin: 0 }}>
          <img
            src="/hero-railnexus-train.jpg"
            alt="RAILNEXUS RN-05 electric railway maintenance locomotive and inspection coach on steel tracks under angled directional sunlight"
            className="hero-train-img"
            loading="eager"
          />
          <div className="hero-train-shadow-overlay" aria-hidden="true" />
          <figcaption className="hero-train-caption">
            <span className="hero-train-badge">
              <FlashText text="RN-05 Maintenance Consist" baseDelayMs={380} stepMs={85} />
            </span>
            <span className="hero-train-spec">
              <FlashText text="BZA to VSKP · 20 Sections · 25 kV OHE Corridor" baseDelayMs={600} stepMs={65} />
            </span>
          </figcaption>
        </figure>

        <div className="hero-grid">
          {/* Golden Major Segment (61.8%) */}
          <div className="hero-left">
            <div className="hero-headline-block">
              <h1 id="hero-title" className="hero-display">
                <FlashText text="RAILNEXUS" baseDelayMs={720} stepMs={120} />
              </h1>
              <div className="hero-subline">
                <FlashText text="Coordinated Railway Maintenance Block Planning" baseDelayMs={980} stepMs={85} />
              </div>
              <p className="hero-lead">
                <FlashText
                  text="Synchronizes Engineering, S&T, and TRD possession requests along the Vijayawada to Visakhapatnam corridor using compatibility graphs, ML risk estimates, and Google OR-Tools CP-SAT optimization."
                  baseDelayMs={1350}
                  stepMs={48}
                  maxDelayMs={1200}
                />
              </p>
            </div>

            <div className="hero-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={onRunOptimize}
                disabled={optimizing}
              >
                <IconPlay size={14} className={optimizing ? "spin" : ""} />
                <span>{optimizing ? "Running CP-SAT..." : "Run Optimizer"}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onNavigate("simulation")}
              >
                Simulate Disruption
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onNavigate("planning")}
              >
                <IconTimeline size={15} />
                <span>Open Gantt Plan</span>
                <IconArrowRight size={14} />
              </button>
            </div>

            {/* Live Recessed 2-Phase Corridor Timeline Preview */}
            <div className="hero-timeline-shell" aria-label="Active schedule phase preview">
              <div className="hero-timeline-headers">
                <span className="hero-phase-label-orange">
                  Phase 1: TRD Isolation &amp; Critical Windows
                </span>
                <span className="hero-phase-label-celadon">
                  Phase 2: ENG &amp; S&amp;T Coordinated Possessions
                </span>
              </div>
              <div className="hero-timeline-track">
                {previewBlocks.map((blk, i) => {
                  const left = Math.max(0, Math.min(92, ((blk.start_min - hStart) / hSpan) * 100));
                  const width = Math.max(10, Math.min(100 - left, ((blk.end_min - blk.start_min) / hSpan) * 100));
                  const tone =
                    blk.department === "TRD"
                      ? "is-orange"
                      : blk.department === "S&T"
                        ? "is-sage"
                        : "is-celadon";
                  return (
                    <span
                      key={`${blk.request_id}-${i}`}
                      className={`hero-phase-block ${tone}`}
                      style={{ insetInlineStart: `${left}%`, inlineSize: `${width}%` }}
                      title={`${blk.request_id} (${blk.department}) ${blk.section_id} ${formatWindow(blk.start_min, blk.end_min)}`}
                    >
                      {blk.request_id} {blk.department}
                    </span>
                  );
                })}
                {!previewBlocks.length ? (
                  <span
                    style={{
                      position: "absolute",
                      inset: 0,
                      display: "grid",
                      placeItems: "center",
                      fontSize: "var(--font-size-xs)",
                      fontFamily: "var(--font-family-mono)",
                      color: "var(--color-text-muted)",
                    }}
                  >
                    Click Run Optimizer to populate active phase windows
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Golden Minor Segment (38.2%): Signature Paired Telemetry Plates */}
          <div className="hero-plates" aria-label="Primary telemetry plates">
            <article className="telemetry-plate is-celadon">
              <div className="telemetry-plate-top">
                <FlashText text="Scheduled" baseDelayMs={1150} stepMs={85} />
                <IconPass size={15} />
              </div>
              <div className="telemetry-plate-num">
                <FlashText text={schedDisplay} baseDelayMs={1350} stepMs={95} />
              </div>
              <div className="telemetry-plate-foot">
                <strong>
                  <FlashText
                    text={run ? `${run.shared_block_count} Shared Groups` : "No active run"}
                    baseDelayMs={1580}
                    stepMs={75}
                  />
                </strong>
                <span>
                  <FlashText
                    text={run ? `${run.solver_status} · ${run.runtime_ms} ms` : "Awaiting solve"}
                    baseDelayMs={1820}
                    stepMs={65}
                  />
                </span>
              </div>
            </article>

            <article className="telemetry-plate is-orange">
              <div className="telemetry-plate-top">
                <FlashText text="Headway Impact" baseDelayMs={1400} stepMs={85} />
                <IconBolt size={15} />
              </div>
              <div className="telemetry-plate-num">
                <FlashText text={disruptDisplay} baseDelayMs={1600} stepMs={95} />
              </div>
              <div className="telemetry-plate-foot">
                <strong>
                  <FlashText
                    text={`${counts.trains_delayed ?? 0} Delayed Train Slots`}
                    baseDelayMs={1840}
                    stepMs={75}
                  />
                </strong>
                <span>
                  <FlashText
                    text={`Safety: ${safetyDisplay} Checks`}
                    baseDelayMs={2060}
                    stepMs={65}
                  />
                </span>
              </div>
            </article>
          </div>
        </div>
      </RevealSection>

      {/* Secondary Supporting KPI Row */}
      <RevealSection as="section" aria-label="Supporting corridor metrics" className="kpi-grid">
        <article className="kpi-card">
          <div className="kpi-label">
            <FlashText text="Shared Blocks" />
            <IconLayers size={16} style={{ color: "var(--color-dept-eng)" }} />
          </div>
          <div className="kpi-value">
            <FlashText text={run ? String(run.shared_block_count) : "--"} />
          </div>
          <div className="kpi-foot">
            <FlashText text="Compatible multi-department possessions" stepMs={28} />
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-label">
            <FlashText text="Net Line Downtime" />
            <IconTimeline size={16} style={{ color: "var(--color-sage-text)" }} />
          </div>
          <div className="kpi-value">
            <FlashText text={run ? `${run.total_downtime_min}m` : "--"} />
          </div>
          <div className="kpi-foot">
            <FlashText text="Merged union of section block windows" stepMs={28} />
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-label">
            <FlashText text="Crew Utilization" />
            <IconCpu size={16} style={{ color: "var(--color-signal-text)" }} />
          </div>
          <div className="kpi-value">
            <FlashText text={run ? `${run.crew_utilization_pct}%` : "--"} />
          </div>
          <div className="kpi-foot">
            <FlashText
              text={`${counts.crews_total ?? 30} crews · ${counts.equipment_total ?? 15} equipment units`}
              stepMs={28}
            />
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-label">
            <FlashText text="Safety Validation" />
            <IconShield
              size={16}
              style={{ color: run?.validation_passed ? "var(--color-success)" : "var(--color-error)" }}
            />
          </div>
          <div className="kpi-value">
            <FlashText text={safetyDisplay} />
          </div>
          <div className="kpi-foot">
            <FlashText
              text={
                run?.validation_passed
                  ? "Zero hard constraint violations"
                  : `${run?.validation_summary?.total_violations ?? 0} violation(s) flagged`
              }
              stepMs={28}
            />
          </div>
        </article>
      </RevealSection>

      {/* Main Analytics Split (Golden Ratio 1.618fr : 1fr) */}
      <RevealSection as="div" className="grid-asymmetric">
        <section className="card" aria-labelledby="dept-chart-heading">
          <div className="card-header">
            <div className="card-title-group">
              <h2 id="dept-chart-heading">
                <FlashText text="Planned vs. Actual & ML-Predicted Duration" />
              </h2>
              <span className="card-subtitle">
                Trained on {counts.execution_history ?? 0} historical maintenance executions (GBR R² ={" "}
                {overview?.ml_summary?.duration_model?.r2 ?? "--"}, MAE ={" "}
                {overview?.ml_summary?.duration_model?.mae_min ?? "--"} min)
              </span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate("validation")}
            >
              <span>ML Diagnostics</span>
              <IconArrowRight size={14} />
            </button>
          </div>
          <div className="card-body">
            <div style={{ width: "100%", height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: -8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="department"
                    tick={{ fill: "var(--color-text-secondary)", fontSize: 12 }}
                    axisLine={{ stroke: "var(--color-border)" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "var(--color-text-muted)", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    unit="m"
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--color-surface-interactive)" }} />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  <Bar dataKey="Avg Planned" fill="var(--chart-bar-planned)" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="Avg Actual (History)" fill="var(--chart-bar-actual)" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="ML Predicted Req." fill="var(--chart-bar-predicted)" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby="pipeline-heading">
          <div className="card-header">
            <div className="card-title-group">
              <h2 id="pipeline-heading">
                <FlashText text="Six-Agent Orchestration Trace" />
              </h2>
              <span className="card-subtitle">
                Deterministic workflow execution for {run ? run.id : "latest run"}
              </span>
            </div>
            <IconCpu size={17} style={{ color: "var(--color-sage-text)" }} />
          </div>
          <div className="card-body">
            {trace.length ? (
              <ol className="trace-list">
                {trace.map((step, idx) => (
                  <li key={step.agent} className="trace-item">
                    <span className="trace-index">{idx + 1}</span>
                    <div style={{ minInlineSize: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-primary)" }}>
                          {step.agent}
                        </strong>
                        <span
                          className={
                            step.status === "failed" ? "badge badge-error" : "badge badge-success"
                          }
                        >
                          {step.status}
                        </span>
                      </div>
                      <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", marginTop: 3 }}>
                        {step.summary}
                      </div>
                    </div>
                    <span className="mono" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", whiteSpace: "nowrap" }}>
                      {step.duration_ms} ms
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p style={{ fontSize: "var(--font-size-sm)" }}>
                Run the optimizer to view the six-agent coordination trace.
              </p>
            )}
          </div>
        </section>
      </RevealSection>

      {/* High-Risk Maintenance Requests Table */}
      <RevealSection as="section" className="card" aria-labelledby="high-risk-heading">
        <div className="card-header">
          <div className="card-title-group">
            <h2 id="high-risk-heading">
              <FlashText text="Highest-Priority Maintenance Requests" />
            </h2>
            <span className="card-subtitle">
              Ranked by scikit-learn RandomForest risk score and deadline urgency ({counts.requests_pending ?? 0} pending across {counts.sections ?? 20} sections)
            </span>
          </div>
          <div style={{ display: "flex", gap: "var(--space-2)" }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenNewRequest}>
              + Submit Request
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("planning")}>
              <span>Open Gantt Plan</span>
              <IconArrowRight size={14} />
            </button>
          </div>
        </div>
        <div className="card-body-flush">
          <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="high-risk-heading">
            <table className="data-table responsive-stack">
              <caption className="visually-hidden">Top eight high-risk pending maintenance requests</caption>
              <thead>
                <tr>
                  <th scope="col">Request ID</th>
                  <th scope="col">Dept</th>
                  <th scope="col">Work &amp; Section</th>
                  <th scope="col">Duration</th>
                  <th scope="col">ML Risk</th>
                  <th scope="col">Primary Driver</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {highRisk.map((req) => {
                  const tier = riskTier(req.ml_risk_score || 0);
                  return (
                    <tr key={req.id}>
                      <th scope="row">{req.id}</th>
                      <td data-label="Dept">
                        <span className={deptBadgeClass(req.department)}>{req.department}</span>
                      </td>
                      <td data-label="Work & Section">
                        <div style={{ fontWeight: 500 }}>{req.title}</div>
                        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                          <span className="mono">{req.section_id}</span> · {req.section_name}
                          {req.requires_ohe_isolation ? (
                            <span style={{ marginInlineStart: 6, color: "var(--color-signal-text)" }}>
                              <IconBolt size={11} style={{ verticalAlign: "-1px" }} /> OHE Isolation
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td data-label="Duration" className="mono" style={{ whiteSpace: "nowrap" }}>
                        {req.planned_duration_min}m
                        {req.predicted_duration_min ? (
                          <span style={{ display: "block", fontSize: "0.7rem", color: "var(--color-text-muted)" }}>
                            Est. {req.predicted_duration_min}m
                          </span>
                        ) : null}
                      </td>
                      <td data-label="ML Risk">
                        <span className={tier.cls}>
                          {(req.ml_risk_score || 0).toFixed(1)} · {tier.label}
                        </span>
                      </td>
                      <td data-label="Primary Driver" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                        {(req.ml_risk_drivers || []).slice(0, 1).join(", ") || "Routine profile"}
                      </td>
                      <td data-label="Status">
                        <span className="badge badge-neutral">{req.status}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </RevealSection>

      {run ? (
        <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "var(--space-2)" }}>
          <span>
            Prototype dataset: 20 SCR/ECoR geography sections with deterministically generated synthetic maintenance, crew, equipment, and delay records (seed=42).
          </span>
          <span className="mono">
            Horizon {formatWindow(run.horizon_start_min, run.horizon_end_min)} · {run.approval_status}
          </span>
        </div>
      ) : null}
    </div>
  );
}
