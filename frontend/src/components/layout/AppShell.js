import React, { useEffect, useState } from "react";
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const handleNav = (id) => {
    onNavigate(id);
    setMenuOpen(false);
  };

  return (
    <div className="app-shell" data-app-ready={appReady ? "true" : "false"}>
      <div className="global-lighting-layer" aria-hidden="true" />
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className={`site-navbar ${appReady ? "is-chrome-ready" : ""}`}>
        <div className="navbar-inner">
          <div className="navbar-brand">
            <div className="brand-mark" aria-hidden="true">
              <IconRail size={19} strokeWidth={1.9} />
            </div>
            <div className="navbar-brand-text">
              <span className="brand-wordmark">RAILNEXUS</span>
              <span className="brand-subtitle">SIH26027</span>
            </div>
          </div>

          <nav className="navbar-nav-desktop" aria-label="Primary">
            <ul className="navbar-links">
              {NAV_ITEMS.map((item, idx) => {
                const Icon = item.icon;
                const isCurrent = activeView === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="navbar-link-btn"
                      style={{ "--line-delay": `${idx * 95}ms` }}
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={() => handleNav(item.id)}
                    >
                      <Icon size={15} strokeWidth={isCurrent ? 2.1 : 1.7} />
                      <span>{item.short}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="navbar-actions">
            <div className="navbar-theme-desktop">
              <ThemeToggle scheme={themeScheme} onChange={onThemeChange} />
            </div>

            {latestRun ? (
              <span
                className={
                  latestRun.validation_passed
                    ? "badge badge-success navbar-status-badge"
                    : "badge badge-error navbar-status-badge"
                }
              >
                {latestRun.validation_passed ? "Safety Verified" : "Constraint Issue"}
              </span>
            ) : null}

            <button
              type="button"
              className="btn btn-ghost btn-icon navbar-reset-btn"
              onClick={onResetDataset}
              disabled={resetting}
              aria-label="Reset demo dataset"
              title="Reset demo dataset"
            >
              <IconReset size={15} className={resetting ? "spin" : ""} />
            </button>

            <button
              type="button"
              className="btn btn-primary btn-sm navbar-cta-btn"
              onClick={onOpenNewRequest}
            >
              + New Request
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-icon mobile-menu-btn"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-panel"
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <IconClose size={18} /> : <IconMenu size={18} />}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <div id="mobile-nav-panel" className="navbar-mobile-panel">
            <nav aria-label="Mobile navigation">
              <ul className="navbar-mobile-links">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isCurrent = activeView === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="navbar-mobile-btn"
                        aria-current={isCurrent ? "page" : undefined}
                        onClick={() => handleNav(item.id)}
                      >
                        <Icon size={16} strokeWidth={isCurrent ? 2.1 : 1.7} />
                        <span>{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="navbar-mobile-meta">
              <ThemeToggle scheme={themeScheme} onChange={onThemeChange} />
              <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    onResetDataset();
                    setMenuOpen(false);
                  }}
                  disabled={resetting}
                >
                  <IconReset size={14} className={resetting ? "spin" : ""} />
                  <span>{resetting ? "Resetting..." : "Reset Dataset"}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    onOpenNewRequest();
                    setMenuOpen(false);
                  }}
                >
                  + New Request
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </header>

      <main id="main-content" className="page-content" tabIndex={-1}>
        {children}
      </main>

      <footer className="app-footer">
        <span>
          RAILNEXUS (SIH26027) · {corridorName || "Vijayawada – Visakhapatnam Trunk Corridor"} · Decision-support prototype using synthetic operational records.
        </span>
        <div className="app-footer-links">
          <button type="button" className="link-btn" onClick={() => setLegalDoc("terms")}>
            Terms of Use
          </button>
          <button type="button" className="link-btn" onClick={() => setLegalDoc("privacy")}>
            Privacy Policy
          </button>
        </div>
      </footer>

      <LegalDialog docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}
