import React, { useEffect, useState } from "react";
import { IconAlert, IconBolt, IconLayers, IconPass } from "../ui/Icons";
import { ModalDialog } from "../ui/Dialog";
import { api } from "../../lib/api";
import { deptBadgeClass, formatWindow, riskTier } from "../../lib/format";

export function BlockDetailDialog({ block, onClose, onCompleted, onNotify }) {
  const [actualMin, setActualMin] = useState(block?.effective_duration_min || 60);
  const [weather, setWeather] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showCompleteForm, setShowCompleteForm] = useState(false);

  useEffect(() => {
    if (block) {
      setActualMin(block.planned_duration_min || block.effective_duration_min || 60);
      setWeather(false);
      setShowCompleteForm(false);
    }
  }, [block]);

  if (!block) return null;

  const tier = block.ml_risk_score ? riskTier(block.ml_risk_score) : null;

  const handleLogCompletion = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.completeRequest(block.request_id, {
        actual_duration_min: Number(actualMin),
        had_weather_impact: weather,
        notes: "Logged from Gantt workspace",
      });
      onNotify?.(res.message, "success");
      onCompleted?.();
      onClose?.();
    } catch (err) {
      onNotify?.(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={Boolean(block)}
      onClose={onClose}
      title={`${block.request_id}: ${block.task_type || block.title}`}
      titleId="block-detail-title"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          {!showCompleteForm && block.status === "Scheduled" ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowCompleteForm(true)}
            >
              <IconPass size={15} />
              <span>Log Actual Completion</span>
            </button>
          ) : null}
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center" }}>
          <span className={deptBadgeClass(block.department)}>{block.department}</span>
          {block.is_shared_block ? (
            <span className="badge badge-shared">
              <IconLayers size={12} />
              Shared {block.block_group_id}
            </span>
          ) : (
            <span className="badge badge-neutral">Standalone Block</span>
          )}
          {block.requires_ohe_isolation ? (
            <span className="badge badge-warning">
              <IconBolt size={12} />
              OHE Isolation Req.
            </span>
          ) : null}
          {tier ? (
            <span className={tier.cls}>
              Risk {block.ml_risk_score.toFixed(1)} ({tier.label})
            </span>
          ) : null}
        </div>

        <p style={{ color: "var(--color-text-primary)", fontSize: "var(--font-size-sm)" }}>
          {block.title}
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: "var(--space-3)",
            padding: "var(--space-3)",
            background: "var(--color-bg-subtle)",
            borderRadius: "var(--radius-md)",
            fontSize: "var(--font-size-sm)",
          }}
        >
          <div>
            <div className="field-hint">Section</div>
            <div className="mono" style={{ fontWeight: 600 }}>
              {block.section_id} {block.location_km ? `· Km ${block.location_km}` : ""}
            </div>
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
              {block.section_name}
            </div>
          </div>
          <div>
            <div className="field-hint">Scheduled Window</div>
            <div className="mono" style={{ fontWeight: 600 }}>
              {block.status === "Scheduled" ? formatWindow(block.start_min, block.end_min) : "Deferred"}
            </div>
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
              Planned {block.planned_duration_min}m · Effective {block.effective_duration_min}m
              {block.predicted_duration_min ? ` · ML Est. ${block.predicted_duration_min}m` : ""}
            </div>
          </div>
          <div>
            <div className="field-hint">Assigned Crew</div>
            <div className="mono" style={{ fontWeight: 500 }}>
              {block.assigned_crew_id || "Unassigned"}
            </div>
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
              {block.assigned_crew_name || "Unassigned"}
            </div>
          </div>
          <div>
            <div className="field-hint">Assigned Equipment</div>
            <div className="mono" style={{ fontWeight: 500 }}>
              {block.assigned_equipment_id || "None"}
            </div>
            <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>
              {block.assigned_equipment_name || "Not required"}
            </div>
          </div>
        </div>

        <div>
          <h3 style={{ fontSize: "var(--font-size-sm)", marginBottom: 4 }}>Optimizer Explanation</h3>
          <p style={{ fontSize: "var(--font-size-sm)" }}>{block.explanation}</p>
        </div>

        <div>
          <h3 style={{ fontSize: "var(--font-size-sm)", marginBottom: 4 }}>Compatibility Assessment</h3>
          <p style={{ fontSize: "var(--font-size-sm)" }}>{block.compatibility_note}</p>
        </div>

        {block.affected_trains && block.affected_trains.length > 0 ? (
          <div className="alert alert-warning">
            <IconAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Headway Caution Buffers ({block.train_delay_min} min weighted)</strong>
              <ul style={{ margin: "4px 0 0", paddingInlineStart: "1.1rem", fontSize: "var(--font-size-xs)" }}>
                {block.affected_trains.map((tr, i) => (
                  <li key={i}>
                    Train {tr.train_number} {tr.train_name}: {tr.impact_type} ({tr.minutes} min)
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        {showCompleteForm ? (
          <form
            onSubmit={handleLogCompletion}
            className="form-stack"
            style={{
              padding: "var(--space-4)",
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-md)",
              background: "var(--color-bg-subtle)",
            }}
          >
            <h3 style={{ fontSize: "var(--font-size-sm)" }}>Record Actual Execution (ML Feedback Loop)</h3>
            <p style={{ fontSize: "var(--font-size-xs)" }}>
              Logging actual work duration adds this execution to the training history and retrains the duration & risk models immediately.
            </p>
            <div className="field">
              <label htmlFor="actual-duration-input">Actual duration (minutes)</label>
              <input
                id="actual-duration-input"
                type="number"
                min={5}
                max={600}
                className="input mono"
                value={actualMin}
                onChange={(e) => setActualMin(e.target.value)}
                required
              />
            </div>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={weather}
                onChange={(e) => setWeather(e.target.checked)}
              />
              <span>Weather or field access delay impacted execution</span>
            </label>
            <div style={{ display: "flex", gap: "var(--space-2)", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowCompleteForm(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? "Retraining ML..." : "Save & Retrain Models"}
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </ModalDialog>
  );
}
