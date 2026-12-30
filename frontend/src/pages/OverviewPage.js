import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  BrandLogo,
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

export const HERO_SCROLL_RANGE = 380;
const HERO_DEPART_RANGE = 640;
const HERO_TOTAL_RANGE = HERO_SCROLL_RANGE + HERO_DEPART_RANGE;

// C1-continuous flow curve: zero sluggish launch, brisk mid-glide, and a decisive
// settle (slope stays >= 0.55 at p=1 so the ending never stalls or creeps).
const easeFlow = (t) => 0.55 * t + 0.45 * (t * t * (3 - 2 * t));
const rangeProgress = (val, start, end) =>
  Math.max(0, Math.min(1, (val - start) / Math.max(0.0001, end - start)));
const smoothstep = (val, start, end) => {
  const x = rangeProgress(val, start, end);
  return x * x * (3 - 2 * x);
};

export function OverviewPage({
  overview,
  latestRun,
  appReady = false,
  initialScrollY = 0,
  landAtRailnexus = false,
  onRunOptimize,
  optimizing,
  onNavigate,
  onOpenNewRequest,
}) {
  const slotRef = useRef(null);
  const bgStageRef = useRef(null);
  const bgBoxRef = useRef(null);
  const bgBorderRef = useRef(null);
  const slotTrainRef = useRef(null);
  const captionRef = useRef(null);
  const consoleBgRef = useRef(null);
  const heroGridRef = useRef(null);
  const heroDividerRef = useRef(null);
  const lowerBodyRef = useRef(null);
  const morphBgLayerRef = useRef(null);
  const morphTrainLayerRef = useRef(null);
  const morphBgRef = useRef(null);
  const morphGroundTextRef = useRef(null);
  const morphTrainRef = useRef(null);
  const backdropRef = useRef(null);
  const hudRef = useRef(null);
  const consoleRef = useRef(null);
  const metaBarRef = useRef(null);

  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const useMorphIntro = !reducedMotion;
  const initialP = landAtRailnexus
    ? 1
    : Math.max(0, Math.min(1, (initialScrollY || 0) / HERO_SCROLL_RANGE));

  // Stall-free 60/120fps GPU flow morph (useLayoutEffect avoids any 1-frame hero flash
  // when returning from another tab or refreshing while scrolled into Overview):
  useLayoutEffect(() => {
    if (typeof window === "undefined") return undefined;

    if (!landAtRailnexus && initialScrollY > 0 && typeof window.scrollTo === "function") {
      window.scrollTo({ top: initialScrollY, behavior: "auto" });
    }

    if (!useMorphIntro) {
      const nav = typeof document !== "undefined" ? document.querySelector(".site-navbar") : null;
      if (nav) {
        nav.style.opacity = "";
        nav.style.transform = "";
        nav.style.pointerEvents = "";
      }
      if (consoleRef.current) consoleRef.current.style.opacity = "1";
      if (slotRef.current) slotRef.current.style.opacity = "1";
      if (bgBoxRef.current) bgBoxRef.current.style.opacity = "1";
      if (bgBorderRef.current) bgBorderRef.current.style.opacity = "1";
      if (captionRef.current) {
        captionRef.current.style.opacity = "1";
        captionRef.current.style.transform = "";
      }
      return undefined;
    }

    let rafId = null;
    const startY = landAtRailnexus
      ? HERO_TOTAL_RANGE
      : initialScrollY > 0
      ? initialScrollY
      : window.scrollY || 0;
    let currentY = Math.max(0, Math.min(HERO_TOTAL_RANGE, startY));
    let targetY = currentY;
    const navbarEl = document.querySelector(".site-navbar");

    const updateNavbar = (animPos = currentY) => {
      if (!navbarEl) return;
      const heroGridEl = heroGridRef.current;
      if (!heroGridEl) {
        navbarEl.style.opacity = "1";
        navbarEl.style.transform = "translate3d(0, 0, 0)";
        navbarEl.style.pointerEvents = "auto";
        return;
      }
      const rawScrollY = window.scrollY || window.pageYOffset || 0;
      // Reveal and hide the train navbar in exact lockstep with RAILNEXUS Stage 2
      // (departP 0.64 -> 0.96), once the hero train and corridor bay have fully exited.
      const navPos = Math.min(animPos, rawScrollY);
      const navDepartP = rangeProgress(navPos, HERO_SCROLL_RANGE, HERO_TOTAL_RANGE);
      const nOpacity = smoothstep(navDepartP, 0.64, 0.96);
      if (nOpacity >= 0.995) {
        navbarEl.style.opacity = "1";
        navbarEl.style.transform = "translate3d(0, 0, 0)";
        navbarEl.style.pointerEvents = "auto";
      } else if (nOpacity <= 0.005) {
        navbarEl.style.opacity = "0";
        navbarEl.style.transform = "translate3d(0, -14px, 0)";
        navbarEl.style.pointerEvents = "none";
      } else {
        navbarEl.style.opacity = nOpacity.toFixed(3);
        navbarEl.style.transform = `translate3d(0, ${((1 - nOpacity) * -14).toFixed(1)}px, 0)`;
        navbarEl.style.pointerEvents = nOpacity > 0.3 ? "auto" : "none";
      }
    };

    const applyFrame = (scrollPos) => {
      const rawP = rangeProgress(scrollPos, 0, HERO_SCROLL_RANGE);
      const departP = rangeProgress(scrollPos, HERO_SCROLL_RANGE, HERO_TOTAL_RANGE);
      // Two strictly non-overlapping sub-stages inside Phase B:
      //   Stage 1 (departP 0.00 -> 0.62): Train drives left & corridor/bay fade completely out.
      //   Stage 2 (departP 0.64 -> 1.00): RAILNEXUS & lower sections gradually appear.
      const exitP = rangeProgress(departP, 0.0, 0.62);
      const e = easeFlow(rawP);
      const ed = easeFlow(exitP);

      const morphBgLayer = morphBgLayerRef.current;
      const morphTrainLayer = morphTrainLayerRef.current;
      const morphBg = morphBgRef.current;
      const morphGroundText = morphGroundTextRef.current;
      const morphTrain = morphTrainRef.current;
      const slotEl = slotRef.current;
      const bgStageEl = bgStageRef.current;
      const bgBoxEl = bgBoxRef.current;
      const bgBorderEl = bgBorderRef.current;
      const slotTrainEl = slotTrainRef.current;
      const captionEl = captionRef.current;
      const metaBarEl = metaBarRef.current;
      const consoleBgEl = consoleBgRef.current;
      const heroGridEl = heroGridRef.current;
      const heroDividerEl = heroDividerRef.current;
      const lowerBodyEl = lowerBodyRef.current;
      const bdEl = backdropRef.current;
      const hudEl = hudRef.current;
      const conEl = consoleRef.current;
      if (!morphBgLayer || !morphTrainLayer || !morphBg || !morphTrain || !slotEl) return;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const endRect = slotEl.getBoundingClientRect();

      // Phase A: Full-viewport intro morph (0 -> 380px)
      if (bdEl) {
        const bdOpacity = 1 - smoothstep(rawP, 0.0, 0.42);
        bdEl.style.opacity = bdOpacity.toFixed(3);
        bdEl.style.visibility = bdOpacity <= 0.005 ? "hidden" : "visible";
      }

      if (hudEl) {
        const hudFade = 1 - smoothstep(rawP, 0.0, 0.28);
        hudEl.style.opacity = hudFade.toFixed(3);
        hudEl.style.transform = `translate3d(0, ${((1 - hudFade) * 16).toFixed(1)}px, 0)`;
        hudEl.style.visibility = hudFade <= 0.005 ? "hidden" : "visible";
      }

      if (conEl) {
        const cOpacity = rawP >= 0.994 ? 1 : smoothstep(rawP, 0.18, 0.68);
        conEl.style.opacity = cOpacity.toFixed(3);
      }

      // Phase B: Further scroll (380 -> 820px) while CORRIDOR BLOCK CONTROL stays pinned:
      // 1) Train drives left inside .hero-console & vanishes smoothly (0.42 -> 0.76)
      // 2) Orange bay shrinks & vanishes smoothly (0.35 -> 0.90)
      // 3) CORRIDOR BLOCK CONTROL header & outer backdrop fade cleanly away (0.55 -> 0.96)
      // 4) RAILNEXUS panel + lower KPIs glide up seamlessly with zero gap
      const shiftPx = Math.min(260, Math.round(endRect.height * 0.46)) * ed;
      if (bgStageEl) {
        if (ed <= 0.001) {
          bgStageEl.style.transform = "";
          bgStageEl.style.opacity = "1";
          bgStageEl.style.visibility = "visible";
        } else {
          const bayScale = 1 - ed * 0.36;
          // Stay solid while train exits; fade completely out before RAILNEXUS appears
          const bayFade = 1 - smoothstep(exitP, 0.66, 0.96);
          bgStageEl.style.transform = `translate3d(0, ${(-ed * 32).toFixed(1)}px, 0) scale(${bayScale.toFixed(4)})`;
          bgStageEl.style.opacity = bayFade.toFixed(3);
          bgStageEl.style.visibility = bayFade <= 0.005 ? "hidden" : "visible";
        }
      }

      if (slotTrainEl) {
        if (ed <= 0.001) {
          slotTrainEl.style.transform = "";
          slotTrainEl.style.opacity = "1";
          slotTrainEl.style.visibility = "visible";
        } else {
          // Stay 100% solid opaque until completely outside the left edge of .hero-console
          const exited = ed >= 0.92;
          slotTrainEl.style.transform = `translate3d(${(-ed * 112).toFixed(2)}%, ${(ed * 8.0).toFixed(2)}%, 0)`;
          slotTrainEl.style.opacity = exited ? "0" : "1";
          slotTrainEl.style.visibility = exited ? "hidden" : "visible";
        }
      }

      const gridReveal = smoothstep(departP, 0.64, 0.96);
      const lowerReveal = smoothstep(departP, 0.72, 1.0);
      const gridH = heroGridEl ? heroGridEl.offsetHeight : 0;
      const chromeFade = 1 - smoothstep(exitP, 0.66, 0.98);
      if (metaBarEl) {
        metaBarEl.style.opacity = chromeFade.toFixed(3);
        metaBarEl.style.visibility = chromeFade <= 0.005 ? "hidden" : "visible";
      }

      if (consoleBgEl) {
        const bgBottom = Math.max(0, gridH - 4);
        consoleBgEl.style.clipPath = "";
        consoleBgEl.style.bottom = bgBottom <= 0.5 ? "" : `${bgBottom.toFixed(1)}px`;
        consoleBgEl.style.opacity = chromeFade.toFixed(3);
        consoleBgEl.style.visibility = chromeFade <= 0.005 ? "hidden" : "visible";
      }

      if (heroGridEl) {
        const enterLift = (1 - gridReveal) * 32;
        const gridY = -shiftPx + enterLift;
        heroGridEl.style.transform =
          Math.abs(gridY) <= 0.5 ? "" : `translate3d(0, ${gridY.toFixed(1)}px, 0)`;
        heroGridEl.style.opacity = gridReveal.toFixed(3);
        heroGridEl.style.visibility = gridReveal <= 0.005 ? "hidden" : "visible";
        heroGridEl.style.pointerEvents = gridReveal >= 0.4 ? "auto" : "none";
        heroGridEl.style.borderRadius = "var(--radius-lg)";
        heroGridEl.style.borderTopColor = "var(--color-border-strong)";
      }

      if (lowerBodyEl) {
        if (shiftPx <= 0.5) {
          lowerBodyEl.style.transform = "";
          lowerBodyEl.style.marginBottom = "";
        } else {
          lowerBodyEl.style.transform = `translate3d(0, ${(-shiftPx).toFixed(1)}px, 0)`;
          // Collapse the empty layout box left behind by translate3d so the footer sits flush
          lowerBodyEl.style.marginBottom = `${(-shiftPx).toFixed(1)}px`;
        }
        lowerBodyEl.style.opacity = lowerReveal.toFixed(3);
        lowerBodyEl.style.visibility = lowerReveal <= 0.005 ? "hidden" : "visible";
        lowerBodyEl.style.pointerEvents = lowerReveal >= 0.4 ? "auto" : "none";
      }

      if (heroDividerEl) {
        heroDividerEl.style.opacity = "0";
      }

      // Single crisp handoff at exact pixel lock (0.994): ZERO semi-transparent double-train ghost!
      const doneMorph = rawP >= 0.994;
      const enterCaption = doneMorph ? 1 : 0;
      const exitCaption = 1 - smoothstep(departP, 0.0, 0.25);
      const captionFade = enterCaption * exitCaption;

      slotEl.style.opacity = doneMorph ? "1" : "0";
      if (bgBoxEl) bgBoxEl.style.opacity = "1";
      if (bgBorderEl) bgBorderEl.style.opacity = "1";
      if (captionEl) {
        captionEl.style.opacity = captionFade.toFixed(3);
        captionEl.style.transform = `translate3d(0, ${(-(1 - exitCaption) * 6).toFixed(1)}px, 0)`;
      }

      if (doneMorph) {
        morphBgLayer.style.visibility = "hidden";
        morphBgLayer.style.opacity = "0";
        morphTrainLayer.style.visibility = "hidden";
        morphTrainLayer.style.opacity = "0";
      } else {
        const bgRect = bgBoxEl ? bgBoxEl.getBoundingClientRect() : endRect;
        const clipTop = Math.max(0, bgRect.top * e);
        const clipRight = Math.max(0, (vw - bgRect.right) * e);
        const clipBottom = Math.max(0, (vh - bgRect.bottom) * e);
        const clipLeft = Math.max(0, bgRect.left * e);
        const radius = 6 * e;

        const natAspect = 16 / 9;
        const vpRenderW = Math.max(vw, vh * natAspect);
        const slotRenderW = Math.max(endRect.width, endRect.height * natAspect);
        const slotRenderH = slotRenderW / natAspect;
        const endOverflowY = Math.max(0, slotRenderH - endRect.height);
        const endObjShiftY = -(0.90 - 0.50) * endOverflowY;
        const endScale = slotRenderW / Math.max(1, vpRenderW);
        const scale = 1.0 + (endScale - 1.0) * e;

        const tx = (endRect.left + endRect.width / 2 - vw / 2) * e;
        const ty = (endRect.top + endRect.height / 2 + endObjShiftY - vh / 2) * e;
        const tf = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;

        morphBgLayer.style.visibility = "visible";
        morphBgLayer.style.opacity = "1";
        morphBgLayer.style.clipPath = `inset(${clipTop.toFixed(1)}px ${clipRight.toFixed(1)}px ${clipBottom.toFixed(1)}px ${clipLeft.toFixed(1)}px round ${radius.toFixed(1)}px)`;
        morphTrainLayer.style.visibility = "visible";
        morphTrainLayer.style.opacity = "1";
        morphBg.style.transform = tf;
        if (morphGroundText) morphGroundText.style.transform = tf;
        morphTrain.style.transform = tf;
      }

      // Always keep navbar synced to the live hero train & RAILNEXUS position
      updateNavbar(scrollPos);
    };

    const tick = () => {
      const diff = targetY - currentY;
      if (Math.abs(diff) > 0.75) {
        currentY += diff * 0.28;
        applyFrame(currentY);
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentY = targetY;
        applyFrame(currentY);
        rafId = null;
      }
    };

    // Clean bidirectional scroll detent checkpoints:
    //  1) STOP_FRAME (380px): framed pop-out console right before the train moves
    //  2) STOP_RAILNEXUS: RAILNEXUS docked right beneath the 84px train navbar
    // Absorbs the full inertia stream of a single fast flick (unlocks immediately on
    // a brief 150ms pause, direction reversal, or 1100ms cap) with tolerance matching
    // so 1px layout jitter never re-locks the user.
    let lockedStop = null;
    let unlockedStop = null;
    let cachedRailStop = null;
    let lastScrollY = window.scrollY || 0;
    let lockTimer = null;
    let lockStartedAt = 0;
    let lastWheelDir = 0;

    const isSameStop = (a, b) => a !== null && b !== null && Math.abs(a - b) <= 28;

    const clearLockTimer = () => {
      if (lockTimer !== null) {
        window.clearTimeout(lockTimer);
        lockTimer = null;
      }
    };

    const releaseLock = () => {
      clearLockTimer();
      unlockedStop = lockedStop;
      lockedStop = null;
    };

    const scheduleLockRelease = (ms = 150) => {
      clearLockTimer();
      lockTimer = window.setTimeout(releaseLock, ms);
    };

    const refreshStopY = () => {
      const heroGridEl = heroGridRef.current;
      if (!heroGridEl) return null;
      const curY = window.scrollY || window.pageYOffset || 0;
      if (curY < HERO_TOTAL_RANGE) return cachedRailStop;
      const navH = navbarEl ? navbarEl.offsetHeight : 84;
      const nextStop = Math.round(curY + heroGridEl.getBoundingClientRect().top - (navH + 14));
      cachedRailStop = Math.max(HERO_TOTAL_RANGE + 120, nextStop);
      return cachedRailStop;
    };

    const getCheckpoints = () => {
      const stops = [HERO_SCROLL_RANGE];
      const railStop = cachedRailStop ?? refreshStopY();
      if (railStop !== null && railStop > HERO_SCROLL_RANGE + 60) {
        stops.push(railStop);
      }
      return stops;
    };

    const engageDetent = (stopY, wheelDir = 0) => {
      lockedStop = stopY;
      lockStartedAt = performance.now();
      lastWheelDir = wheelDir;
      window.scrollTo({ top: stopY, behavior: "auto" });
      lastScrollY = stopY;
      targetY = Math.max(0, Math.min(HERO_TOTAL_RANGE, stopY));
      currentY = targetY;
      applyFrame(currentY);
      scheduleLockRelease(150);
    };

    const onWheel = (e) => {
      if (e.deltaY === 0) return;
      const curY = window.scrollY || window.pageYOffset || 0;
      const dir = e.deltaY > 0 ? 1 : -1;

      if (lockedStop !== null) {
        const elapsed = performance.now() - lockStartedAt;
        const reversedDir = lastWheelDir !== 0 && dir !== lastWheelDir;
        if (elapsed > 1100 || reversedDir) {
          releaseLock();
          return;
        }
        e.preventDefault();
        if (Math.abs(curY - lockedStop) > 1) {
          window.scrollTo({ top: lockedStop, behavior: "auto" });
        }
        scheduleLockRelease(150);
        return;
      }

      if (unlockedStop !== null && Math.abs(curY - unlockedStop) > 64) {
        unlockedStop = null;
      }

      const nextY = curY + e.deltaY;
      const stops = getCheckpoints();
      if (dir > 0) {
        const hit = stops.find(
          (s) => !isSameStop(s, unlockedStop) && curY <= s + 2 && nextY > s
        );
        if (hit !== undefined) {
          e.preventDefault();
          engageDetent(hit, dir);
        }
      } else {
        const hit = [...stops]
          .reverse()
          .find((s) => !isSameStop(s, unlockedStop) && curY >= s - 2 && nextY < s);
        if (hit !== undefined) {
          e.preventDefault();
          engageDetent(hit, dir);
        }
      }
    };

    const onScroll = () => {
      const sy = window.scrollY || window.pageYOffset || 0;
      if (sy >= HERO_TOTAL_RANGE) {
        refreshStopY();
      }

      if (lockedStop !== null) {
        if (performance.now() - lockStartedAt > 1100) {
          releaseLock();
        } else {
          if (Math.abs(sy - lockedStop) > 1) {
            window.scrollTo({ top: lockedStop, behavior: "auto" });
          }
          lastScrollY = lockedStop;
          return;
        }
      }

      if (unlockedStop !== null && Math.abs(sy - unlockedStop) > 64) {
        unlockedStop = null;
      }

      // Catch sudden scrollbar drags / Home / End key jumps
      const stops = getCheckpoints();
      if (sy > lastScrollY + 24) {
        const hit = stops.find(
          (s) => !isSameStop(s, unlockedStop) && lastScrollY < s - 16 && sy > s
        );
        if (hit !== undefined) {
          engageDetent(hit, 1);
          return;
        }
      } else if (sy < lastScrollY - 24) {
        const hit = [...stops]
          .reverse()
          .find((s) => !isSameStop(s, unlockedStop) && lastScrollY > s + 16 && sy < s);
        if (hit !== undefined) {
          engageDetent(hit, -1);
          return;
        }
      }

      lastScrollY = sy;
      targetY = Math.max(0, Math.min(HERO_TOTAL_RANGE, sy));
      updateNavbar(Math.min(currentY, sy));
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onResize = () => {
      cachedRailStop = null;
      applyFrame(currentY);
      refreshStopY();
    };

    applyFrame(currentY);
    if (landAtRailnexus) {
      // Measure live RAILNEXUS top after Phase B transforms settle and jump cleanly there
      const heroGridEl = heroGridRef.current;
      const navH = navbarEl ? navbarEl.offsetHeight : 76;
      if (heroGridEl && typeof window.scrollTo === "function") {
        window.scrollTo({ top: HERO_TOTAL_RANGE, behavior: "auto" });
        const stopY = Math.max(
          HERO_TOTAL_RANGE,
          Math.round(HERO_TOTAL_RANGE + heroGridEl.getBoundingClientRect().top - (navH + 14))
        );
        cachedRailStop = stopY;
        unlockedStop = stopY;
        window.scrollTo({ top: stopY, behavior: "auto" });
        lastScrollY = stopY;
        try {
          window.sessionStorage.setItem("rx_scroll_overview", String(stopY));
        } catch {
          // ignore storage errors
        }
        updateNavbar();
      }
    } else if ((window.scrollY || 0) >= HERO_TOTAL_RANGE) {
      refreshStopY();
    }
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      clearLockTimer();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (navbarEl) {
        navbarEl.style.opacity = "";
        navbarEl.style.transform = "";
        navbarEl.style.pointerEvents = "";
      }
    };
  }, [useMorphIntro, initialScrollY, landAtRailnexus]);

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

  const portalNodes =
    useMorphIntro && typeof document !== "undefined"
      ? createPortal(
          <>
            <div ref={backdropRef} className="hero-morph-backdrop" aria-hidden="true" />
            <div ref={morphBgLayerRef} className="hero-morph-layer hero-morph-bg-layer" aria-hidden="true">
              <img
                ref={morphBgRef}
                src="/hero-bg-wall.jpg"
                alt=""
                className="hero-morph-img"
              />
              <img
                ref={morphGroundTextRef}
                src="/hero-ground-text.png"
                alt=""
                className="hero-morph-img"
              />
              <div className="hero-morph-vignette" />
            </div>
            <div ref={morphTrainLayerRef} className="hero-morph-layer hero-morph-train-layer" aria-hidden="true">
              <img
                ref={morphTrainRef}
                src="/hero-train-cutout.png"
                alt=""
                className="hero-morph-img"
              />
            </div>
            <div ref={hudRef} className="hero-morph-hud">
              <span className="hero-train-badge">
                <FlashText text="RN-05 Maintenance Consist" baseDelayMs={160} stepMs={85} />
              </span>
              <button
                type="button"
                className="hero-scroll-cue"
                onClick={() =>
                  window.scrollTo({ top: HERO_SCROLL_RANGE, behavior: "smooth" })
                }
              >
                Scroll to Control Desk ↓
              </button>
              <span className="hero-train-spec">
                <FlashText
                  text="BZA to VSKP · 20 Sections · 25 kV OHE"
                  baseDelayMs={500}
                  stepMs={60}
                />
              </span>
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <div className="view-enter" style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      {/* Portaled directly to body so no ancestor transform crops position: fixed */}
      {portalNodes}

      {/* Scroll runway placing the exact framed console beneath navbar at scrollY = 380px */}
      {useMorphIntro && <div className="hero-morph-spacer" aria-hidden="true" />}

      {/* Sticky pin keeps CORRIDOR BLOCK CONTROL visible while train departs inside
          the container, bay shrinks, and RAILNEXUS rises into position. */}
      <div ref={consoleRef} className="hero-pin-runway">
        <RevealSection as="section" className="hero-console" aria-labelledby="hero-title">
          <div ref={consoleBgRef} className="hero-console-bg" aria-hidden="true" />
          <div ref={metaBarRef} className="hero-meta-bar">
            <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-2)" }}>
              <BrandLogo size={16} aria-hidden="true" />
              <FlashText text="Corridor Block Control · SIH26027" baseDelayMs={0} stepMs={85} />
            </span>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-3)", flexWrap: "wrap" }}>
              <FlashText
                text={
                  run
                    ? `RUN ${run.id} · ${formatWindow(run.horizon_start_min, run.horizon_end_min)}`
                    : "No Active Plan"
                }
                baseDelayMs={220}
                stepMs={85}
              />
              {run ? (
                <button
                  type="button"
                  className={run.validation_passed ? "badge badge-success" : "badge badge-error"}
                  style={{ cursor: "pointer" }}
                  onClick={() => onNavigate("validation")}
                  title="Open safety validation & approval"
                >
                  {run.validation_passed ? "Safety Verified" : "Constraint Issue"}
                </button>
              ) : null}
            </div>
          </div>

          {/* Exact Target Slot: inset orange wall + unclipped pop-out transparent train PNG */}
          <figure
            ref={slotRef}
            className="hero-train-frame"
            style={{ opacity: !useMorphIntro || initialP >= 0.94 ? 1 : 0 }}
          >
            <div ref={bgStageRef} className="hero-bg-stage" aria-hidden="true">
              <div ref={bgBoxRef} className="hero-bg-shadow-box" />
              <div className="hero-bg-clip">
                <img
                  src="/hero-bg-wall.jpg"
                  alt=""
                  className="hero-train-img hero-layer-bg"
                  loading="eager"
                />
                <img
                  src="/hero-ground-text.png"
                  alt=""
                  className="hero-train-img hero-layer-ground-text"
                  loading="eager"
                  aria-hidden="true"
                />
                <div className="hero-train-shadow-overlay" />
              </div>
              <div ref={bgBorderRef} className="hero-bg-border-ring" />
            </div>
            <img
              ref={slotTrainRef}
              src="/hero-train-cutout.png"
              alt="RAILNEXUS RN-05 electric railway maintenance locomotive and inspection coach breaking out over a framed matte signal-orange maintenance corridor"
              className="hero-train-img hero-layer-train"
              loading="eager"
            />
            <figcaption ref={captionRef} className="hero-train-caption">
              <span className="hero-train-badge">RN-05 Consist</span>
              <span className="hero-train-spec">BZA to VSKP · 20 Sections · 25 kV OHE</span>
            </figcaption>
          </figure>

          <div ref={heroGridRef} className="hero-grid">
            <div ref={heroDividerRef} className="hero-grid-divider" aria-hidden="true" />
          {/* Golden Major Segment (61.8%) */}
          <div className="hero-left">
            <div className="hero-headline-block">
              <div className="hero-title-lockup">
                <BrandLogo className="hero-title-logo" decorative={true} />
                <h1 id="hero-title" className="hero-display">
                  <FlashText text="RAILNEXUS" baseDelayMs={720} stepMs={120} />
                </h1>
              </div>
              <div className="hero-subline">
                <FlashText text="Coordinated Track Maintenance" baseDelayMs={980} stepMs={85} />
              </div>
              <p className="hero-lead">
                <FlashText
                  text="Plans Engineering, S&T, and TRD blocks on the BZA to VSKP corridor using ML risk scores and OR-Tools CP-SAT."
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
                  Phase 1: TRD Critical
                </span>
                <span className="hero-phase-label-celadon">
                  Phase 2: ENG &amp; S&amp;T Shared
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

          {/* Golden Minor Segment (38.2%): Interactive Signature Telemetry Plates */}
          <div className="hero-plates" aria-label="Primary telemetry plates">
            <button
              type="button"
              className="telemetry-plate is-celadon is-interactive"
              onClick={() => onNavigate("planning")}
              aria-label="Open Block Planning Gantt chart"
            >
              <span className="telemetry-plate-top">
                <FlashText text="Scheduled" baseDelayMs={1150} stepMs={85} />
                <IconPass size={15} />
              </span>
              <span className="telemetry-hazard-bar" aria-hidden="true" />
              <span className="telemetry-plate-num">
                <FlashText text={schedDisplay} baseDelayMs={1350} stepMs={95} />
              </span>
              <span className="telemetry-plate-foot">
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
                <span className="telemetry-plate-cta" aria-hidden="true">
                  Open Gantt &rsaquo;&rsaquo;
                </span>
              </span>
            </button>

            <button
              type="button"
              className="telemetry-plate is-orange is-interactive"
              onClick={() => onNavigate("simulation")}
              aria-label="Open Disruption Simulation Studio"
            >
              <span className="telemetry-plate-top">
                <FlashText text="Headway Impact" baseDelayMs={1400} stepMs={85} />
                <IconBolt size={15} />
              </span>
              <span className="telemetry-hazard-bar" aria-hidden="true" />
              <span className="telemetry-plate-num">
                <FlashText text={disruptDisplay} baseDelayMs={1600} stepMs={95} />
              </span>
              <span className="telemetry-plate-foot">
                <strong>
                  <FlashText
                    text={`${counts.trains_delayed ?? 0} Delayed Trains`}
                    baseDelayMs={1840}
                    stepMs={75}
                  />
                </strong>
                <span>
                  <FlashText
                    text={`${safetyDisplay} Safety Checks`}
                    baseDelayMs={2060}
                    stepMs={65}
                  />
                </span>
                <span className="telemetry-plate-cta" aria-hidden="true">
                  Simulate &rsaquo;&rsaquo;
                </span>
              </span>
            </button>
          </div>
        </div>
      </RevealSection>
      {useMorphIntro && <div className="hero-sticky-tail" aria-hidden="true" />}
      </div>

      {/* Lower dashboard sections glide up in lockstep with .hero-grid during Phase B */}
      <div ref={lowerBodyRef} className="overview-lower-sections">
      {/* Interactive Supporting KPI Row (each card carries a unique stencil shape) */}
      <RevealSection as="section" aria-label="Supporting corridor metrics" className="kpi-grid">
        <button
          type="button"
          className="kpi-card is-interactive is-decal-hex"
          onClick={() => onNavigate("planning")}
        >
          <span className="kpi-label">
            <FlashText text="Shared Blocks" />
            <IconLayers size={16} style={{ color: "var(--color-dept-eng)" }} />
          </span>
          <span className="kpi-value">
            <FlashText text={run ? String(run.shared_block_count) : "--"} />
          </span>
          <span className="kpi-foot">
            <FlashText text="Multi-department groups" stepMs={28} />
            <span className="kpi-action-hint" aria-hidden="true">&rsaquo;&rsaquo;</span>
          </span>
        </button>

        <button
          type="button"
          className="kpi-card is-interactive is-decal-truss"
          onClick={() => onNavigate("simulation")}
        >
          <span className="kpi-label">
            <FlashText text="Net Downtime" />
            <IconTimeline size={16} style={{ color: "var(--color-sage-text)" }} />
          </span>
          <span className="kpi-value">
            <FlashText text={run ? `${run.total_downtime_min}m` : "--"} />
          </span>
          <span className="kpi-foot">
            <FlashText text="Combined track windows" stepMs={28} />
            <span className="kpi-action-hint" aria-hidden="true">&rsaquo;&rsaquo;</span>
          </span>
        </button>

        <button
          type="button"
          className="kpi-card is-interactive is-decal-hatch"
          onClick={() => onNavigate("planning")}
        >
          <span className="kpi-label">
            <FlashText text="Crew Utilization" />
            <IconCpu size={16} style={{ color: "var(--color-signal-text)" }} />
          </span>
          <span className="kpi-value">
            <FlashText text={run ? `${run.crew_utilization_pct}%` : "--"} />
          </span>
          <span className="kpi-foot">
            <FlashText
              text={`${counts.crews_total ?? 30} crews · ${counts.equipment_total ?? 15} units`}
              stepMs={28}
            />
            <span className="kpi-action-hint" aria-hidden="true">&rsaquo;&rsaquo;</span>
          </span>
        </button>

        <button
          type="button"
          className="kpi-card is-interactive is-decal-tie"
          onClick={() => onNavigate("validation")}
        >
          <span className="kpi-label">
            <FlashText text="Safety" />
            <IconShield
              size={16}
              style={{ color: run?.validation_passed ? "var(--color-success)" : "var(--color-error)" }}
            />
          </span>
          <span className="kpi-value">
            <FlashText text={safetyDisplay} />
          </span>
          <span className="kpi-foot">
            <FlashText
              text={
                run?.validation_passed
                  ? "No rule violations"
                  : `${run?.validation_summary?.total_violations ?? 0} violation(s)`
              }
              stepMs={28}
            />
            <span className="kpi-action-hint" aria-hidden="true">&rsaquo;&rsaquo;</span>
          </span>
        </button>
      </RevealSection>

      {/* Main Analytics Split (Golden Ratio 1.618fr : 1fr) */}
      <RevealSection as="div" className="grid-asymmetric">
        <section className="card card-w6" aria-labelledby="dept-chart-heading">
          <div className="card-header">
            <div className="card-title-group">
              <h2 id="dept-chart-heading">
                <FlashText text="Task Duration Comparison" />
              </h2>
              <span className="card-subtitle">
                {counts.execution_history ?? 0} records · GBR R² ={" "}
                {overview?.ml_summary?.duration_model?.r2 ?? "--"}, MAE ={" "}
                {overview?.ml_summary?.duration_model?.mae_min ?? "--"}m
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

        <section className="card card-w8 is-decal-ring" aria-labelledby="pipeline-heading">
          <div className="card-header">
            <div className="card-title-group">
              <h2 id="pipeline-heading">
                <FlashText text="Pipeline Trace" />
              </h2>
              <span className="card-subtitle">
                {run ? run.id : "Latest run"}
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
      <RevealSection as="section" className="card card-w4 is-decal-truss" aria-labelledby="high-risk-heading">
        <div className="card-header">
          <div className="card-title-group">
            <h2 id="high-risk-heading">
              <FlashText text="Priority Requests" />
            </h2>
            <span className="card-subtitle">
              {counts.requests_pending ?? 0} pending across {counts.sections ?? 20} sections
            </span>
          </div>
          <div style={{ display: "flex", gap: "var(--space-2)" }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenNewRequest}>
              + New Request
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
            Synthetic dataset · 20 BZA to VSKP sections (seed=42).
          </span>
          <span className="mono">
            Horizon {formatWindow(run.horizon_start_min, run.horizon_end_min)} · {run.approval_status}
          </span>
        </div>
      ) : null}
      </div>
    </div>
  );
}
