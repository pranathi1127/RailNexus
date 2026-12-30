import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppShell, NAV_ITEMS } from "./components/layout/AppShell";
import { useThemeScheme } from "./components/ui/ThemeToggle";
import { ErrorBanner, LoadingState, ToastRegion } from "./components/ui/StateViews";
import { NewRequestDialog } from "./components/sections/NewRequestDialog";
import { HERO_TOTAL_RANGE, OverviewPage } from "./pages/OverviewPage";
import { NetworkMapPage } from "./pages/NetworkMapPage";
import { BlockPlanningPage } from "./pages/BlockPlanningPage";
import { SimulationPage } from "./pages/SimulationPage";
import { ValidationPage } from "./pages/ValidationPage";
import { api } from "./lib/api";
import { revealSound } from "./lib/revealSound";

const VALID_VIEWS = new Set(NAV_ITEMS.map((item) => item.id));
const VIEW_STORAGE_KEY = "rx_active_view";
const scrollStorageKey = (view) => `rx_scroll_${view}`;

function readInitialView() {
  if (typeof window === "undefined") return "overview";
  const hashView = window.location.hash.replace(/^#/, "").trim().toLowerCase();
  if (VALID_VIEWS.has(hashView)) return hashView;
  try {
    const saved = window.sessionStorage.getItem(VIEW_STORAGE_KEY);
    if (saved && VALID_VIEWS.has(saved)) return saved;
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
  return "overview";
}

function readSavedScroll(view) {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.sessionStorage.getItem(scrollStorageKey(view));
    const parsed = raw !== null ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeSavedScroll(view, y) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(scrollStorageKey(view), String(Math.max(0, Math.round(y))));
  } catch {
    // Ignore storage access errors
  }
}

export default function App() {
  const { scheme, setScheme, resolvedDark } = useThemeScheme();
  const [activeView, setActiveView] = useState(readInitialView);
  const [heroJumpKey, setHeroJumpKey] = useState(0);
  const overviewStartScrollRef = useRef(readSavedScroll("overview"));
  const overviewLandRailRef = useRef(false);
  const pendingScrollRestoreRef = useRef(true);

  const [loading, setLoading] = useState(true);
  const [pageLoaded, setPageLoaded] = useState(
    () => typeof document !== "undefined" && document.readyState === "complete"
  );
  const [appReady, setAppReady] = useState(false);
  const [error, setError] = useState("");
  const [optimizing, setOptimizing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [newReqOpen, setNewReqOpen] = useState(false);
  const [staticMode, setStaticMode] = useState(() => api.isStaticMode());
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

  // Persist active section in URL hash + sessionStorage and support Back/Forward
  useEffect(() => {
    if (typeof window === "undefined") return;
    const nav = NAV_ITEMS.find((i) => i.id === activeView);
    document.title = `${nav ? nav.label : "Dashboard"} | RAILNEXUS`;
    const targetHash = `#${activeView}`;
    if (window.location.hash !== targetHash && window.history?.replaceState) {
      window.history.replaceState(null, "", targetHash);
    }
    try {
      window.sessionStorage.setItem(VIEW_STORAGE_KEY, activeView);
    } catch {
      // Ignore storage access errors
    }
  }, [activeView]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onHashChange = () => {
      const hashView = window.location.hash.replace(/^#/, "").trim().toLowerCase();
      if (VALID_VIEWS.has(hashView)) {
        if (hashView === "overview") {
          overviewLandRailRef.current = true;
          overviewStartScrollRef.current = 0;
        }
        setActiveView(hashView);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Track per-section scroll position so refreshes stay right where you left off
  useEffect(() => {
    if (loading || error || typeof window === "undefined") return undefined;
    const onScroll = () => {
      writeSavedScroll(activeView, window.scrollY || window.pageYOffset || 0);
    };
    const onBeforeUnload = () => {
      writeSavedScroll(activeView, window.scrollY || window.pageYOffset || 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [activeView, loading, error]);

  // Restore saved scroll on non-overview tabs after initial data load finishes
  useEffect(() => {
    if (loading || error || !pendingScrollRestoreRef.current) return;
    pendingScrollRestoreRef.current = false;
    if (activeView !== "overview") {
      const savedY = readSavedScroll(activeView);
      if (savedY > 0 && typeof window !== "undefined" && typeof window.scrollTo === "function") {
        window.scrollTo({ top: savedY, behavior: "auto" });
      }
    }
  }, [loading, error, activeView]);

  // Wait for window load + web fonts before arming flashy text reveals
  useEffect(() => {
    let cancelled = false;
    const markLoaded = () => {
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
          if (!cancelled) setPageLoaded(true);
        });
      } else if (!cancelled) {
        setPageLoaded(true);
      }
    };
    if (document.readyState === "complete") {
      markLoaded();
    } else {
      window.addEventListener("load", markLoaded, { once: true });
    }
    // Safety fallback so animations never stall in restricted environments
    const fallbackTimer = setTimeout(() => {
      if (!cancelled) setPageLoaded(true);
    }, 1800);
    return () => {
      cancelled = true;
      window.removeEventListener("load", markLoaded);
      clearTimeout(fallbackTimer);
    };
  }, []);

  useEffect(() => {
    if (!pageLoaded || loading || error) {
      setAppReady(false);
      return undefined;
    }
    const timer = setTimeout(() => setAppReady(true), 120);
    return () => clearTimeout(timer);
  }, [pageLoaded, loading, error]);

  // Unlock Web Audio cleanly on first user gesture (browser autoplay compliance)
  useEffect(() => {
    const unlock = () => revealSound.unlock();
    window.addEventListener("pointerdown", unlock, { once: true, passive: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Global scroll-arrival observer: reveals sections & lines ONE AFTER ANOTHER
  // with slow contrasting flash sweeps and subtle Web Audio micro-flash ticks.
  useEffect(() => {
    if (!appReady) return undefined;
    const targets = Array.from(
      document.querySelectorAll(
        "main .page-header, main .card, main .kpi-card, .app-footer"
      )
    );
    if (!targets.length) return undefined;

    const scheduledTimers = [];
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isHeroBlocking = () => {
      if (activeView !== "overview" || reducedMotion) return false;
      return (window.scrollY || window.pageYOffset || 0) < HERO_TOTAL_RANGE - 40;
    };
    revealSound.setSuppressed(isHeroBlocking());
    const playSafeTick = (idx) => {
      if (isHeroBlocking()) return;
      revealSound.playLineTick(idx);
    };

    const stampLines = (container, baseDelayMs) => {
      if (isHeroBlocking()) return;
      const lines = Array.from(
        container.querySelectorAll(
          ".card-header h2, .card-header h3, .card-subtitle, .kpi-label, .kpi-value, .kpi-foot, .page-header p, tbody tr, .trace-item, .field, .toolbar"
        )
      ).filter((el) => !el.querySelector(".flash-phrase") && !el.closest(".flash-phrase"));

      lines.slice(0, 14).forEach((line, idx) => {
        const delay = baseDelayMs + idx * 140;
        line.classList.add("rx-line");
        line.style.setProperty("--line-delay", `${delay}ms`);
        if (idx < 4) {
          const timer = setTimeout(() => playSafeTick(idx), delay);
          scheduledTimers.push(timer);
        }
      });

      if (!lines.length && !container.classList.contains("hero-console")) {
        const timer = setTimeout(() => playSafeTick(0), baseDelayMs);
        scheduledTimers.push(timer);
      }
    };

    if (typeof IntersectionObserver === "undefined") {
      targets.forEach((el) => {
        el.classList.add("rx-observe", "is-inview");
      });
      return undefined;
    }

    targets.forEach((el) => {
      el.classList.add("rx-observe");
      el.classList.remove("is-inview");
      el.style.removeProperty("--section-delay");
    });

    const revealEligible = (el, batchIdx) => {
      const secDelay = batchIdx * 220;
      el.style.setProperty("--section-delay", `${secDelay}ms`);
      el.classList.add("is-inview");
      stampLines(el, secDelay + 120);
      observer.unobserve(el);
    };

    const pendingWhileHeroActive = new Set();
    const observer = new IntersectionObserver(
      (entries) => {
        let batchIdx = 0;
        entries.forEach((entry) => {
          const el = entry.target;
          if (entry.isIntersecting) {
            if (isHeroBlocking()) {
              // Defer reveals & sound until the user scrolls past the hero/corridor
              pendingWhileHeroActive.add(el);
              return;
            }
            pendingWhileHeroActive.delete(el);
            revealEligible(el, batchIdx);
            batchIdx += 1;
          } else {
            pendingWhileHeroActive.delete(el);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -16px 0px" }
    );

    const onScrollPastHero = () => {
      const blocked = isHeroBlocking();
      revealSound.setSuppressed(blocked);
      if (blocked || !pendingWhileHeroActive.size) return;
      let batchIdx = 0;
      Array.from(pendingWhileHeroActive).forEach((el) => {
        pendingWhileHeroActive.delete(el);
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight && rect.bottom > 0) {
          revealEligible(el, batchIdx);
          batchIdx += 1;
        }
      });
    };

    targets.forEach((el) => observer.observe(el));
    if (activeView === "overview") {
      window.addEventListener("scroll", onScrollPastHero, { passive: true });
    }
    return () => {
      observer.disconnect();
      if (activeView === "overview") {
        window.removeEventListener("scroll", onScrollPastHero);
      }
      scheduledTimers.forEach((t) => clearTimeout(t));
    };
  }, [activeView, appReady, heroJumpKey]);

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

  useEffect(() => api.onStaticModeChange(setStaticMode), []);

  const handleReconnect = useCallback(async () => {
    const ok = await api.retryLiveBackend();
    if (ok) {
      pushToast("Reconnected to live FastAPI backend.", "success");
      await loadAll(false);
    } else {
      pushToast("Live backend still unreachable; continuing with static snapshot.", "info");
    }
  }, [loadAll, pushToast]);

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

  const handleNavigate = useCallback(
    (nextView, options = {}) => {
      if (typeof window !== "undefined") {
        writeSavedScroll(activeView, window.scrollY || window.pageYOffset || 0);
      }
      if (nextView === "overview" && options?.startAtHero) {
        // Clicking the RAILNEXUS engine always returns to the very start (hero section at scrollY = 0)
        // and immediately silences any reveal sound while on the hero screen.
        revealSound.setSuppressed(true);
        overviewLandRailRef.current = false;
        overviewStartScrollRef.current = 0;
        writeSavedScroll("overview", 0);
        if (typeof window !== "undefined" && typeof window.scrollTo === "function") {
          window.scrollTo({ top: 0, behavior: "auto" });
        }
        setHeroJumpKey((k) => k + 1);
      } else if (nextView === "overview") {
        // When returning from another section via the Overview coach, open directly on RAILNEXUS;
        // scrolling upward still brings back CORRIDOR BLOCK CONTROL and the hero anytime.
        overviewLandRailRef.current = true;
        overviewStartScrollRef.current = 0;
      } else if (typeof window !== "undefined" && typeof window.scrollTo === "function") {
        overviewLandRailRef.current = false;
        writeSavedScroll(nextView, 0);
        window.scrollTo({ top: 0, behavior: "auto" });
      }
      setActiveView(nextView);
    },
    [activeView]
  );

  return (
    <AppShell
      activeView={activeView}
      onNavigate={handleNavigate}
      corridorName={overview?.corridor_name}
      themeScheme={scheme}
      onThemeChange={setScheme}
      resolvedDark={resolvedDark}
      onResetDataset={handleResetDataset}
      resetting={resetting}
      appReady={appReady}
    >
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => loadAll(true)} />
      ) : (
        <>
          {staticMode && activeView !== "overview" ? (
            <div className="alert alert-info" role="status" style={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
              <span>
                <strong>Static snapshot mode</strong> · Backend is offline, so you are viewing cached real CP-SAT &amp; ML output. Changes stay in this browser session only.
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleReconnect}>
                Retry Live
              </button>
            </div>
          ) : null}
          {activeView === "overview" ? (
        <OverviewPage
          overview={overview}
          latestRun={latestRun}
          appReady={appReady}
          initialScrollY={overviewStartScrollRef.current}
          landAtRailnexus={overviewLandRailRef.current}
          heroJumpKey={heroJumpKey}
          onRunOptimize={() => handleOptimize(null)}
          optimizing={optimizing}
          onNavigate={handleNavigate}
          onOpenNewRequest={() => setNewReqOpen(true)}
        />
      ) : activeView === "map" ? (
        <NetworkMapPage
          sections={sections}
          resolvedDark={resolvedDark}
          onNavigate={handleNavigate}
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
        </>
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
