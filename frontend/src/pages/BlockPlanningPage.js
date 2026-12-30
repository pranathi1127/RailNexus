import React, { useMemo, useState } from "react";
import { FlashText, RevealSection } from "../components/ui/ScrollFlash";
import {
  IconBranch,
  IconFail,
  IconLayers,
  IconPass,
  IconPlay,
  IconSearch,
  IconSliders,
  IconUsers,
} from "../components/ui/Icons";
import {
  deptBadgeClass,
  deptClass,
  formatMinToTime,
  formatWindow,
  priorityBadgeClass,
  riskTier,
} from "../lib/format";
import { BlockDetailDialog } from "../components/sections/BlockDetailDialog";

export function BlockPlanningPage({
  sections,
  requests,
  latestRun,
  compatibility,
  resources,
  onOptimize,
  optimizing,
  onOpenNewRequest,
  onDataChanged,
  onNotify,
}) {
  const [activeTab, setActiveTab] = useState("gantt");
  const [selectedBlock, setSelectedBlock] = useState(null);

  // Solver control parameters
  const [showControls, setShowControls] = useState(true);
  const [algorithm, setAlgorithm] = useState("RAILNEXUS_CPSAT");
  const [horizonEnd, setHorizonEnd] = useState(420);
  const [weights, setWeights] = useState({
    w_train_disruption: 10,
    w_downtime: 3,
    w_resource_conflict: 25,
    w_schedule_change: 8,
  });
  const [enableCompat, setEnableCompat] = useState(true);
  const [enableBuffer, setEnableBuffer] = useState(true);
  const [enableMl, setEnableMl] = useState(true);

  // Filters for Requests table
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("risk");

  const blocks = useMemo(() => latestRun?.blocks || [], [latestRun]);
  const hStart = latestRun?.horizon_start_min ?? 0;
  const hEnd = latestRun?.horizon_end_min ?? 420;
  const hSpan = Math.max(60, hEnd - hStart);

  const ticks = useMemo(() => {
    const arr = [];
    const step = hSpan <= 480 ? 60 : 120;
    for (let m = hStart; m <= hEnd; m += step) {
      arr.push(m);
    }
    return arr;
  }, [hStart, hEnd, hSpan]);

  const ganttRows = useMemo(() => {
    const bySec = {};
    blocks
      .filter((b) => b.status === "Scheduled")
      .forEach((b) => {
        if (!bySec[b.section_id]) bySec[b.section_id] = [];
        bySec[b.section_id].push(b);
      });

    return (sections || []).map((sec) => {
      const sBlocks = (bySec[sec.id] || []).sort((a, b) => a.start_min - b.start_min);
      // Simple greedy lane packing so overlapping compatible shared blocks never collide visually!
      const laneEnds = [];
      const positioned = sBlocks.map((blk) => {
        let lane = laneEnds.findIndex((end) => blk.start_min >= end);
        if (lane === -1) {
          lane = laneEnds.length;
          laneEnds.push(blk.end_min);
        } else {
          laneEnds[lane] = blk.end_min;
        }
        return { ...blk, lane };
      });
      return {
        section: sec,
        blocks: positioned,
        laneCount: Math.max(1, laneEnds.length),
      };
    });
  }, [sections, blocks]);

  const filteredRequests = useMemo(() => {
    let list = requests || [];
    if (deptFilter !== "ALL") list = list.filter((r) => r.department === deptFilter);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (r) =>
          r.id.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.section_id.toLowerCase().includes(q) ||
          r.task_type.toLowerCase().includes(q)
      );
    }
    const sorted = [...list];
    if (sortBy === "risk") {
      sorted.sort((a, b) => (b.ml_risk_score || 0) - (a.ml_risk_score || 0));
    } else if (sortBy === "duration") {
      sorted.sort((a, b) => b.planned_duration_min - a.planned_duration_min);
    } else {
      sorted.sort((a, b) => a.id.localeCompare(b.id));
    }
    return sorted;
  }, [requests, deptFilter, query, sortBy]);

  const handleSolve = () => {
    onOptimize({
      name: `${algorithm} (${formatWindow(0, horizonEnd)})`,
      algorithm,
      horizon_start_min: 0,
      horizon_end_min: Number(horizonEnd),
      weights,
      enable_compatibility: enableCompat,
      enable_uncertainty_buffer: enableBuffer,
      enable_ml_priority: enableMl,
      max_requests: 100,
    });
  };

  return (
    <div className="view-enter" style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
      <RevealSection as="div" className="page-header">
        <div className="page-header-copy">
          <span className="page-code-tag">RNX · PLAN-CP</span>
          <h1><FlashText text="Block Planning Workspace" /></h1>
          <p>
            <FlashText
              text="OR-Tools CP-SAT weights, section Gantt chart, and resource allocation."
              stepMs={16}
            />
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onOpenNewRequest}
          >
            + New Request
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            aria-expanded={showControls}
            onClick={() => setShowControls((v) => !v)}
          >
            <IconSliders size={15} />
            <span>{showControls ? "Hide Solver Controls" : "Solver Controls"}</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSolve} disabled={optimizing}>
            <IconPlay size={14} className={optimizing ? "spin" : ""} />
            <span>{optimizing ? "Optimizing..." : "Optimize Schedule"}</span>
          </button>
        </div>
      </RevealSection>

      {/* Solver Parameters Panel */}
      {showControls ? (
        <section className="card card-w5" aria-label="Optimization solver parameters">
          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "var(--space-4)" }}>
              <div className="field">
                <label htmlFor="opt-algo">Algorithm</label>
                <select
                  id="opt-algo"
                  className="select"
                  value={algorithm}
                  onChange={(e) => setAlgorithm(e.target.value)}
                >
                  <option value="RAILNEXUS_CPSAT">RAILNEXUS CP-SAT (Proposed)</option>
                  <option value="STANDARD_CPSAT">Standard CP-SAT (Baseline 2)</option>
                  <option value="GREEDY">Greedy First-Fit (Baseline 1)</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="opt-horizon">Planning Horizon</label>
                <select
                  id="opt-horizon"
                  className="select"
                  value={horizonEnd}
                  onChange={(e) => setHorizonEnd(Number(e.target.value))}
                >
                  <option value={300}>00:00 – 05:00 (5h core night)</option>
                  <option value={420}>00:00 – 07:00 (7h standard)</option>
                  <option value={600}>00:00 – 10:00 (10h extended)</option>
                  <option value={720}>00:00 – 12:00 (12h wide window)</option>
                </select>
              </div>

              <div className="slider-row">
                <div className="slider-label-line">
                  <label htmlFor="w-td">w₁ Train Disruption</label>
                  <span className="mono">{weights.w_train_disruption}</span>
                </div>
                <input
                  id="w-td"
                  type="range"
                  min={1}
                  max={30}
                  value={weights.w_train_disruption}
                  onChange={(e) => setWeights({ ...weights, w_train_disruption: Number(e.target.value) })}
                />
                <div className="slider-label-line" style={{ marginTop: 4 }}>
                  <label htmlFor="w-dt">w₂ Downtime / Co-location</label>
                  <span className="mono">{weights.w_downtime}</span>
                </div>
                <input
                  id="w-dt"
                  type="range"
                  min={1}
                  max={30}
                  value={weights.w_downtime}
                  onChange={(e) => setWeights({ ...weights, w_downtime: Number(e.target.value) })}
                />
              </div>

              <div className="slider-row">
                <div className="slider-label-line">
                  <label htmlFor="w-rc">w₃ Unscheduled / Conflict Penalty</label>
                  <span className="mono">{weights.w_resource_conflict}</span>
                </div>
                <input
                  id="w-rc"
                  type="range"
                  min={5}
                  max={60}
                  value={weights.w_resource_conflict}
                  onChange={(e) => setWeights({ ...weights, w_resource_conflict: Number(e.target.value) })}
                />
                <div className="slider-label-line" style={{ marginTop: 4 }}>
                  <label htmlFor="w-sc">w₄ Stability Penalty</label>
                  <span className="mono">{weights.w_schedule_change}</span>
                </div>
                <input
                  id="w-sc"
                  type="range"
                  min={1}
                  max={30}
                  value={weights.w_schedule_change}
                  onChange={(e) => setWeights({ ...weights, w_schedule_change: Number(e.target.value) })}
                />
              </div>
            </div>

            {algorithm === "RAILNEXUS_CPSAT" ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-5)", paddingTop: "var(--space-2)", borderTop: "1px solid var(--color-border-subtle)" }}>
                <label className="checkbox-row">
                  <input type="checkbox" checked={enableCompat} onChange={(e) => setEnableCompat(e.target.checked)} />
                  <span>Compatibility-aware shared blocks</span>
                </label>
                <label className="checkbox-row">
                  <input type="checkbox" checked={enableBuffer} onChange={(e) => setEnableBuffer(e.target.checked)} />
                  <span>ML uncertainty duration buffer</span>
                </label>
                <label className="checkbox-row">
                  <input type="checkbox" checked={enableMl} onChange={(e) => setEnableMl(e.target.checked)} />
                  <span>ML risk-weighted priority</span>
                </label>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Main Tabbed Workspace */}
      <div className="card card-w4">
        <div className="tablist" role="tablist" aria-label="Block planning views">
          {[
            { id: "gantt", label: "Maintenance Gantt", icon: IconLayers },
            { id: "requests", label: `Requests (${requests?.length || 0})`, icon: IconSearch },
            { id: "compatibility", label: `Compatibility (${compatibility?.candidate_groups?.length || 0} Groups)`, icon: IconBranch },
            { id: "resources", label: "Crews & Equipment", icon: IconUsers },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                className="tab-btn"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: GANTT */}
        {activeTab === "gantt" ? (
          <div role="tabpanel" aria-labelledby="tab-gantt">
            <div className="toolbar">
              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center", fontSize: "var(--font-size-xs)" }}>
                <span className="badge badge-eng">ENG</span>
                <span className="badge badge-snt">S&amp;T</span>
                <span className="badge badge-trd">TRD</span>
                <span className="badge badge-shared">Bottom bar = Shared Block</span>
                <span style={{ color: "var(--color-text-muted)" }}>
                  Hatched = Train movement exclusion zone
                </span>
              </div>
              {latestRun ? (
                <div className="mono" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
                  {latestRun.algorithm} · {latestRun.scheduled_count}/{latestRun.total_requests} placed · {latestRun.shared_block_count} shared · {latestRun.runtime_ms} ms
                </div>
              ) : null}
            </div>

            <div className="gantt-scroll">
              <div className="gantt-grid">
                <div className="gantt-ruler">
                  <div className="gantt-ruler-label">Section</div>
                  <div className="gantt-ruler-ticks">
                    {ticks.map((m) => (
                      <div
                        key={m}
                        className="gantt-tick"
                        style={{ insetInlineStart: `${((m - hStart) / hSpan) * 100}%` }}
                      >
                        {formatMinToTime(m)}
                      </div>
                    ))}
                  </div>
                </div>

                {ganttRows.map(({ section, blocks: rowBlocks, laneCount }) => {
                  const rowHeight = Math.max(56, laneCount * 30 + 18);
                  return (
                    <div
                      key={section.id}
                      className="gantt-row"
                      style={{ minBlockSize: rowHeight }}
                    >
                      <div className="gantt-row-label">
                        <span className="gantt-row-id">{section.id}</span>
                        <span className="gantt-row-name" title={section.name}>
                          {section.name}
                        </span>
                      </div>
                      <div className="gantt-lane" style={{ minBlockSize: rowHeight }}>
                        {/* Train Movement Exclusion Bands */}
                        {section.trains.map((tr) => {
                          const ts = tr.entry_min + tr.scheduled_delay_min;
                          const te = tr.exit_min + tr.scheduled_delay_min;
                          if (te <= hStart || ts >= hEnd) return null;
                          const left = Math.max(0, ((ts - hStart) / hSpan) * 100);
                          const right = Math.min(100, ((te - hStart) / hSpan) * 100);
                          return (
                            <div
                              key={tr.id}
                              className="gantt-train-band"
                              style={{ insetInlineStart: `${left}%`, inlineSize: `${Math.max(0.8, right - left)}%` }}
                              title={`Train ${tr.train_number} ${tr.train_name} (${formatWindow(ts, te)})`}
                            >
                              <span className="gantt-train-label">{tr.train_number}</span>
                            </div>
                          );
                        })}

                        {/* Scheduled Maintenance Blocks */}
                        {rowBlocks.map((blk) => {
                          const left = Math.max(0, ((blk.start_min - hStart) / hSpan) * 100);
                          const width = Math.max(2.2, ((blk.end_min - blk.start_min) / hSpan) * 100);
                          const top = 7 + blk.lane * 30;
                          return (
                            <button
                              key={blk.request_id}
                              type="button"
                              className={`gantt-block-btn dept-${deptClass(blk.department)} ${blk.is_shared_block ? "is-shared" : ""}`}
                              style={{
                                insetInlineStart: `${left}%`,
                                inlineSize: `${width}%`,
                                insetBlockStart: `${top}px`,
                                blockSize: "24px",
                              }}
                              onClick={() => setSelectedBlock(blk)}
                              aria-label={`${blk.request_id} ${blk.department} ${blk.task_type}, ${formatWindow(blk.start_min, blk.end_min)}${blk.is_shared_block ? ", shared block" : ""}`}
                              title={`${blk.request_id} (${blk.department}) ${blk.task_type} · ${formatWindow(blk.start_min, blk.end_min)}`}
                            >
                              <span>{blk.request_id.replace("REQ-", "")}</span>
                              <span>{blk.department}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}

        {/* TAB 2: REQUESTS TABLE */}
        {activeTab === "requests" ? (
          <div role="tabpanel" aria-labelledby="tab-requests">
            <div className="toolbar">
              <div className="toolbar-group">
                <label htmlFor="req-search" className="visually-hidden">
                  Search maintenance requests
                </label>
                <input
                  id="req-search"
                  type="search"
                  className="input"
                  style={{ minInlineSize: 220, minBlockSize: 34, fontSize: "var(--font-size-sm)" }}
                  placeholder="Search ID, section, task..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <label htmlFor="req-dept-filter" className="visually-hidden">
                  Filter by department
                </label>
                <select
                  id="req-dept-filter"
                  className="select"
                  style={{ width: "auto", minBlockSize: 34, fontSize: "var(--font-size-sm)" }}
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                >
                  <option value="ALL">All Departments</option>
                  <option value="ENG">ENG</option>
                  <option value="S&T">S&amp;T</option>
                  <option value="TRD">TRD</option>
                </select>
                <label htmlFor="req-sort" className="visually-hidden">
                  Sort requests
                </label>
                <select
                  id="req-sort"
                  className="select"
                  style={{ width: "auto", minBlockSize: 34, fontSize: "var(--font-size-sm)" }}
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                >
                  <option value="risk">Sort: ML Risk (High first)</option>
                  <option value="duration">Sort: Duration (Long first)</option>
                  <option value="id">Sort: Request ID</option>
                </select>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenNewRequest}>
                + Add Request
              </button>
            </div>
            <div className="table-wrapper" style={{ maxBlockSize: 540 }} tabIndex={0} role="region" aria-label="Maintenance requests table">
              <table className="data-table responsive-stack">
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Dept</th>
                    <th scope="col">Section</th>
                    <th scope="col">Task</th>
                    <th scope="col">Plan / Buffer</th>
                    <th scope="col">Priority</th>
                    <th scope="col">ML Risk</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRequests.map((req) => {
                    const tier = riskTier(req.ml_risk_score || 0);
                    return (
                      <tr key={req.id}>
                        <th scope="row">{req.id}</th>
                        <td data-label="Dept">
                          <span className={deptBadgeClass(req.department)}>{req.department}</span>
                        </td>
                        <td data-label="Section" className="mono" style={{ whiteSpace: "nowrap" }}>
                          {req.section_id} · Km {req.location_km}
                        </td>
                        <td data-label="Task">
                          <div style={{ fontWeight: 500 }}>{req.task_type}</div>
                          <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
                            {req.title}
                          </div>
                        </td>
                        <td data-label="Plan / Buffer" className="mono" style={{ whiteSpace: "nowrap" }}>
                          {req.planned_duration_min}m (+{req.uncertainty_buffer_min}m)
                        </td>
                        <td data-label="Priority">
                          <span className={priorityBadgeClass(req.base_priority)}>{req.base_priority}</span>
                        </td>
                        <td data-label="ML Risk">
                          <span className={tier.cls}>{(req.ml_risk_score || 0).toFixed(1)}</span>
                        </td>
                        <td data-label="Status">
                          <span className={req.status === "Completed" ? "badge badge-success" : "badge badge-neutral"}>
                            {req.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* TAB 3: COMPATIBILITY & DEPENDENCIES */}
        {activeTab === "compatibility" ? (
          <div role="tabpanel" aria-labelledby="tab-compatibility" style={{ padding: "var(--space-5)", display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h2>NetworkX Compatibility Groups &amp; Safety Rules</h2>
                <p style={{ fontSize: "var(--font-size-sm)" }}>
                  Evaluates spatial km separation, OHE power isolation requirements, and precedence DAG acyclicity ({compatibility?.dependency_dag?.is_acyclic ? "DAG verified acyclic" : "Cycle warning"}).
                </p>
              </div>
              <span className="badge badge-shared">
                {compatibility?.compatible_pairs_count || 0} compatible task pairs detected
              </span>
            </div>

            <div className="grid-2">
              <section className="card card-w1" aria-label="Candidate shared possession groups">
                <div className="card-header">
                  <h3>Top Candidate Shared Groups</h3>
                </div>
                <div className="table-wrapper" style={{ maxBlockSize: 380 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Section</th>
                        <th scope="col">Tasks</th>
                        <th scope="col">Depts</th>
                        <th scope="col">Saved</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(compatibility?.candidate_groups || []).slice(0, 12).map((grp, i) => (
                        <tr key={i}>
                          <th scope="row">{grp.section_id}</th>
                          <td className="mono" style={{ fontSize: "var(--font-size-xs)" }}>
                            {grp.request_ids.join(", ")}
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                              {grp.departments.map((d) => (
                                <span key={d} className={deptBadgeClass(d)}>{d}</span>
                              ))}
                            </div>
                          </td>
                          <td className="mono" style={{ color: "var(--color-success)", fontWeight: 600 }}>
                            -{grp.estimated_savings_min}m
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="card card-w6" aria-label="Domain compatibility rule matrix">
                <div className="card-header">
                  <h3>Approved Compatibility Rule Matrix</h3>
                </div>
                <div className="table-wrapper" style={{ maxBlockSize: 380 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Rule</th>
                        <th scope="col">Pair</th>
                        <th scope="col">Status</th>
                        <th scope="col">Min Sep.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(compatibility?.rules || []).map((rule) => (
                        <tr key={rule.id} title={rule.condition_note}>
                          <th scope="row">{rule.id}</th>
                          <td style={{ fontSize: "var(--font-size-xs)" }}>
                            <strong>{rule.dept_a}</strong> {rule.task_type_a}
                            <div style={{ color: "var(--color-text-muted)" }}>
                              + <strong>{rule.dept_b}</strong> {rule.task_type_b}
                            </div>
                          </td>
                          <td>
                            <span className={rule.compatible ? "badge badge-success" : "badge badge-error"}>
                              {rule.compatible ? (
                                <IconPass size={12} />
                              ) : (
                                <IconFail size={12} />
                              )}
                              {rule.compatible ? "Allowed" : "Separate"}
                            </span>
                          </td>
                          <td className="mono">{rule.min_separation_km} km</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        ) : null}

        {/* TAB 4: CREWS & EQUIPMENT */}
        {activeTab === "resources" ? (
          <div role="tabpanel" aria-labelledby="tab-resources" style={{ padding: "var(--space-5)", display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
            <div className="grid-2">
              <section className="card card-w2">
                <div className="card-header">
                  <h3>Maintenance Crews ({resources?.crews?.length || 0})</h3>
                </div>
                <div className="table-wrapper" style={{ maxBlockSize: 440 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Crew</th>
                        <th scope="col">Dept</th>
                        <th scope="col">Base</th>
                        <th scope="col">Jobs</th>
                        <th scope="col">Utilization</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(resources?.crews || []).map((c) => (
                        <tr key={c.id}>
                          <th scope="row">
                            {c.id}
                            <div style={{ fontFamily: "var(--font-family-sans)", fontWeight: 400, color: "var(--color-text-muted)" }}>
                              {c.ohe_certified ? "OHE Cert." : c.skills[0]}
                            </div>
                          </th>
                          <td><span className={deptBadgeClass(c.department)}>{c.department}</span></td>
                          <td style={{ fontSize: "var(--font-size-xs)" }}>{c.base_station.split(" (")[0]}</td>
                          <td className="mono">{c.assigned_count}</td>
                          <td style={{ minWidth: 110 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <div className="meter" aria-hidden="true">
                                <div className="meter-fill" style={{ inlineSize: `${c.utilization_pct}%` }} />
                              </div>
                              <span className="mono" style={{ fontSize: "var(--font-size-xs)" }}>
                                {c.utilization_pct}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="card card-w3">
                <div className="card-header">
                  <h3>Specialized Equipment ({resources?.equipment?.length || 0})</h3>
                </div>
                <div className="table-wrapper" style={{ maxBlockSize: 440 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Unit</th>
                        <th scope="col">Type</th>
                        <th scope="col">Jobs</th>
                        <th scope="col">Utilization</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(resources?.equipment || []).map((eq) => (
                        <tr key={eq.id}>
                          <th scope="row">
                            {eq.id}
                            <div style={{ fontFamily: "var(--font-family-sans)", fontWeight: 400, color: "var(--color-text-muted)" }}>
                              {eq.name}
                            </div>
                          </th>
                          <td style={{ fontSize: "var(--font-size-xs)" }}>{eq.equipment_type}</td>
                          <td className="mono">{eq.assigned_count}</td>
                          <td style={{ minWidth: 110 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <div className="meter" aria-hidden="true">
                                <div className="meter-fill" style={{ inlineSize: `${eq.utilization_pct}%` }} />
                              </div>
                              <span className="mono" style={{ fontSize: "var(--font-size-xs)" }}>
                                {eq.utilization_pct}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </div>
        ) : null}
      </div>

      <BlockDetailDialog
        block={selectedBlock}
        onClose={() => setSelectedBlock(null)}
        onCompleted={onDataChanged}
        onNotify={onNotify}
      />
    </div>
  );
}
