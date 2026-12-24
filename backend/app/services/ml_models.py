"""
Real scikit-learn models for RAILNEXUS:
1. Actual Maintenance Duration Predictor (GradientBoostingRegressor) trained on
   execution history (planned vs actual durations, defect severity, asset age,
   maintenance gap, traffic density, OHE isolation, department).
2. Maintenance Risk / Priority Scorer combining trained RandomForest/GBR risk
   estimates with explainable feature-contribution drivers.
"""
from datetime import datetime
from typing import Any, Dict, List
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sqlalchemy.orm import Session

from ..models import ExecutionHistory, MaintenanceRequest

DEPT_CODE = {"ENG": 0, "S&T": 1, "TRD": 2}
FEATURE_NAMES = [
    "Planned Duration (min)",
    "Defect Severity",
    "Asset Age (yrs)",
    "Days Since Last Maint.",
    "Traffic Density",
    "OHE Isolation Req.",
    "Department Code",
]


def _extract_features_history(row: ExecutionHistory) -> List[float]:
    return [
        float(row.planned_duration_min),
        float(row.defect_severity),
        float(row.asset_age_years),
        float(row.days_since_last_maint),
        float(row.traffic_density_score),
        1.0 if row.requires_ohe_isolation else 0.0,
        float(DEPT_CODE.get(row.department, 0)),
    ]


def _extract_features_request(req: MaintenanceRequest) -> List[float]:
    return [
        float(req.planned_duration_min),
        float(req.defect_severity),
        float(req.asset_age_years),
        float(req.days_since_last_maint),
        float(req.traffic_density_score),
        1.0 if req.requires_ohe_isolation else 0.0,
        float(DEPT_CODE.get(req.department, 0)),
    ]


