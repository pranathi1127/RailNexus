import React, { useEffect, useMemo, useState } from "react";
import { FlashText, RevealSection } from "../components/ui/ScrollFlash";
import {
  IconAlert,
  IconArrowRight,
  IconClock,
  IconPass,
  IconPlay,
  IconPulse,
  IconShield,
} from "../components/ui/Icons";
import { api } from "../lib/api";
import { deptBadgeClass, formatRelativeDate, formatWindow } from "../lib/format";

function changeBadge(type) {
  switch (type) {
    case "Deferred":
      return "badge badge-error";
    case "Rescheduled":
      return "badge badge-warning";
    case "Reassigned":
      return "badge badge-info";
    case "Scheduled":
      return "badge badge-success";
    default:
      return "badge badge-neutral";
  }
}

export function SimulationPage({
  trains,
  resources,
  latestRun,
  disruptions,
  onSimulated,
  onNotify,
}) {
  const [disruptionType, setDisruptionType] = useState("train_delay");
  const [targetId, setTargetId] = useState("");
  const [magnitude, setMagnitude] = useState(60);
  const [stabilityWeight, setStabilityWeight] = useState(14);
  const [description, setDescription] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const scheduledBlocks = useMemo(
    () => (latestRun?.blocks || []).filter((b) => b.status === "Scheduled"),
    [latestRun]
  );

  const targetOptions = useMemo(() => {
    if (disruptionType === "train_delay") {
      return (trains || []).map((t) => ({
        id: t.id,
        label: `Train ${t.train_number} ${t.train_name} · ${t.section_id} (${formatWindow(t.entry_min, t.exit_min)})`,
      }));
    }
    if (disruptionType === "overrun") {
      return scheduledBlocks.map((b) => ({
        id: b.request_id,
        label: `${b.request_id} ${b.department} ${b.task_type} · ${b.section_id} (${formatWindow(b.start_min, b.end_min)})`,
      }));
    }
    if (disruptionType === "crew_unavailable") {
      return (resources?.crews || []).map((c) => ({
        id: c.id,
        label: `${c.id} ${c.name} (${c.assigned_count} assigned)`,
      }));
    }
    return (resources?.equipment || []).map((e) => ({
      id: e.id,
      label: `${e.id} ${e.name} (${e.assigned_count} assigned)`,
    }));
  }, [disruptionType, trains, scheduledBlocks, resources]);

  useEffect(() => {
    if (targetOptions.length && !targetOptions.some((o) => o.id === targetId)) {
      setTargetId(targetOptions[0].id);
    }
  }, [targetOptions, targetId]);

  const applyPreset = (type, preferredTarget, mag, desc) => {
    setDisruptionType(type);
    setMagnitude(mag);
    setDescription(desc);
    setTimeout(() => {
      if (preferredTarget) setTargetId(preferredTarget);
    }, 0);
  };

  const handleSimulate = async (e) => {
    e.preventDefault();
    if (!targetId) {
      setError("Select a target asset, train, or task before running the simulation.");
      return;
    }
    setRunning(true);
    setError("");
    try {
      const res = await api.simulate({
        base_run_id: latestRun?.id,
        disruption_type: disruptionType,
        target_id: targetId,
        magnitude_min: Number(magnitude),
        description: description.trim() || undefined,
        w_schedule_change: Number(stabilityWeight),
      });
      setResult(res);
      onNotify?.(
        `Revised schedule ${res.revised_run_id} generated: ${res.diff_summary.kept_count} kept, ${res.diff_summary.moved_count} rescheduled.`,
        "success"
      );
      onSimulated?.();
    } catch (err) {
      setError(err.message);
      onNotify?.(err.message, "error");
    } finally {
      setRunning(false);
    }
  };

  const activeResult = result || (disruptions && disruptions.length ? {
    event_id: disruptions[0].id,
    base_run_id: disruptions[0].base_run_id,
    revised_run_id: disruptions[0].revised_run_id,
    description: disruptions[0].description,
    diff_summary: disruptions[0].diff_summary,
    task_diffs: disruptions[0].task_diffs,
  } : null);

  return (
    <div className="view-enter" style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <RevealSection as="div" className="page-header">
        <div className="page-header-copy">
          <span className="page-code-tag">RNX · SIM-04</span>
          <h1><FlashText text="Disruption Simulation Studio" /></h1>
          <p>
            <FlashText
              text="Test delays, overruns, or outages with warm-start CP-SAT replanning."
              stepMs={16}
            />
          </p>
        </div>
        {latestRun ? (
          <div className="page-actions">
            <span className="badge badge-neutral mono">Base Plan: {latestRun.id}</span>
          </div>
        ) : null}
      </RevealSection>

      {/* Quick Scenarios */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center" }}>
        <span style={{ fontSize: "var(--font-size-xs)", fontWeight: 600, color: "var(--color-text-muted)", textTransform: "uppercase", letterSpacing: "var(--letter-spacing-wide)" }}>
          Presets:
        </span>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() =>
            applyPreset(
              "train_delay",
              trains?.[0]?.id,
              60,
              "Express train delayed +60 min entering Vijayawada corridor lead."
            )
          }
        >
          Delayed Express (+60m)
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() =>
            applyPreset(
              "overrun",
              scheduledBlocks?.[0]?.request_id,
              45,
              "Field work overrun of +45 min due to seized track fastenings."
            )
          }
        >
          Maintenance Overrun (+45m)
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() =>
            applyPreset(
              "equipment_fault",
              resources?.equipment?.[0]?.id,
              0,
              "Hydraulic fault took tamping machine out of service for shift."
            )
          }
        >
          Tamping Machine Fault
        </button>
      </div>

      <div className="grid-sim">
        {/* Scenario Form */}
        <section className="card card-w5" aria-labelledby="sim-form-title">
          <div className="card-header">
            <h2 id="sim-form-title">Configure Disruption</h2>
            <IconPulse size={17} style={{ color: "var(--color-accent)" }} />
          </div>
          <div className="card-body">
            <form className="form-stack" onSubmit={handleSimulate}>
              {error ? (
                <div className="alert alert-error" role="alert">
                  <IconAlert size={16} />
                  <span>{error}</span>
                </div>
              ) : null}

              <fieldset className="fieldset">
                <legend>Disruption Type</legend>
                <div className="radio-grid">
                  {[
                    { id: "train_delay", label: "Train Delay" },
                    { id: "overrun", label: "Task Overrun" },
                    { id: "crew_unavailable", label: "Crew Outage" },
                    { id: "equipment_fault", label: "Equip. Fault" },
                  ].map((opt) => (
                    <label key={opt.id} className="radio-option">
                      <input
                        type="radio"
                        name="disruptionType"
                        value={opt.id}
                        checked={disruptionType === opt.id}
                        onChange={() => setDisruptionType(opt.id)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="field">
                <label htmlFor="sim-target">Target entity</label>
                <select
                  id="sim-target"
                  className="select"
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  required
                >
                  {targetOptions.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              {disruptionType === "train_delay" || disruptionType === "overrun" ? (
                <div className="slider-row">
                  <div className="slider-label-line">
                    <label htmlFor="sim-mag">
                      {disruptionType === "train_delay" ? "Delay magnitude" : "Overrun duration"}
                    </label>
                    <span className="mono" style={{ fontWeight: 600 }}>+{magnitude} min</span>
                  </div>
                  <input
                    id="sim-mag"
                    type="range"
                    min={15}
                    max={150}
                    step={5}
                    value={magnitude}
                    onChange={(e) => setMagnitude(Number(e.target.value))}
                  />
                </div>
              ) : null}

              <div className="slider-row">
                <div className="slider-label-line">
                  <label htmlFor="sim-stab">Stability penalty (w₄)</label>
                  <span className="mono" style={{ fontWeight: 600 }}>{stabilityWeight}</span>
                </div>
                <input
                  id="sim-stab"
                  type="range"
                  min={2}
                  max={40}
                  step={2}
                  value={stabilityWeight}
                  onChange={(e) => setStabilityWeight(Number(e.target.value))}
                />
                <span className="field-hint">
                  Higher w₄ strongly keeps unaffected tasks in their original time slot and crew.
                </span>
              </div>

              <div className="field">
                <label htmlFor="sim-desc">Scenario note (optional)</label>
                <textarea
                  id="sim-desc"
                  className="textarea"
                  placeholder="Describe the operational trigger..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-accent" disabled={running}>
                <IconPlay size={14} className={running ? "spin" : ""} />
                <span>{running ? "Simulating & Replanning..." : "Simulate & Replan"}</span>
              </button>
            </form>
          </div>
        </section>

        {/* Original vs Revised Diff */}
        <section className="card card-w8" aria-labelledby="diff-heading">
          <div className="card-header">
            <div className="card-title-group">
              <h2 id="diff-heading">Original vs. Revised Schedule Comparison</h2>
              {activeResult ? (
                <span className="card-subtitle mono">
                  {activeResult.base_run_id} → {activeResult.revised_run_id} ({activeResult.event_id})
                </span>
              ) : (
                <span className="card-subtitle">Run a scenario to inspect adaptive replanning diffs</span>
              )}
            </div>
            {activeResult?.validation ? (
              <span className={activeResult.validation.all_passed ? "badge badge-success" : "badge badge-error"}>
                <IconShield size={13} />
                {activeResult.validation.all_passed ? "Verified Safe" : "Check Violations"}
              </span>
            ) : null}
          </div>

          {activeResult ? (
            <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <div className="alert alert-info">
                <IconPass size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Disruption event:</strong> {activeResult.description}
                  {activeResult.diff_summary?.simpy_used ? (
                    <span className="mono" style={{ display: "block", fontSize: "var(--font-size-xs)", marginTop: 2 }}>
                      Discrete-event propagation logged via SimPy.
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="kpi-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
                <div className="kpi-card" style={{ padding: "var(--space-3)" }}>
                  <div className="kpi-label">Kept Unchanged</div>
                  <div className="kpi-value" style={{ fontSize: "var(--font-size-2xl)", color: "var(--color-success)" }}>
                    {activeResult.diff_summary?.kept_count ?? 0}
                  </div>
                </div>
                <div className="kpi-card" style={{ padding: "var(--space-3)" }}>
                  <div className="kpi-label">Rescheduled</div>
                  <div className="kpi-value" style={{ fontSize: "var(--font-size-2xl)", color: "var(--color-warning)" }}>
                    {activeResult.diff_summary?.moved_count ?? 0}
                  </div>
                </div>
                <div className="kpi-card" style={{ padding: "var(--space-3)" }}>
                  <div className="kpi-label">Reassigned</div>
                  <div className="kpi-value" style={{ fontSize: "var(--font-size-2xl)", color: "var(--color-info)" }}>
                    {activeResult.diff_summary?.reassigned_count ?? 0}
                  </div>
                </div>
                <div className="kpi-card" style={{ padding: "var(--space-3)" }}>
                  <div className="kpi-label">Downtime Δ</div>
                  <div className="kpi-value" style={{ fontSize: "var(--font-size-xl)" }}>
                    {(activeResult.diff_summary?.new_downtime_min ?? 0) -
                      (activeResult.diff_summary?.old_downtime_min ?? 0) >=
                    0
                      ? `+${(activeResult.diff_summary?.new_downtime_min ?? 0) - (activeResult.diff_summary?.old_downtime_min ?? 0)}m`
                      : `${(activeResult.diff_summary?.new_downtime_min ?? 0) - (activeResult.diff_summary?.old_downtime_min ?? 0)}m`}
                  </div>
                </div>
              </div>

              <div className="table-wrapper" style={{ maxBlockSize: 420 }} tabIndex={0} role="region" aria-label="Task level schedule changes">
                <table className="data-table responsive-stack">
                  <thead>
                    <tr>
                      <th scope="col">Task</th>
                      <th scope="col">Dept</th>
                      <th scope="col">Change</th>
                      <th scope="col">Original → Revised</th>
                      <th scope="col">Explanation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(activeResult.task_diffs || []).slice(0, 35).map((d) => (
                      <tr key={d.request_id}>
                        <th scope="row">
                          {d.request_id}
                          <div style={{ fontWeight: 400, color: "var(--color-text-muted)" }}>{d.section_id}</div>
                        </th>
                        <td data-label="Dept">
                          <span className={deptBadgeClass(d.department)}>{d.department}</span>
                        </td>
                        <td data-label="Change">
                          <span className={changeBadge(d.change_type)}>{d.change_type}</span>
                        </td>
                        <td data-label="Original → Revised" className="mono" style={{ whiteSpace: "nowrap", fontSize: "var(--font-size-xs)" }}>
                          <span>{formatWindow(d.old_start_min, d.old_end_min)}</span>
                          <IconArrowRight size={12} style={{ marginInline: 4, verticalAlign: "-2px" }} />
                          <strong>{formatWindow(d.new_start_min, d.new_end_min)}</strong>
                        </td>
                        <td data-label="Explanation" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                          {d.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <IconPulse size={28} style={{ color: "var(--color-text-muted)" }} />
              <p>Select a scenario on the left and run Simulate &amp; Replan to compare schedules side by side.</p>
            </div>
          )}
        </section>
      </div>

      {/* Simulation History */}
      {disruptions && disruptions.length > 0 ? (
        <section className="card card-w1" aria-labelledby="sim-history-heading">
          <div className="card-header">
            <h2 id="sim-history-heading">
              <IconClock size={16} style={{ verticalAlign: "-2px", marginRight: 6 }} />
              Recent Disruption Runs
            </h2>
          </div>
          <div className="table-wrapper">
            <table className="data-table responsive-stack">
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  <th scope="col">Type</th>
                  <th scope="col">Target</th>
                  <th scope="col">Impact Summary</th>
                  <th scope="col">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {disruptions.map((ev) => (
                  <tr
                    key={ev.id}
                    className="is-clickable"
                    onClick={() =>
                      setResult({
                        event_id: ev.id,
                        base_run_id: ev.base_run_id,
                        revised_run_id: ev.revised_run_id,
                        description: ev.description,
                        diff_summary: ev.diff_summary,
                        task_diffs: ev.task_diffs,
                      })
                    }
                  >
                    <th scope="row">{ev.id}</th>
                    <td data-label="Type">
                      <span className="badge badge-warning">{ev.disruption_type.replace("_", " ")}</span>
                    </td>
                    <td data-label="Target" style={{ fontSize: "var(--font-size-xs)" }}>
                      {ev.target_label}
                    </td>
                    <td data-label="Impact Summary" className="mono" style={{ fontSize: "var(--font-size-xs)" }}>
                      {ev.diff_summary?.kept_count ?? 0} kept · {ev.diff_summary?.moved_count ?? 0} moved ·{" "}
                      {ev.diff_summary?.deferred_new_count ?? 0} deferred
                    </td>
                    <td data-label="Timestamp" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                      {formatRelativeDate(ev.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
