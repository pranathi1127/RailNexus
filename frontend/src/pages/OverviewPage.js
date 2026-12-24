import React from "react";
import {
  IconAlert,
  IconArrowRight,
  IconBolt,
  IconCpu,
  IconLayers,
  IconPass,
  IconPlay,
  IconShield,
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
import { deptBadgeClass, formatWindow, riskTier } from "../lib/format";

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div
      style={{
        background: "var(--color-surface-elevated)",
        border: "1px solid var(--color-border)",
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
  onRunOptimize,
  optimizing,
  onNavigate,
  onOpenNewRequest,
}) {
  const run = overview?.latest_run;
  const counts = overview?.counts || {};
  const mlStats = overview?.ml_summary?.department_execution_stats || [];
  const deptBreakdown = overview?.department_breakdown || {};
  const highRisk = overview?.high_risk_requests || [];
  const trace = run?.agent_trace || [];

  const chartData = mlStats.map((d) => ({
    department: d.department,
    "Avg Planned": d.avg_planned_min,
    "Avg Actual (History)": d.avg_actual_min,
    "ML Predicted Req.": deptBreakdown[d.department]?.avg_predicted_min || d.avg_actual_min,
  }));

  return (
    <div className="view-enter" style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <div className="page-header">
        <div className="page-header-copy">
          <h1>Operations Overview</h1>
          <p>
            Coordinated maintenance planning across Engineering, S&T, and TRD for the Vijayawada–Visakhapatnam prototype corridor.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onNavigate("simulation")}
          >
            Simulate Disruption
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onRunOptimize}
            disabled={optimizing}
          >
            <IconPlay size={14} className={optimizing ? "spin" : ""} />
            <span>{optimizing ? "Running CP-SAT..." : "Run Optimizer"}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip: live from backend database & CP-SAT solver */}
      <section aria-label="Key schedule metrics" className="kpi-grid">
        <article className="kpi-card">
          <div className="kpi-label">
            <span>Tasks Scheduled</span>
            <IconPass size={16} style={{ color: "var(--color-primary)" }} />
          </div>
          <div className="kpi-value">
            {run ? `${run.scheduled_count}/${run.total_requests}` : "--"}
          </div>
          <div className="kpi-foot">
            {run ? (
              <>
                <span className="mono">{run.solver_status}</span>
                <span aria-hidden="true">·</span>
                <span className="mono">{run.runtime_ms} ms</span>
              </>
            ) : (
              "No optimization run yet"
            )}
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-label">
            <span>Shared Blocks</span>
            <IconLayers size={16} style={{ color: "var(--color-dept-eng)" }} />
          </div>
          <div className="kpi-value">{run ? run.shared_block_count : "--"}</div>
          <div className="kpi-foot">
            {run ? (
              <span>
                Net downtime <strong className="mono">{run.total_downtime_min} min</strong>
              </span>
            ) : (
              "Compatible multi-task possessions"
            )}
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-label">
            <span>Headway Disruption</span>
            <IconAlert size={16} style={{ color: "var(--color-accent)" }} />
          </div>
          <div className="kpi-value">{run ? `${run.train_disruption_min}m` : "--"}</div>
          <div className="kpi-foot">
            <span>{counts.trains_delayed ?? 0} delayed train slots in dataset</span>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-label">
            <span>Safety Validation</span>
            <IconShield
              size={16}
              style={{ color: run?.validation_passed ? "var(--color-success)" : "var(--color-error)" }}
            />
          </div>
          <div className="kpi-value">
            {run?.validation_summary
              ? `${run.validation_summary.passed_checks}/${run.validation_summary.total_checks}`
              : "--"}
          </div>
          <div className="kpi-foot">
            <span>
              {run?.validation_passed
                ? "Zero hard constraint violations"
                : `${run?.validation_summary?.total_violations ?? 0} violation(s) flagged`}
            </span>
          </div>
        </article>
      </section>

      {/* Main Analytics Split */}
      <div className="grid-asymmetric">
        <section className="card" aria-labelledby="dept-chart-heading">
          <div className="card-header">
            <div className="card-title-group">
              <h2 id="dept-chart-heading">Planned vs. Actual &amp; ML-Predicted Duration</h2>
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
            <div style={{ width: "100%", height: 270 }}>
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
                  <Bar dataKey="Avg Planned" fill="var(--color-border-strong)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Avg Actual (History)" fill="var(--color-accent)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="ML Predicted Req." fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* Department Summary & Active Plan Context */}
        <section className="card" aria-labelledby="pipeline-heading">
          <div className="card-header">
            <div className="card-title-group">
              <h2 id="pipeline-heading">Six-Agent Orchestration Trace</h2>
              <span className="card-subtitle">
                Deterministic workflow execution for {run ? run.id : "latest run"}
              </span>
            </div>
            <IconCpu size={17} style={{ color: "var(--color-text-muted)" }} />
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
      </div>

      {/* High-Risk Maintenance Requests Table */}
      <section className="card" aria-labelledby="high-risk-heading">
        <div className="card-header">
          <div className="card-title-group">
            <h2 id="high-risk-heading">Highest-Priority Maintenance Requests</h2>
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
                            <span style={{ marginInlineStart: 6, color: "var(--color-warning)" }}>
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
      </section>

      {/* Subtle footer attribution regarding synthetic data transparency */}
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