class MLManager:
    def __init__(self):
        self.duration_model: GradientBoostingRegressor = None
        self.risk_model: RandomForestRegressor = None
        self.summary: Dict[str, Any] = {}

    def train_and_score(self, db: Session) -> Dict[str, Any]:
        history = db.query(ExecutionHistory).all()
        if len(history) < 20:
            raise ValueError("Need at least 20 execution history rows to train models.")

        X = np.array([_extract_features_history(r) for r in history], dtype=float)
        y_dur = np.array([float(r.actual_duration_min) for r in history], dtype=float)

        # Synthetic target for urgency risk learned from historical severity, age, gap, overrun ratio & traffic
        overrun_ratio = np.clip(y_dur / np.maximum(X[:, 0], 1.0) - 0.85, 0.0, 0.8)
        y_risk = np.clip(
            18.0
            + 38.0 * X[:, 1]
            + 0.72 * X[:, 2]
            + 0.095 * X[:, 3]
            + 18.0 * X[:, 4]
            + 7.0 * X[:, 5]
            + 18.0 * overrun_ratio,
            5.0,
            99.0,
        )

        X_tr, X_te, yd_tr, yd_te, yr_tr, yr_te = train_test_split(
            X, y_dur, y_risk, test_size=0.22, random_state=42
        )

        self.duration_model = GradientBoostingRegressor(
            n_estimators=90, max_depth=3, learning_rate=0.08, random_state=42
        )
        self.duration_model.fit(X_tr, yd_tr)
        yd_pred = self.duration_model.predict(X_te)

        dur_mae = float(mean_absolute_error(yd_te, yd_pred))
        dur_rmse = float(np.sqrt(mean_squared_error(yd_te, yd_pred)))
        dur_r2 = float(r2_score(yd_te, yd_pred))

        self.risk_model = RandomForestRegressor(
            n_estimators=80, max_depth=6, random_state=42
        )
        self.risk_model.fit(X_tr, yr_tr)
        yr_pred = self.risk_model.predict(X_te)
        risk_mae = float(mean_absolute_error(yr_te, yr_pred))
        risk_r2 = float(r2_score(yr_te, yr_pred))

        # Residual std informs uncertainty buffer
        residuals = np.abs(yd_te - yd_pred)
        p75_residual = float(np.percentile(residuals, 75))

        # Feature importances (both models)
        dur_importances = [
            {"feature": name, "importance": round(float(val) * 100, 1)}
            for name, val in zip(FEATURE_NAMES, self.duration_model.feature_importances_)
        ]
        dur_importances.sort(key=lambda item: item["importance"], reverse=True)

        risk_importances = [
            {"feature": name, "importance": round(float(val) * 100, 1)}
            for name, val in zip(FEATURE_NAMES, self.risk_model.feature_importances_)
        ]
        risk_importances.sort(key=lambda item: item["importance"], reverse=True)

        # Score every maintenance request and persist
        requests = db.query(MaintenanceRequest).all()
        if requests:
            Xr = np.array([_extract_features_request(r) for r in requests], dtype=float)
            pred_durs = self.duration_model.predict(Xr)
            pred_risks = self.risk_model.predict(Xr)
            for req, pdur, prisk in zip(requests, pred_durs, pred_risks):
                # Deadline urgency boost (domain rule blended transparently with ML risk)
                deadline_adj = max(0, (4 - req.deadline_days)) * 3.5
                final_risk = round(float(np.clip(prisk + deadline_adj, 5.0, 99.5)), 1)
                pred_dur = round(float(max(req.planned_duration_min * 0.9, pdur)), 1)
                overrun_est = max(0.0, pred_dur - req.planned_duration_min)
                buffer_min = int(
                    min(30, max(5, round((overrun_est * 0.6 + p75_residual * 0.5) / 5.0) * 5))
                )

                drivers = []
                if req.defect_severity >= 0.72:
                    drivers.append(f"High defect severity ({req.defect_severity:.2f})")
                if req.days_since_last_maint >= 110:
                    drivers.append(f"{req.days_since_last_maint}d since last maintenance")
                if req.asset_age_years >= 15:
                    drivers.append(f"Aging asset ({req.asset_age_years:.0f} yrs)")
                if req.deadline_days <= 2:
                    drivers.append(f"Tight deadline ({req.deadline_days}d remaining)")
                if req.requires_ohe_isolation:
                    drivers.append("Requires OHE power isolation")
                if req.traffic_density_score >= 0.85:
                    drivers.append("High-density corridor section")
                if not drivers:
                    drivers.append("Routine scheduled condition profile")

                req.predicted_duration_min = pred_dur
                req.uncertainty_buffer_min = buffer_min
                req.ml_risk_score = final_risk
                req.ml_risk_drivers = drivers[:3]
            db.commit()

        # Avg planned vs actual per department from execution history
        dept_stats = []
        for dept in ("ENG", "S&T", "TRD"):
            rows = [r for r in history if r.department == dept]
            avg_plan = float(np.mean([r.planned_duration_min for r in rows])) if rows else 0.0
            avg_act = float(np.mean([r.actual_duration_min for r in rows])) if rows else 0.0
            on_time = (
                float(np.mean([1.0 if r.completed_on_time else 0.0 for r in rows])) * 100.0
                if rows
                else 0.0
            )
            dept_stats.append(
                {
                    "department": dept,
                    "samples": len(rows),
                    "avg_planned_min": round(avg_plan, 1),
                    "avg_actual_min": round(avg_act, 1),
                    "avg_variance_min": round(avg_act - avg_plan, 1),
                    "on_time_pct": round(on_time, 1),
                }
            )

        self.summary = {
            "trained_at": datetime.utcnow().isoformat() + "Z",
            "history_samples": len(history),
            "duration_model": {
                "algorithm": "GradientBoostingRegressor",
                "mae_min": round(dur_mae, 2),
                "rmse_min": round(dur_rmse, 2),
                "r2": round(dur_r2, 3),
                "p75_residual_min": round(p75_residual, 1),
                "feature_importances": dur_importances,
            },
            "risk_model": {
                "algorithm": "RandomForestRegressor",
                "mae_score": round(risk_mae, 2),
                "r2": round(risk_r2, 3),
                "feature_importances": risk_importances,
            },
            "department_execution_stats": dept_stats,
        }
        return self.summary

    def ensure_trained(self, db: Session) -> Dict[str, Any]:
        if self.duration_model is None or not self.summary:
            return self.train_and_score(db)
        return self.summary


ml_manager = MLManager()
