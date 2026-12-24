import React, { useCallback, useEffect, useState } from "react";
import { AppShell, NAV_ITEMS } from "./components/layout/AppShell";
import { useThemeScheme } from "./components/ui/ThemeToggle";
import { ErrorBanner, LoadingState, ToastRegion } from "./components/ui/StateViews";
import { NewRequestDialog } from "./components/sections/NewRequestDialog";
import { OverviewPage } from "./pages/OverviewPage";
import { NetworkMapPage } from "./pages/NetworkMapPage";
import { BlockPlanningPage } from "./pages/BlockPlanningPage";
import { SimulationPage } from "./pages/SimulationPage";
import { ValidationPage } from "./pages/ValidationPage";
import { api } from "./lib/api";

export default function App() {
  const { scheme, setScheme, resolvedDark } = useThemeScheme();
  const [activeView, setActiveView] = useState("overview");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [optimizing, setOptimizing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [newReqOpen, setNewReqOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const [overview, setOverview] = useState(null);
  const [sections, setSections] = useState([]);
  const [trains, setTrains] = useState([]);
  const [requests, setRequests] = useState([]);
  const [latestRun, setLatestRun] = useState(null);
  const [compatibility, setCompatibility] = useState(null);
  const [resources, setResources] = useState(null);
  const [disruptions, setDisruptions] = useState([]);
  const [benchmark, setBenchmark] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);

  const pushToast = useCallback((message, type = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Update document title dynamically per SPA view (accessibility best practice)
  useEffect(() => {
    const nav = NAV_ITEMS.find((i) => i.id === activeView);
    document.title = `${nav ? nav.label : "Dashboard"} | RAILNEXUS`;
  }, [activeView]);

  const loadAll = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError("");
    try {
      const [ov, sec, tr, rq, run, comp, res, dis, bmk, logs] = await Promise.all([
        api.overview(),
        api.sections(),
        api.trains(),
        api.requests(),
        api.latestRun().catch(() => null),
        api.compatibility(),
        api.resources(),
        api.disruptions(),
        api.latestBenchmark().catch(() => null),
        api.auditLogs(),
      ]);
      setOverview(ov);
      setSections(sec.sections || []);
      setTrains(tr.trains || []);
      setRequests(rq.requests || []);
      setLatestRun(run);
      setCompatibility(comp);
      setResources(res);
      setDisruptions(dis.events || []);
      setBenchmark(bmk);
      setAuditLogs(logs.logs || []);
    } catch (err) {
      setError(
        `${err.message}. Ensure the RAILNEXUS FastAPI server is running on port 8000.`
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll(true);
  }, [loadAll]);

  const handleOptimize = async (payload) => {
    setOptimizing(true);
    try {
      const runPayload = payload || {
        name: "Corridor CP-SAT Run",
        algorithm: "RAILNEXUS_CPSAT",
        horizon_start_min: 0,
        horizon_end_min: 420,
        weights: {
          w_train_disruption: 10,
          w_downtime: 3,
          w_resource_conflict: 25,
          w_schedule_change: 8,
        },
        enable_compatibility: true,
        enable_uncertainty_buffer: true,
        enable_ml_priority: true,
        max_requests: 100,
      };
      const newRun = await api.optimize(runPayload);
      pushToast(
        `${newRun.algorithm} completed (${newRun.solver_status}): ${newRun.scheduled_count}/${newRun.total_requests} scheduled, ${newRun.shared_block_count} shared block group(s).`,
        "success"
      );
      await loadAll(false);
    } catch (err) {
      pushToast(err.message, "error");
    } finally {
      setOptimizing(false);
    }
  };

  const handleResetDataset = async () => {
    setResetting(true);
    try {
      await api.resetDataset();
      pushToast("Reset prototype dataset (20 sections, 100 requests) and recomputed baseline plan.", "success");
      await loadAll(false);
    } catch (err) {
      pushToast(err.message, "error");
    } finally {
      setResetting(false);
    }
  };

  return (
    <AppShell
      activeView={activeView}
      onNavigate={setActiveView}
      corridorName={overview?.corridor_name}
      latestRun={latestRun}
      themeScheme={scheme}
      onThemeChange={setScheme}
      onOpenNewRequest={() => setNewReqOpen(true)}
      onResetDataset={handleResetDataset}
      resetting={resetting}
    >
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => loadAll(true)} />
      ) : activeView === "overview" ? (
        <OverviewPage
          overview={overview}
          onRunOptimize={() => handleOptimize(null)}
          optimizing={optimizing}
          onNavigate={setActiveView}
          onOpenNewRequest={() => setNewReqOpen(true)}
        />
      ) : activeView === "map" ? (
        <NetworkMapPage
          sections={sections}
          resolvedDark={resolvedDark}
          onNavigate={setActiveView}
        />
      ) : activeView === "planning" ? (
        <BlockPlanningPage
          sections={sections}
          requests={requests}
          latestRun={latestRun}
          compatibility={compatibility}
          resources={resources}
          onOptimize={handleOptimize}
          optimizing={optimizing}
          onOpenNewRequest={() => setNewReqOpen(true)}
          onDataChanged={() => loadAll(false)}
          onNotify={pushToast}
        />
      ) : activeView === "simulation" ? (
        <SimulationPage
          trains={trains}
          resources={resources}
          latestRun={latestRun}
          disruptions={disruptions}
          onSimulated={() => loadAll(false)}
          onNotify={pushToast}
        />
      ) : (
        <ValidationPage
          latestRun={latestRun}
          benchmark={benchmark}
          mlSummary={overview?.ml_summary}
          auditLogs={auditLogs}
          onDataChanged={() => loadAll(false)}
          onNotify={pushToast}
        />
      )}

      <NewRequestDialog
        open={newReqOpen}
        onClose={() => setNewReqOpen(false)}
        sections={sections}
        onCreated={() => loadAll(false)}
        onNotify={pushToast}
      />

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </AppShell>
  );
}
