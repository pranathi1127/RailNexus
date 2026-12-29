import React, { useEffect, useState } from "react";
import {
  BrandLogo,
  IconClose,
  IconGrid,
  IconMenu,
  IconPulse,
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
  themeScheme,
  onThemeChange,
  resolvedDark = true,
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

      <header
        className={`site-navbar train-navbar ${appReady ? "is-chrome-ready" : ""}`}
        style={{
          backgroundImage: `url(${process.env.PUBLIC_URL || ""}/${
            resolvedDark ? "nav-track-bg-dark.svg" : "nav-track-bg-light.svg"
          })`,
        }}
      >
        <div className="navbar-inner train-navbar-inner">
          <div className="train-consist">
            <button
              type="button"
              className="train-engine"
              onClick={() => handleNav("overview")}
              aria-label="RAILNEXUS Operations Overview"
              title="RAILNEXUS"
            >
              <img
                src="/nav-engine.png"
                alt=""
                className="train-sprite"
                draggable="false"
              />
              <span className="train-headlight" aria-hidden="true" />
              <span className="train-engine-wordmark">
                <BrandLogo size={14} aria-hidden="true" />
                <span>RAILNEXUS</span>
              </span>
            </button>

            <nav className="navbar-nav-desktop train-nav" aria-label="Primary">
              <ul className="train-coach-list">
                {NAV_ITEMS.map((item, idx) => {
                  const Icon = item.icon;
                  const isCurrent = activeView === item.id;
                  return (
                    <li key={item.id} className="train-coach-item">
                      <button
                        type="button"
                        className={`train-coach ${isCurrent ? "is-active" : ""}`}
                        style={{ "--line-delay": `${idx * 95}ms` }}
                        aria-current={isCurrent ? "page" : undefined}
                        onClick={() => handleNav(item.id)}
                      >
                        <img
                          src={
                            (resolvedDark ? isCurrent : !isCurrent)
                              ? "/nav-coach-active.png"
                              : "/nav-coach-inactive.png"
                          }
                          alt=""
                          className="train-sprite"
                          draggable="false"
                        />
                        <span className="train-coach-label">
                          <Icon size={12} strokeWidth={isCurrent ? 2.1 : 1.75} />
                          <span>{item.short}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="train-theme-car navbar-theme-desktop" aria-label="Theme control caboose">
              <img
                src="/nav-caboose.png"
                alt=""
                className="train-sprite"
                draggable="false"
              />
              <div className="train-theme-car-controls">
                <ThemeToggle scheme={themeScheme} onChange={onThemeChange} />
              </div>
            </div>
          </div>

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
            </div>
          </div>
        ) : null}
      </header>

      <main id="main-content" className="page-content" tabIndex={-1}>
        {children}
      </main>

      <footer className="app-footer">
        <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
          <BrandLogo size={18} aria-hidden="true" />
          <span>
            RAILNEXUS (SIH26027) · {corridorName || "Vijayawada to Visakhapatnam Trunk Corridor"} · Synthetic operational prototype.
          </span>
        </span>
        <div className="app-footer-links">
          <button
            type="button"
            className="link-btn"
            onClick={onResetDataset}
            disabled={resetting}
            aria-label="Reset demo dataset"
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <IconReset size={12} className={resetting ? "spin" : ""} />
              <span>{resetting ? "Resetting..." : "Reset Demo Data"}</span>
            </span>
          </button>
          <span aria-hidden="true" style={{ color: "var(--color-border-strong)" }}>|</span>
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
