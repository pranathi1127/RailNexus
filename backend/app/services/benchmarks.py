"""
Reproducible experimental benchmark & ablation study runner.

Executes Baseline 1 (Greedy), Baseline 2 (Standard CP-SAT), and Proposed
RAILNEXUS CP-SAT — plus progressive ablation variants — on IDENTICAL seeded
multi-delay scenarios so every reported metric is measured, never claimed.
"""
import copy
import random
import uuid
from typing import Any, Dict, List
import numpy as np
from sqlalchemy.orm import Session

from ..models import BenchmarkRun, Crew, Equipment, MaintenanceRequest, TrainMovement
from .optimizer import run_optimization
from .validator import validate_schedule


def _clone(obj):
    c = obj.__class__()
    for col in obj.__table__.columns:
        setattr(c, col.name, copy.deepcopy(getattr(obj, col.name)))
    return c


def run_benchmark_suite(
    db: Session, scenario_count: int = 5, horizon_end_min: int = 420
) -> Dict[str, Any]:
    base_reqs = (
        db.query(MaintenanceRequest)
        .filter(MaintenanceRequest.status != "Completed")
        .order_by(MaintenanceRequest.id)
        .all()
    )
    base_trains = db.query(TrainMovement).all()
    base_crews = db.query(Crew).all()
    base_eq = db.query(Equipment).all()

    configs = [
        {
            "key": "greedy",
            "label": "Baseline 1: Greedy",
            "algorithm": "GREEDY",
            "compat": False,
            "buffer": False,
            "ml": False,
        },
        {
            "key": "standard_cpsat",
            "label": "Baseline 2: Standard CP-SAT",
            "algorithm": "STANDARD_CPSAT",
            "compat": False,
            "buffer": False,
            "ml": False,
        },
        {
            "key": "railnexus",
            "label": "Proposed: RAILNEXUS CP-SAT",
            "algorithm": "RAILNEXUS_CPSAT",
            "compat": True,
            "buffer": True,
            "ml": True,
        },
    ]

    ablation_configs = [
        {"key": "base", "label": "Standard CP-SAT (Base)", "compat": False, "buffer": False, "ml": False},
        {"key": "plus_ml", "label": "+ ML Risk Priority", "compat": False, "buffer": False, "ml": True},
        {"key": "plus_compat", "label": "+ Compatibility Co-location", "compat": True, "buffer": False, "ml": True},
        {"key": "full", "label": "+ Uncertainty Buffer (Full)", "compat": True, "buffer": True, "ml": True},
    ]

    agg: Dict[str, List[Dict[str, Any]]] = {c["key"]: [] for c in configs}

    for sc_idx in range(scenario_count):
        rng = random.Random(1000 + sc_idx * 37)
        trains = [_clone(t) for t in base_trains]
        # Inject realistic delay perturbation per scenario
        if sc_idx > 0:
            delayed_subset = rng.sample(trains, k=min(len(trains), 6 + sc_idx * 2))
            for t in delayed_subset:
                t.scheduled_delay_min += rng.choice([10, 15, 25, 35])
        crews = [_clone(c) for c in base_crews]
        eqs = [_clone(e) for e in base_eq]

        for cfg in configs:
            opt = run_optimization(
                db=db,
                algorithm=cfg["algorithm"],
                horizon_start_min=0,
                horizon_end_min=horizon_end_min,
                enable_compatibility=cfg["compat"],
                enable_uncertainty_buffer=cfg["buffer"],
                enable_ml_priority=cfg["ml"],
                requests_override=base_reqs,
                trains_override=trains,
                crews_override=crews,
                equipment_override=eqs,
                time_limit_sec=2.0,
            )
            val = validate_schedule(
                db=db,
                blocks=opt["blocks"],
                horizon_start_min=0,
                horizon_end_min=horizon_end_min,
                trains_override=trains,
                crews_override=crews,
            )
            agg[cfg["key"]].append(
                {
                    "scheduled": opt["metrics"]["scheduled_count"],
                    "downtime_min": opt["metrics"]["total_downtime_min"],
                    "train_disruption_min": opt["metrics"]["train_disruption_min"],
                    "shared_blocks": opt["metrics"]["shared_block_count"],
                    "crew_util_pct": opt["metrics"]["crew_utilization_pct"],
                    "conflicts": val["total_violations"],
                    "feasible": 100.0 if val["all_passed"] else 0.0,
                    "runtime_ms": opt["runtime_ms"],
                }
            )

    results = []
    for cfg in configs:
        rows = agg[cfg["key"]]
        results.append(
            {
                "key": cfg["key"],
                "label": cfg["label"],
                "avg_scheduled": round(float(np.mean([r["scheduled"] for r in rows])), 1),
                "avg_downtime_min": round(float(np.mean([r["downtime_min"] for r in rows])), 1),
                "avg_train_disruption_min": round(float(np.mean([r["train_disruption_min"] for r in rows])), 1),
                "avg_shared_blocks": round(float(np.mean([r["shared_blocks"] for r in rows])), 1),
                "avg_crew_util_pct": round(float(np.mean([r["crew_util_pct"] for r in rows])), 1),
                "avg_conflicts": round(float(np.mean([r["conflicts"] for r in rows])), 2),
                "feasible_pct": round(float(np.mean([r["feasible"] for r in rows])), 1),
                "avg_runtime_ms": round(float(np.mean([r["runtime_ms"] for r in rows])), 1),
            }
        )

    # Ablation study on baseline scenario 0
    ablation = []
    for ac in ablation_configs:
        opt = run_optimization(
            db=db,
            algorithm="RAILNEXUS_CPSAT" if ac["key"] != "base" else "STANDARD_CPSAT",
            horizon_start_min=0,
            horizon_end_min=horizon_end_min,
            enable_compatibility=ac["compat"],
            enable_uncertainty_buffer=ac["buffer"],
            enable_ml_priority=ac["ml"],
            requests_override=base_reqs,
            trains_override=base_trains,
            crews_override=base_crews,
            equipment_override=base_eq,
            time_limit_sec=2.5,
        )
        m = opt["metrics"]
        ablation.append(
            {
                "key": ac["key"],
                "label": ac["label"],
                "scheduled": m["scheduled_count"],
                "shared_blocks": m["shared_block_count"],
                "downtime_min": m["total_downtime_min"],
                "train_disruption_min": m["train_disruption_min"],
                "crew_util_pct": m["crew_utilization_pct"],
                "runtime_ms": opt["runtime_ms"],
                "solver_status": opt["solver_status"],
            }
        )

    run_id = f"BMK-{uuid.uuid4().hex[:8].upper()}"
    row = BenchmarkRun(
        id=run_id,
        scenario_count=scenario_count,
        horizon_end_min=horizon_end_min,
        results=results,
        ablation=ablation,
    )
    db.add(row)
    db.commit()

    return {
        "id": run_id,
        "scenario_count": scenario_count,
        "horizon_end_min": horizon_end_min,
        "results": results,
        "ablation": ablation,
        "created_at": row.created_at.isoformat() + "Z",
    }
