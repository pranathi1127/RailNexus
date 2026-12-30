import { demoFallback } from "./demoFallback";

const CONFIGURED_API_URL = process.env.REACT_APP_API_URL || "";
const API_BASE = CONFIGURED_API_URL || "http://localhost:8000/api";

const isLocalHost =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

// If deployed (non-localhost) without REACT_APP_API_URL configured, serve the bundled
// static snapshot immediately so visitors never hit failed localhost:8000 fetches.
let useStaticMode = !CONFIGURED_API_URL && !isLocalHost && typeof window !== "undefined";
const listeners = new Set();

function setStaticMode(next) {
  if (useStaticMode === next) return;
  useStaticMode = next;
  listeners.forEach((fn) => fn(next));
}

function isNetworkFailure(err) {
  if (!err) return false;
  if (err.name === "AbortError") return true;
  if (err.name === "TypeError") return true;
  return /failed to fetch|networkerror|load failed|network request failed/i.test(
    String(err.message || "")
  );
}

async function request(path, options = {}, fallbackFn = null) {
  if (useStaticMode && fallbackFn) {
    return fallbackFn();
  }

  const url = `${API_BASE}${path}`;
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const method = (options.method || "GET").toUpperCase();
  const timeoutMs = method === "GET" ? 3500 : 30000;
  const timer =
    controller && typeof setTimeout !== "undefined"
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

  try {
    const res = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
      signal: controller ? controller.signal : undefined,
      ...options,
    });
    if (timer) clearTimeout(timer);

    if (!res.ok) {
      let detail = `Request failed (${res.status})`;
      try {
        const data = await res.json();
        if (data && data.detail) {
          detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
        }
      } catch (_) {
        // keep default detail
      }
      throw new Error(detail);
    }

    if (useStaticMode) setStaticMode(false);
    return res.json();
  } catch (err) {
    if (timer) clearTimeout(timer);
    if (fallbackFn && isNetworkFailure(err)) {
      setStaticMode(true);
      return fallbackFn();
    }
    throw err;
  }
}

export const api = {
  isStaticMode: () => useStaticMode,
  onStaticModeChange: (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  retryLiveBackend: async () => {
    if (!CONFIGURED_API_URL && !isLocalHost) {
      return false;
    }
    try {
      const res = await fetch(`${API_BASE}/health`);
      if (res.ok) {
        setStaticMode(false);
        return true;
      }
    } catch (_) {
      // remain in static snapshot mode
    }
    return false;
  },

  health: () => request("/health", {}, () => demoFallback.health()),
  overview: () => request("/overview", {}, () => demoFallback.overview()),
  sections: () => request("/sections", {}, () => demoFallback.sections()),
  trains: (sectionId) =>
    request(
      `/trains${sectionId ? `?section_id=${encodeURIComponent(sectionId)}` : ""}`,
      {},
      () => demoFallback.trains(sectionId)
    ),
  requests: (params = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "" && v !== "ALL") q.set(k, v);
    });
    const qs = q.toString();
    return request(`/requests${qs ? `?${qs}` : ""}`, {}, () => demoFallback.requests(params));
  },
  createRequest: (payload) =>
    request(
      "/requests",
      { method: "POST", body: JSON.stringify(payload) },
      () => demoFallback.createRequest(payload)
    ),
  updateRequest: (id, payload) =>
    request(
      `/requests/${encodeURIComponent(id)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      () => demoFallback.updateRequest(id, payload)
    ),
  completeRequest: (id, payload) =>
    request(
      `/requests/${encodeURIComponent(id)}/complete`,
      { method: "POST", body: JSON.stringify(payload) },
      () => demoFallback.completeRequest(id, payload)
    ),
  resources: () => request("/resources", {}, () => demoFallback.resources()),
  compatibility: () => request("/compatibility", {}, () => demoFallback.compatibility()),
  mlSummary: () => request("/ml/summary", {}, () => demoFallback.mlSummary()),
  retrainMl: () =>
    request("/ml/retrain", { method: "POST" }, () => demoFallback.retrainMl()),
  optimize: (payload) =>
    request(
      "/optimize",
      { method: "POST", body: JSON.stringify(payload) },
      () => demoFallback.optimize(payload)
    ),
  runs: (limit = 15) =>
    request(`/runs?limit=${limit}`, {}, () => demoFallback.runs(limit)),
  latestRun: () => request("/runs/latest", {}, () => demoFallback.latestRun()),
  runDetail: (id) =>
    request(`/runs/${encodeURIComponent(id)}`, {}, () => demoFallback.runDetail(id)),
  decideRun: (id, payload) =>
    request(
      `/runs/${encodeURIComponent(id)}/decision`,
      { method: "POST", body: JSON.stringify(payload) },
      () => demoFallback.decideRun(id, payload)
    ),
  simulate: (payload) =>
    request(
      "/simulate",
      { method: "POST", body: JSON.stringify(payload) },
      () => demoFallback.simulate(payload)
    ),
  disruptions: () => request("/disruptions", {}, () => demoFallback.disruptions()),
  auditLogs: () => request("/audit-logs", {}, () => demoFallback.auditLogs()),
  runBenchmarks: (payload) =>
    request(
      "/benchmarks/run",
      { method: "POST", body: JSON.stringify(payload) },
      () => demoFallback.runBenchmarks(payload)
    ),
  latestBenchmark: () =>
    request("/benchmarks/latest", {}, () => demoFallback.latestBenchmark()),
  resetDataset: () =>
    request("/dataset/reset", { method: "POST" }, () => demoFallback.resetDataset()),
};
