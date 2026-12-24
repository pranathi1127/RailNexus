import React, { useEffect, useState } from "react";
import { ModalDialog } from "../ui/Dialog";
import { api } from "../../lib/api";

const TASK_OPTIONS = {
  ENG: [
    "Sleeper Replacement",
    "Ballast Tamping",
    "Rail Grinding",
    "Turnout Renewal",
    "Ultrasonic Rail Inspection",
    "Bridge Bearing Check",
  ],
  "S&T": [
    "Track-Circuit Repair",
    "Point Machine Overhaul",
    "Axle Counter Calibration",
    "Interlocking Relay Test",
    "OFC Cable Splicing",
    "Signal Aspect Upgrade",
  ],
  TRD: [
    "OHE Catenary Inspection",
    "Insulator Replacement",
    "Contact Wire Tensioning",
    "Neutral Section Servicing",
    "Dropper & Bracket Check",
    "Substation Feeder Test",
  ],
};

const EQUIPMENT_BY_DEPT = {
  ENG: ["Tamping Machine", "Rail Grinder", "Track Crane", "USFD Trolley", "Inspection Van"],
  "S&T": ["S&T Test Van", "Calibration Kit", "Cable Splicer"],
  TRD: ["Tower Wagon", "Wiring Train", "HV Test Van"],
};

