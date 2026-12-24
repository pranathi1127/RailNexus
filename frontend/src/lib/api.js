const API_BASE = process.env.REACT_APP_API_URL || "http://localhost:8000/api";

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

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
  return res.json();
}

export const api = {
  health: () => request("/health"),
  overview: () => request("/overview"),
  sections: () => request("/sections"),
  trains: (sectionId) =>
    request(`/trains${sectionId ? `?section_id=${encodeURIComponent(sectionId)}` : ""}`),
  requests: (params = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "" && v !== "ALL") q.set(k, v);
    });
    const qs = q.toString();
    return request(`/requests${qs ? `?${qs}` : ""}`);
  },
  createRequest: (payload) =>
    request("/requests", { method: "POST", body: JSON.stringify(payload) }),
  updateRequest: (id, payload) =>
    request(`/requests/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  completeRequest: (id, payload) =>
    request(`/requests/${encodeURIComponent(id)}/complete`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  resources: () => request("/resources"),
  compatibility: () => request("/compatibility"),
  mlSummary: () => request("/ml/summary"),
  retrainMl: () => request("/ml/retrain", { method: "POST" }),
  optimize: (payload) =>
    request("/optimize", { method: "POST", body: JSON.stringify(payload) }),
  runs: (limit = 15) => request(`/runs?limit=${limit}`),
  latestRun: () => request("/runs/latest"),
  runDetail: (id) => request(`/runs/${encodeURIComponent(id)}`),
  decideRun: (id, payload) =>
    request(`/runs/${encodeURIComponent(id)}/decision`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  simulate: (payload) =>
    request("/simulate", { method: "POST", body: JSON.stringify(payload) }),
  disruptions: () => request("/disruptions"),
  auditLogs: () => request("/audit-logs"),
  runBenchmarks: (payload) =>
    request("/benchmarks/run", { method: "POST", body: JSON.stringify(payload) }),
  latestBenchmark: () => request("/benchmarks/latest"),
  resetDataset: () => request("/dataset/reset", { method: "POST" }),
};
