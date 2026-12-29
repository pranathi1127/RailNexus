import React, { useState } from "react";
import {
  IconClose,
  IconGrid,
  IconMenu,
  IconPulse,
  IconRail,
  IconReset,
  IconRoute,
  IconShield,
  IconTimeline,
} from "../ui/Icons";
import { ThemeToggle } from "../ui/ThemeToggle";
import { LegalDialog } from "../sections/LegalDialog";

export const NAV_ITEMS = [
  { id: "overview", label: "Operations Overview", short: "Overview", icon: IconGrid },
  { id: "map", label: "Network Map", short: "Map", icon: IconRoute },
  { id: "planning", label: "Block Planning", short: "Planning", icon: IconTimeline },
  { id: "simulation", label: "Simulation Studio", short: "Simulation", icon: IconPulse },
  { id: "validation", label: "Validation & Approval", short: "Validation", icon: IconShield },
];

export function AppShell({
  activeView,
  onNavigate,
  corridorName,
  latestRun,
  themeScheme,
  onThemeChange,
  onOpenNewRequest,
  onResetDataset,
  resetting,
  appReady = false,
  children,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState(null);

  const handleNav = (id) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  return (
    <div className="app-shell" data-app-ready={appReady ? "true" : "false"}>
      <div className="global-lighting-layer" aria-hidden="true" />
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      {drawerOpen ? (
        <div
          className="drawer-scrim"
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
        />
      ) : null}

      <aside
        className={`sidebar ${drawerOpen ? "is-open" : ""} ${appReady ? "is-chrome-ready" : ""}`}
        aria-label="Workspace navigation"
      >
        <div className="sidebar-brand" style={{ justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
            <div className="brand-mark" aria-hidden="true">
              <IconRail size={20} strokeWidth={1.9} />
            </div>
            <div>
              <div className="brand-wordmark">RAILNEXUS</div>
              <div className="brand-subtitle">SIH26027</div>
            </div>
          </div>
          {drawerOpen ? (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Close navigation menu"
              onClick={() => setDrawerOpen(false)}
            >
              <IconClose size={18} />
            </button>
          ) : null}
        </div>

        <nav className="sidebar-nav" aria-label="Primary">
          <div className="nav-section-label">Control Desk</div>
          <ul className="nav-list">
            {NAV_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              const isCurrent = activeView === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="nav-item-btn"
                    style={{ "--line-delay": `${idx * 130}ms` }}
                    aria-current={isCurrent ? "page" : undefined}
                    onClick={() => handleNav(item.id)}
                  >
                    <Icon size={17} strokeWidth={isCurrent ? 2.2 : 1.8} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="sidebar-footer">
          <div
            style={{
              fontSize: "var(--font-size-xs)",
              color: "var(--color-text-muted)",
              paddingInline: "var(--space-1)",
            }}
          >
            Display theme
          </div>
          <ThemeToggle scheme={themeScheme} onChange={onThemeChange} />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ justifyContent: "flex-start", marginTop: 4 }}
            onClick={onResetDataset}
            disabled={resetting}
          >
            <IconReset size={14} className={resetting ? "spin" : ""} />
            <span>{resetting ? "Resetting..." : "Reset Demo Dataset"}</span>
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className={`topbar ${appReady ? "is-chrome-ready" : ""}`}>
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-secondary btn-icon mobile-menu-btn"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((v) => !v)}
            >
              <IconMenu size={18} />
            </button>
            <div className="topbar-meta">
              <div className="topbar-corridor">
                {corridorName || "Vijayawada – Visakhapatnam Trunk Corridor"}
              </div>
              <div className="topbar-sub">
                <span>SCR / ECoR Prototype · 20 Sections</span>
                {latestRun ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="mono">Active Plan: {latestRun.id}</span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="topbar-right">
            {latestRun ? (
              <span
                style={{ "--line-delay": "220ms" }}
                className={
                  latestRun.validation_passed
                    ? "badge badge-success"
                    : "badge badge-error"
                }
              >
                {latestRun.validation_passed ? "Safety Verified" : "Constraint Issue"}
              </span>
            ) : null}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ "--line-delay": "340ms" }}
              onClick={onOpenNewRequest}
            >
              + New Request
            </button>
          </div>
        </header>

        <main id="main-content" className="page-content" tabIndex={-1}>
          {children}
        </main>

        <footer className="app-footer">
          <span>RAILNEXUS (SIH26027) · Decision-support prototype using synthetic operational records.</span>
          <div className="app-footer-links">
            <button type="button" className="link-btn" onClick={() => setLegalDoc("terms")}>
              Terms of Use
            </button>
            <button type="button" className="link-btn" onClick={() => setLegalDoc("privacy")}>
              Privacy Policy
            </button>
          </div>
        </footer>
      </div>

      <LegalDialog docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}
