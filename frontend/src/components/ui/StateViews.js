import React from "react";
import { BrandLogo, IconAlert, IconClose, IconInfo, IconPass, IconReset } from "./Icons";

export function LoadingState({ label = "Loading corridor data..." }) {
  return (
    <div role="status" aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      <span className="visually-hidden">{label}</span>
      <div style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-2)", color: "var(--color-text-secondary)", fontFamily: "var(--font-family-mono)", fontSize: "var(--font-size-xs)", letterSpacing: "var(--letter-spacing-caps)", textTransform: "uppercase" }}>
        <BrandLogo size={20} aria-hidden="true" />
        <span>RAILNEXUS · Loading corridor</span>
      </div>
      <div className="kpi-grid">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="kpi-card">
            <div className="skeleton" style={{ height: 14, width: "55%" }} />
            <div className="skeleton" style={{ height: 34, width: "42%" }} />
            <div className="skeleton" style={{ height: 12, width: "75%" }} />
          </div>
        ))}
      </div>
      <div className="card">
        <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <div className="skeleton" style={{ height: 22, width: "30%" }} />
          <div className="skeleton" style={{ height: 180, width: "100%" }} />
        </div>
      </div>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  return (
    <div className="alert alert-error" role="alert">
      <IconAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
      <div style={{ flex: 1 }}>
        <strong>Unable to load data</strong>
        <div style={{ marginTop: 2 }}>{message}</div>
      </div>
      {onRetry ? (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          <IconReset size={14} />
          <span>Retry</span>
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="empty-state">
      <IconInfo size={28} style={{ color: "var(--color-text-muted)" }} />
      <h3 style={{ fontSize: "var(--font-size-base)" }}>{title}</h3>
      {description ? <p style={{ fontSize: "var(--font-size-sm)" }}>{description}</p> : null}
      {action ? <div>{action}</div> : null}
    </div>
  );
}

export function ToastRegion({ toasts, onDismiss }) {
  if (!toasts.length) return null;
  return (
    <div className="toast-region" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast ${t.type === "error" ? "is-error" : t.type === "success" ? "is-success" : ""}`}
          role={t.type === "error" ? "alert" : "status"}
        >
          {t.type === "error" ? (
            <IconAlert size={17} style={{ color: "var(--color-error)", flexShrink: 0, marginTop: 1 }} />
          ) : (
            <IconPass size={17} style={{ color: "var(--color-success)", flexShrink: 0, marginTop: 1 }} />
          )}
          <div style={{ flex: 1, minInlineSize: 0 }}>{t.message}</div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            style={{ minInlineSize: 28, minBlockSize: 28 }}
            aria-label="Dismiss notification"
            onClick={() => onDismiss(t.id)}
          >
            <IconClose size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
