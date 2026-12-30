import snapshot from "../data/demoSnapshot.json";

const clone = (v) => JSON.parse(JSON.stringify(v));

let state = null;
let demoCounter = 1;

function getState() {
  if (!state) {
    state = clone(snapshot);
  }
  return state;
}

function nowIso() {
  return new Date().toISOString();
}

function pushAudit(decision, entityId, actorName, actorRole, comment) {
  const s = getState();
  if (!s.auditLogs) s.auditLogs = { logs: [] };
  if (!Array.isArray(s.auditLogs.logs)) s.auditLogs.logs = [];
  s.auditLogs.logs.unshift({
    id: `AUD-DEMO-${demoCounter++}`,
    run_id: entityId || s.latestRun?.id || "DEMO",
    actor_name: actorName || "Chief Controller",
    actor_role: actorRole || "Static Preview",
    decision,
    comment,
    created_at: nowIso(),
  });
}

function updateOverviewCounts() {
  const s = getState();
  if (!s.overview) return;
  const reqs = s.requests?.requests || [];
  const pending = reqs.filter((r) => r.status !== "Completed").length;
  s.overview.counts = {
    ...(s.overview.counts || {}),
    requests_total: reqs.length,
    requests_pending: pending,
  };
  s.overview.high_risk_requests = [...reqs]
    .filter((r) => r.status !== "Completed")
    .sort((a, b) => (b.ml_risk_score || 0) - (a.ml_risk_score || 0))
    .slice(0, 8);
  if (s.latestRun) {
    s.overview.latest_run = s.latestRun;
  }
}