export function NewRequestDialog({ open, onClose, sections, onCreated, onNotify }) {
  const [form, setForm] = useState({
    title: "",
    department: "ENG",
    task_type: TASK_OPTIONS.ENG[0],
    section_id: "SEC-01",
    planned_duration_min: 90,
    defect_severity: 0.72,
    asset_age_years: 12,
    days_since_last_maint: 95,
    deadline_days: 2,
    base_priority: "High",
    required_equipment_type: EQUIPMENT_BY_DEPT.ENG[0],
    requires_ohe_isolation: false,
    notes: "",
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (sections && sections.length && !sections.some((s) => s.id === form.section_id)) {
      setForm((prev) => ({ ...prev, section_id: sections[0].id }));
    }
  }, [sections, form.section_id]);

  const handleDeptChange = (dept) => {
    setForm((prev) => ({
      ...prev,
      department: dept,
      task_type: TASK_OPTIONS[dept][0],
      required_equipment_type: EQUIPMENT_BY_DEPT[dept][0],
      requires_ohe_isolation: dept === "TRD",
    }));
  };

  const validate = (data) => {
    const e = {};
    if (!data.title.trim() || data.title.trim().length < 3) {
      e.title = "Enter a brief work description (at least 3 characters).";
    }
    const dur = Number(data.planned_duration_min);
    if (Number.isNaN(dur) || dur < 15 || dur > 300) {
      e.planned_duration_min = "Duration must be between 15 and 300 minutes.";
    }
    return e;
  };

  const handleSubmit = async (ev) => {
    ev.preventDefault();
    const e = validate(form);
    if (Object.keys(e).length) {
      setErrors(e);
      const firstId = Object.keys(e)[0] === "title" ? "req-title" : "req-dur";
      document.getElementById(firstId)?.focus();
      return;
    }
    setSubmitting(true);
    setErrors({});
    try {
      const res = await api.createRequest({
        ...form,
        planned_duration_min: Number(form.planned_duration_min),
        defect_severity: Number(form.defect_severity),
        asset_age_years: Number(form.asset_age_years),
        days_since_last_maint: Number(form.days_since_last_maint),
        deadline_days: Number(form.deadline_days),
      });
      onNotify?.(
        `Created ${res.request.id} (ML risk score: ${res.request.ml_risk_score?.toFixed(1)}). Run Optimizer to include it in the plan.`,
        "success"
      );
      setForm((prev) => ({ ...prev, title: "", notes: "" }));
      onCreated?.();
      onClose?.();
    } catch (err) {
      setErrors({ submit: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Submit Maintenance Block Request"
      titleId="new-req-title"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" form="new-request-form" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Scoring & Saving..." : "Submit Request"}
          </button>
        </>
      }
    >
      <form id="new-request-form" className="form-stack" onSubmit={handleSubmit} noValidate>
        {errors.submit ? (
          <div className="alert alert-error" role="alert">
            <span>{errors.submit}</span>
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="req-title">
            Work description <span aria-hidden="true">*</span>
          </label>
          <input
            id="req-title"
            name="title"
            type="text"
            className="input"
            required
            placeholder="e.g., Replace cracked sleeper near Km 432.1"
            value={form.title}
            onChange={(e) => {
              setForm({ ...form, title: e.target.value });
              if (errors.title) setErrors({ ...errors, title: undefined });
            }}
            aria-invalid={errors.title ? "true" : undefined}
            aria-describedby={errors.title ? "req-title-err" : undefined}
            autoFocus
          />
          {errors.title ? (
            <span id="req-title-err" className="field-error">
              {errors.title}
            </span>
          ) : null}
        </div>

        <fieldset className="fieldset">
          <legend>Department</legend>
          <div className="radio-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
            {["ENG", "S&T", "TRD"].map((d) => (
              <label key={d} className="radio-option">
                <input
                  type="radio"
                  name="department"
                  value={d}
                  checked={form.department === d}
                  onChange={() => handleDeptChange(d)}
                />
                <span>{d}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="form-row">
          <div className="field">
            <label htmlFor="req-task">Task type</label>
            <select
              id="req-task"
              className="select"
              value={form.task_type}
              onChange={(e) => setForm({ ...form, task_type: e.target.value })}
            >
              {TASK_OPTIONS[form.department].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="req-section">Corridor section</label>
            <select
              id="req-section"
              className="select"
              value={form.section_id}
              onChange={(e) => setForm({ ...form, section_id: e.target.value })}
            >
              {(sections || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id}: {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="req-dur">Planned duration (min)</label>
            <input
              id="req-dur"
              type="number"
              min={15}
              max={300}
              step={5}
              className="input mono"
              value={form.planned_duration_min}
              onChange={(e) => {
                setForm({ ...form, planned_duration_min: e.target.value });
                if (errors.planned_duration_min) {
                  setErrors({ ...errors, planned_duration_min: undefined });
                }
              }}
              aria-invalid={errors.planned_duration_min ? "true" : undefined}
              aria-describedby={errors.planned_duration_min ? "req-dur-err" : "req-dur-hint"}
            />
            {errors.planned_duration_min ? (
              <span id="req-dur-err" className="field-error">
                {errors.planned_duration_min}
              </span>
            ) : (
              <span id="req-dur-hint" className="field-hint">
                ML adds an uncertainty buffer from execution history.
              </span>
            )}
          </div>
          <div className="field">
            <label htmlFor="req-equip">Required equipment</label>
            <select
              id="req-equip"
              className="select"
              value={form.required_equipment_type}
              onChange={(e) => setForm({ ...form, required_equipment_type: e.target.value })}
            >
              {EQUIPMENT_BY_DEPT[form.department].map((eq) => (
                <option key={eq} value={eq}>
                  {eq}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="req-prio">Base priority</label>
            <select
              id="req-prio"
              className="select"
              value={form.base_priority}
              onChange={(e) => setForm({ ...form, base_priority: e.target.value })}
            >
              {["Critical", "High", "Medium", "Low"].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="req-deadline">Deadline (days)</label>
            <input
              id="req-deadline"
              type="number"
              min={0}
              max={30}
              className="input mono"
              value={form.deadline_days}
              onChange={(e) => setForm({ ...form, deadline_days: e.target.value })}
            />
          </div>
        </div>

        <div className="slider-row">
          <div className="slider-label-line">
            <label htmlFor="req-sev">Defect severity index</label>
            <span className="mono">{Number(form.defect_severity).toFixed(2)}</span>
          </div>
          <input
            id="req-sev"
            type="range"
            min="0.1"
            max="1.0"
            step="0.02"
            value={form.defect_severity}
            onChange={(e) => setForm({ ...form, defect_severity: e.target.value })}
          />
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={form.requires_ohe_isolation}
            onChange={(e) => setForm({ ...form, requires_ohe_isolation: e.target.checked })}
          />
          <span>Requires overhead electrical (OHE) power isolation permit</span>
        </label>

        <div className="field">
          <label htmlFor="req-notes">Field notes (optional)</label>
          <textarea
            id="req-notes"
            className="textarea"
            placeholder="Location landmarks, protection constraints, or crew instructions..."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>
      </form>
    </ModalDialog>
  );
}
