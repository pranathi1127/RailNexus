import React, { useState } from "react";
import { FlashText, RevealSection } from "../components/ui/ScrollFlash";
import {
  IconFail,
  IconFlask,
  IconPass,
  IconReset,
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
import { api } from "../lib/api";
import { formatRelativeDate } from "../lib/format";

function BenchmarkTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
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
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
          <span style={{ color: "var(--color-text-secondary)" }}>{p.name}</span>
          <span className="mono" style={{ fontWeight: 600, color: p.color }}>{p.value}</span>
        </div>
      ))}
    </div>
  );
}

export function ValidationPage({
  latestRun,
  benchmark,
  mlSummary,
  auditLogs,
  onDataChanged,
  onNotify,
}) {
  const [actorName, setActorName] = useState("Chief Controller (BZA)");
  const [actorRole, setActorRole] = useState("Chief Controller");
  const [comment, setComment] = useState("");
  const [deciding, setDeciding] = useState(false);

  const [runningBmk, setRunningBmk] = useState(false);
  const [retraining, setRetraining] = useState(false);

  const checks = latestRun?.validation_summary?.checks || [];

  const handleDecision = async (decision) => {
    if (!latestRun) return;
    if (comment.trim().length < 4) {
      onNotify?.("Enter a concise operational rationale (at least 4 characters).", "error");
      document.getElementById("approval-comment")?.focus();
      return;
    }
    setDeciding(true);
    try {
      await api.decideRun(latestRun.id, {
        actor_name: actorName.trim(),
        actor_role: actorRole.trim(),
        decision,
        comment: comment.trim(),
      });
      setComment("");
      onNotify?.(`Recorded official decision: ${decision} for ${latestRun.id}.`, "success");
      onDataChanged?.();
    } catch (err) {
      onNotify?.(err.message, "error");
    } finally {
      setDeciding(false);
    }
  };

  const handleRunBenchmarks = async () => {
    setRunningBmk(true);
    try {
      await api.runBenchmarks({ scenario_count: 3, horizon_end_min: 420 });
      onNotify?.("Completed live multi-scenario benchmark & ablation experiments.", "success");
      onDataChanged?.();
    } catch (err) {
      onNotify?.(err.message, "error");
    } finally {
      setRunningBmk(false);
    }
  };

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      await api.retrainMl();
      onNotify?.("Retrained ML duration & risk models from latest execution history.", "success");
      onDataChanged?.();
    } catch (err) {
      onNotify?.(err.message, "error");
    } finally {
      setRetraining(false);
    }
  };

  const ablationChart = (benchmark?.ablation || []).map((a) => ({
    name: a.label.replace("Standard CP-SAT ", "").replace(" (Full)", ""),
    "Downtime (min)": a.downtime_min,
    "Scheduled": a.scheduled,
    "Shared Groups": a.shared_blocks,
  }));

  const featChart = (mlSummary?.duration_model?.feature_importances || []).slice(0, 6);

  return (
    <div className="view-enter" style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <RevealSection as="div" className="page-header">
        <div className="page-header-copy">
          <span className="page-code-tag">RNX · VAL-07</span>
          <h1><FlashText text="Validation, Benchmarks & Approval" /></h1>
          <p>
            <FlashText
              text="Safety rule checks, approval sign-off, benchmarks, and ML diagnostics."
              stepMs={16}
            />
          </p>
        </div>
        {latestRun ? (
          <div className="page-actions">
            <span
              className={
                latestRun.validation_passed ? "badge badge-success" : "badge badge-error"
              }
            >
              {latestRun.validation_passed ? "Safety Verified" : "Constraint Issue"}
            </span>
            <span
              className={
                latestRun.approval_status === "Approved"
                  ? "badge badge-success"
                  : latestRun.approval_status === "Revision Requested"
                  ? "badge badge-warning"
                  : "badge badge-info"
              }
            >
              {latestRun.approval_status}
            </span>
          </div>
        ) : null}
      </RevealSection>

      {/* Validation Checklist + Approval Desk */}
      <div className="grid-asymmetric">
        <section className="card card-w3" aria-labelledby="val-checks-heading">
          <div className="card-header">
            <div className="card-title-group">
              <h2 id="val-checks-heading">Hard-Constraint Safety Verification</h2>
              <span className="card-subtitle">
                Independent verifier run on {latestRun?.id || "latest schedule"}
              </span>
            </div>
            <IconShield
              size={18}
              style={{ color: latestRun?.validation_passed ? "var(--color-success)" : "var(--color-error)" }}
            />
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Check</th>
                  <th scope="col">Class</th>
                  <th scope="col">Status</th>
                  <th scope="col">Verification Summary</th>
                </tr>
              </thead>
              <tbody>
                {checks.map((chk) => (
                  <tr key={chk.id}>
                    <th scope="row" style={{ fontFamily: "var(--font-family-sans)", fontSize: "var(--font-size-sm)" }}>
                      {chk.rule}
                    </th>
                    <td style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", whiteSpace: "nowrap" }}>
                      {chk.severity}
                    </td>
                    <td>
                      <span className={chk.passed ? "badge badge-success" : "badge badge-error"}>
                        {chk.passed ? <IconPass size={12} /> : <IconFail size={12} />}
                        {chk.passed ? "Pass" : `${chk.violation_count} Fail`}
                      </span>
                    </td>
                    <td style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                      {chk.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card card-w5" aria-labelledby="approval-heading">
          <div className="card-header">
            <div className="card-title-group">
              <h2 id="approval-heading">Authorized Official Approval</h2>
              <span className="card-subtitle">
                Human railway officials retain final block-granting authority
              </span>
            </div>
          </div>
          <div className="card-body form-stack">
            <div className="form-row">
              <div className="field">
                <label htmlFor="actor-name">Official name</label>
                <input
                  id="actor-name"
                  type="text"
                  className="input"
                  value={actorName}
                  onChange={(e) => setActorName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="actor-role">Role</label>
                <select
                  id="actor-role"
                  className="select"
                  value={actorRole}
                  onChange={(e) => setActorRole(e.target.value)}
                >
                  <option value="Chief Controller">Chief Controller</option>
                  <option value="Sr. DOM (Operating)">Sr. DOM (Operating)</option>
                  <option value="Sr. DEN (Engineering)">Sr. DEN (Engineering)</option>
                  <option value="Sr. DSTE (S&T)">Sr. DSTE (S&amp;T)</option>
                  <option value="Sr. DEE (TRD)">Sr. DEE (TRD)</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="approval-comment">Decision rationale *</label>
              <textarea
                id="approval-comment"
                className="textarea"
                placeholder="Note protection requirements, OHE permit confirmations, or reasons for revision..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={deciding}
                onClick={() => handleDecision("Revision Requested")}
              >
                Request Revision
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={deciding || !latestRun?.validation_passed}
                onClick={() => handleDecision("Approved")}
              >
                <IconPass size={15} />
                <span>Approve Block Plan</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Live Baseline Comparison & Ablation Study */}
      <section className="card card-w6" aria-labelledby="benchmark-heading">
        <div className="card-header">
          <div className="card-title-group">
            <h2 id="benchmark-heading">Experimental Benchmark &amp; Ablation Study</h2>
            <span className="card-subtitle">
              Live measurements on identical multi-delay scenarios, with no fabricated claims.
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleRunBenchmarks}
            disabled={runningBmk}
          >
            <IconFlask size={14} className={runningBmk ? "spin" : ""} />
            <span>{runningBmk ? "Running 3 Scenarios..." : "Run Live Benchmark"}</span>
          </button>
        </div>

        <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
          {benchmark ? (
            <>
              <div className="table-wrapper" tabIndex={0} role="region" aria-label="Baseline comparison table">
                <table className="data-table responsive-stack">
                  <thead>
                    <tr>
                      <th scope="col">Approach</th>
                      <th scope="col">Avg Scheduled</th>
                      <th scope="col">Shared Blocks</th>
                      <th scope="col">Line Downtime</th>
                      <th scope="col">Headway Impact</th>
                      <th scope="col">Crew Util.</th>
                      <th scope="col">Feasible %</th>
                      <th scope="col">Runtime</th>
                    </tr>
                  </thead>
                  <tbody>
                    {benchmark.results.map((r) => (
                      <tr key={r.key}>
                        <th scope="row" style={{ fontFamily: "var(--font-family-sans)", fontSize: "var(--font-size-sm)" }}>
                          {r.label}
                        </th>
                        <td data-label="Avg Scheduled" className="mono">{r.avg_scheduled}</td>
                        <td data-label="Shared Blocks" className="mono">{r.avg_shared_blocks}</td>
                        <td data-label="Line Downtime" className="mono">{r.avg_downtime_min} min</td>
                        <td data-label="Headway Impact" className="mono">{r.avg_train_disruption_min} min</td>
                        <td data-label="Crew Util." className="mono">{r.avg_crew_util_pct}%</td>
                        <td data-label="Feasible %">
                          <span className="badge badge-success">{r.feasible_pct}%</span>
                        </td>
                        <td data-label="Runtime" className="mono">{r.avg_runtime_ms} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid-2">
                <div>
                  <h3 style={{ fontSize: "var(--font-size-sm)", marginBottom: "var(--space-2)" }}>
                    Ablation Study: Line Possession Downtime (min)
                  </h3>
                  <div style={{ width: "100%", height: 240 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={ablationChart} margin={{ top: 8, right: 12, left: -4, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" vertical={false} />
                        <XAxis
                          dataKey="name"
                          tick={{ fill: "var(--color-text-secondary)", fontSize: 11 }}
                          axisLine={{ stroke: "var(--color-border)" }}
                          tickLine={false}
                        />
                        <YAxis tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip content={<BenchmarkTooltip />} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="Downtime (min)" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-2)" }}>
                    <h3 style={{ fontSize: "var(--font-size-sm)" }}>
                      ML Duration Model Feature Importance
                    </h3>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleRetrain}
                      disabled={retraining}
                    >
                      <IconReset size={13} className={retraining ? "spin" : ""} />
                      <span>Retrain</span>
                    </button>
                  </div>
                  <div style={{ width: "100%", height: 240 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={featChart}
                        layout="vertical"
                        margin={{ top: 4, right: 18, left: 10, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" horizontal={false} />
                        <XAxis type="number" unit="%" tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                        <YAxis
                          type="category"
                          dataKey="feature"
                          width={130}
                          tick={{ fill: "var(--color-text-secondary)", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip content={<BenchmarkTooltip />} />
                        <Bar dataKey="importance" name="Importance (%)" fill="var(--color-accent)" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="empty-state">
              <IconFlask size={28} style={{ color: "var(--color-text-muted)" }} />
              <p>Click “Run Live Benchmark” to execute Greedy, Standard CP-SAT, and RAILNEXUS across identical seeded delay scenarios.</p>
            </div>
          )}
        </div>
      </section>

      {/* Immutable Approval Audit Log */}
      <section className="card card-w7" aria-labelledby="audit-heading">
        <div className="card-header">
          <h2 id="audit-heading">Approval &amp; Decision Audit Trail</h2>
        </div>
        <div className="table-wrapper" style={{ maxBlockSize: 320 }}>
          <table className="data-table responsive-stack">
            <thead>
              <tr>
                <th scope="col">Run ID</th>
                <th scope="col">Actor</th>
                <th scope="col">Decision</th>
                <th scope="col">Comment</th>
                <th scope="col">Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {(auditLogs || []).map((log) => (
                <tr key={log.id}>
                  <th scope="row">{log.run_id}</th>
                  <td data-label="Actor" style={{ fontSize: "var(--font-size-xs)" }}>
                    <strong>{log.actor_name}</strong>
                    <div style={{ color: "var(--color-text-muted)" }}>{log.actor_role}</div>
                  </td>
                  <td data-label="Decision">
                    <span
                      className={
                        log.decision === "Approved"
                          ? "badge badge-success"
                          : log.decision === "Revision Requested"
                          ? "badge badge-warning"
                          : "badge badge-neutral"
                      }
                    >
                      {log.decision}
                    </span>
                  </td>
                  <td data-label="Comment" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                    {log.comment}
                  </td>
                  <td data-label="Timestamp" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", whiteSpace: "nowrap" }}>
                    {formatRelativeDate(log.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