export const demoFallback = {
  health: async () => ({ status: "demo_snapshot", database: "static_cache" }),

  overview: async () => {
    updateOverviewCounts();
    return clone(getState().overview);
  },

  sections: async () => clone(getState().sections || { sections: [] }),

  trains: async (sectionId) => {
    const all = getState().trains?.trains || [];
    const filtered = sectionId
      ? all.filter((t) => t.section_id === sectionId)
      : all;
    return { trains: clone(filtered) };
  },

  requests: async (params = {}) => {
    let list = getState().requests?.requests || [];
    if (params.department && params.department !== "ALL") {
      list = list.filter((r) => r.department === params.department);
    }
    if (params.section_id && params.section_id !== "ALL") {
      list = list.filter((r) => r.section_id === params.section_id);
    }
    if (params.status && params.status !== "ALL") {
      list = list.filter((r) => r.status === params.status);
    }
    if (params.search) {
      const q = String(params.search).toLowerCase();
      list = list.filter(
        (r) =>
          (r.id || "").toLowerCase().includes(q) ||
          (r.title || "").toLowerCase().includes(q) ||
          (r.section_id || "").toLowerCase().includes(q) ||
          (r.section_name || "").toLowerCase().includes(q)
      );
    }
    return { requests: clone(list) };
  },

  createRequest: async (payload) => {
    const s = getState();
    const sec = (s.sections?.sections || []).find((x) => x.id === payload.section_id);
    const id = `REQ-DEMO-${String(demoCounter++).padStart(3, "0")}`;
    const sev = Number(payload.defect_severity ?? 0.6);
    const req = {
      id,
      department: payload.department || "ENG",
      title: payload.title || "Scheduled Maintenance",
      task_type: payload.task_type || payload.title || "General Inspection",
      section_id: payload.section_id || "SEC-01",
      section_name: sec ? sec.name : payload.section_id || "Corridor Section",
      location_km: Number(payload.location_km ?? sec?.start_km ?? 430),
      planned_duration_min: Number(payload.planned_duration_min ?? 60),
      predicted_duration_min: Math.round(Number(payload.planned_duration_min ?? 60) * 1.08),
      uncertainty_buffer_min: 10,
      defect_severity: sev,
      asset_age_years: Number(payload.asset_age_years ?? 10),
      days_since_last_maint: Number(payload.days_since_last_maint ?? 45),
      traffic_density_score: sec?.traffic_density_score ?? 0.72,
      deadline_days: Number(payload.deadline_days ?? 3),
      requires_ohe_isolation: Boolean(payload.requires_ohe_isolation),
      required_crew_skill: payload.required_crew_skill || "Track Gang",
      required_equipment: payload.required_equipment || "Inspection Van",
      ml_risk_score: Math.min(99, Math.round(35 + sev * 50)),
      ml_risk_drivers: ["Added locally in static preview mode"],
      status: "Pending",
      notes: payload.notes || "",
    };
    if (!s.requests) s.requests = { requests: [] };
    s.requests.requests.unshift(req);
    updateOverviewCounts();
    pushAudit("Created Request", id, payload.department || "ENG", "Static Preview", `Created ${req.title} on ${req.section_id}.`);
    return clone(req);
  },

  updateRequest: async (id, payload) => {
    const s = getState();
    const list = s.requests?.requests || [];
    const target = list.find((r) => r.id === id);
    if (!target) throw new Error(`Request ${id} not found in snapshot`);
    Object.assign(target, payload);
    updateOverviewCounts();
    return clone(target);
  },

  completeRequest: async (id, payload) => {
    const s = getState();
    const target = (s.requests?.requests || []).find((r) => r.id === id);
    if (!target) throw new Error(`Request ${id} not found in snapshot`);
    target.status = "Completed";
    const actual = Number(payload?.actual_duration_min ?? target.planned_duration_min);
    updateOverviewCounts();
    pushAudit("Completed Block", id, "Field Supervisor", "Static Preview", `Logged actual duration ${actual}m (planned ${target.planned_duration_min}m).`);
    return {
      request: clone(target),
      actual_duration_min: actual,
      message: `Completed ${id}: logged ${actual}m (planned ${target.planned_duration_min}m) in static preview mode.`,
    };
  },

  resources: async () => clone(getState().resources || { crews: [], equipment: [] }),

  compatibility: async () =>
    clone(getState().compatibility || { rules: [], compatible_pairs_count: 0, candidate_groups: [] }),

  mlSummary: async () => clone(getState().mlSummary || getState().overview?.ml_summary || null),

  retrainMl: async () => {
    const sum = clone(getState().mlSummary || getState().overview?.ml_summary || {});
    pushAudit("Model Cached", "ML-MODELS", "System", "Static Preview", "Served cached model metrics (backend offline).");
    return sum;
  },

  optimize: async (payload = {}) => {
    const s = getState();
    const base = clone(s.latestRun || {});
    const id = `RUN-DEMO-${String(demoCounter++).padStart(3, "0")}`;
    base.id = id;
    base.name = payload.name || base.name || "Static Snapshot Schedule";
    base.algorithm = payload.algorithm || base.algorithm || "RAILNEXUS_CPSAT";
    base.solver_status = "STATIC_PREVIEW";
    base.created_at = nowIso();
    s.latestRun = base;
    if (!s.runs) s.runs = { runs: [] };
    if (!Array.isArray(s.runs.runs)) s.runs.runs = [];
    s.runs.runs.unshift(base);
    updateOverviewCounts();
    pushAudit("Schedule Preview", id, "Optimizer", "Static Preview", `Returned cached CP-SAT output (${base.scheduled_count}/${base.total_requests} scheduled).`);
    return clone(base);
  },

  runs: async (limit = 15) => {
    const list = getState().runs?.runs || [];
    return { runs: clone(list.slice(0, limit)) };
  },

  latestRun: async () => clone(getState().latestRun || null),

  runDetail: async (id) => {
    const list = getState().runs?.runs || [];
    return clone(list.find((r) => r.id === id) || getState().latestRun || null);
  },

  decideRun: async (id, payload = {}) => {
    const s = getState();
    if (!s.latestRun) throw new Error("No cached run available");
    const status = payload.decision === "approve" || payload.decision === "Approved" ? "Approved" : "Revision Requested";
    const actor = payload.actor_name || payload.official_name || "Chief Controller";
    const note = payload.comment || payload.rationale || "";
    s.latestRun.approval_status = status;
    s.latestRun.approved_by = actor;
    s.latestRun.decision_rationale = note;
    updateOverviewCounts();
    pushAudit(
      status,
      id,
      actor,
      payload.actor_role || "Chief Controller",
      note || "Recorded in static preview mode."
    );
    return clone(s.latestRun);
  },

  simulate: async (payload = {}) => {
    const s = getState();
    const dType = payload.disruption_type || payload.event_type || "train_delay";
    const delayMin = Number(payload.magnitude_min ?? payload.delay_minutes ?? 45);
    const blocks = (s.latestRun?.blocks || []).filter((b) => b.status === "Scheduled");
    const affected = blocks
      .filter((b) =>
        dType === "overrun"
          ? b.request_id === payload.target_id
          : dType === "equipment_failure"
          ? b.equipment_id === payload.target_id
          : true
      )
      .slice(0, 3);
    const eventId = `DIS-DEMO-${String(demoCounter++).padStart(3, "0")}`;
    const oldDt = Number(s.latestRun?.total_downtime_min ?? 0);
    const shift = Math.min(30, delayMin);
    const taskDiffs = affected.map((b) => ({
      request_id: b.request_id,
      department: b.department,
      section_id: b.section_id,
      change_type: "MOVED",
      old_start_min: b.start_min,
      old_end_min: b.end_min,
      new_start_min: b.start_min + shift,
      new_end_min: b.end_min + shift,
      reason: `Static preview impact estimate for ${dType} (+${delayMin}m). Connect backend for live CP-SAT replanning.`,
    }));
    const event = {
      id: eventId,
      event_id: eventId,
      disruption_type: dType,
      target_id: payload.target_id || "TRAIN-01",
      magnitude_min: delayMin,
      description: payload.description || `Simulated ${dType} (+${delayMin}m) in static preview mode.`,
      base_run_id: s.latestRun?.id || "BASE",
      revised_run_id: `RUN-SIM-${eventId}`,
      diff_summary: {
        kept_count: Math.max(0, blocks.length - taskDiffs.length),
        moved_count: taskDiffs.length,
        reassigned_count: 0,
        old_downtime_min: oldDt,
        new_downtime_min: oldDt + taskDiffs.length * 10,
        simpy_used: false,
      },
      task_diffs: taskDiffs,
      created_at: nowIso(),
    };
    if (!s.disruptions) s.disruptions = { events: [] };
    if (!Array.isArray(s.disruptions.events)) s.disruptions.events = [];
    s.disruptions.events.unshift(event);
    pushAudit("Disruption Sim", eventId, "Simulation Studio", "Static Preview", event.description);
    return clone(event);
  },

  disruptions: async () => clone(getState().disruptions || { events: [] }),

  auditLogs: async () => clone(getState().auditLogs || { logs: [] }),

  runBenchmarks: async () => {
    const bmk = getState().benchmark;
    if (bmk) return clone(bmk);
    return null;
  },

  latestBenchmark: async () => clone(getState().benchmark || null),

  resetDataset: async () => {
    state = clone(snapshot);
    demoCounter = 1;
    pushAudit("Snapshot Reset", "CORRIDOR", "System", "Static Preview", "Restored bundled static prototype snapshot.");
    return { status: "reset_static_snapshot" };
  },
};
