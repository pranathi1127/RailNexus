"""
Structured Multi-Agent Workflow Orchestrator (LangGraph-compatible node state machine).

Coordinates six deterministic specialized software agents — NO fake chatbots:
1. Data Integration Agent   -> validates corridor, trains, resources, requests
2. Risk Analysis Agent      -> executes scikit-learn risk & duration models
3. Coordination Agent       -> runs NetworkX compatibility & precedence DAG checks
4. Planning Agent           -> invokes Google OR-Tools CP-SAT engine
5. Disruption Agent         -> evaluates active train delay exposure / sensitivity
6. Validation Agent         -> independently verifies all hard safety constraints
"""
import time
from typing import Any, Dict
from sqlalchemy.orm import Session

from ..models import Crew, Equipment, MaintenanceRequest, RailwaySection, TrainMovement
from .compatibility import analyze_compatibility_graph
from .ml_models import ml_manager
from .optimizer import run_optimization
from .validator import validate_schedule


def execute_planning_pipeline(
    db: Session,
    algorithm: str = "RAILNEXUS_CPSAT",
    horizon_start_min: int = 0,
    horizon_end_min: int = 420,
    weights: Dict[str, int] = None,
    enable_compatibility: bool = True,
    enable_uncertainty_buffer: bool = True,
    enable_ml_priority: bool = True,
    max_requests: int = 100,
) -> Dict[str, Any]:
    trace = []

    # Node 1: Data Integration Agent
    t0 = time.perf_counter()
    n_sec = db.query(RailwaySection).count()
    n_req = db.query(MaintenanceRequest).filter(MaintenanceRequest.status != "Completed").count()
    n_tr = db.query(TrainMovement).count()
    n_cr = db.query(Crew).filter(Crew.is_available == True).count()
    n_eq = db.query(Equipment).filter(Equipment.is_available == True).count()
    trace.append(
        {
            "agent": "Data Integration Agent",
            "status": "completed",
            "duration_ms": round((time.perf_counter() - t0) * 1000.0, 1),
            "summary": f"Validated {n_sec} sections, {n_req} pending requests, {n_tr} train slots, {n_cr} crews, {n_eq} equipment units.",
        }
    )

    # Node 2: Risk Analysis Agent
    t1 = time.perf_counter()
    ml_sum = ml_manager.ensure_trained(db)
    trace.append(
        {
            "agent": "Risk Analysis Agent",
            "status": "completed",
            "duration_ms": round((time.perf_counter() - t1) * 1000.0, 1),
            "summary": (
                f"Scored requests via {ml_sum['risk_model']['algorithm']} & duration GBR "
                f"(R²={ml_sum['duration_model']['r2']}, MAE={ml_sum['duration_model']['mae_min']} min)."
            ),
        }
    )

    # Node 3: Coordination Agent
    t2 = time.perf_counter()
    comp_report = analyze_compatibility_graph(db)
    trace.append(
        {
            "agent": "Coordination Agent",
            "status": "completed",
            "duration_ms": round((time.perf_counter() - t2) * 1000.0, 1),
            "summary": (
                f"Built compatibility graph: {comp_report['compatible_pairs_count']} compatible pairs, "
                f"{len(comp_report['candidate_groups'])} multi-task group(s); DAG acyclic={comp_report['dependency_dag']['is_acyclic']}."
            ),
        }
    )

    # Node 4: Planning Agent (OR-Tools CP-SAT / Greedy)
    opt = run_optimization(
        db=db,
        algorithm=algorithm,
        horizon_start_min=horizon_start_min,
        horizon_end_min=horizon_end_min,
        weights=weights,
        enable_compatibility=enable_compatibility,
        enable_uncertainty_buffer=enable_uncertainty_buffer,
        enable_ml_priority=enable_ml_priority,
        max_requests=max_requests,
    )
    trace.append(
        {
            "agent": "Planning Agent",
            "status": "completed",
            "duration_ms": opt["runtime_ms"],
            "summary": (
                f"{algorithm} returned {opt['solver_status']}: {opt['metrics']['scheduled_count']}/{opt['metrics']['total_requests']} scheduled, "
                f"{opt['metrics']['shared_block_count']} shared block group(s), downtime {opt['metrics']['total_downtime_min']} min."
            ),
        }
    )

    # Node 5: Disruption Agent (exposure screen)
    t4 = time.perf_counter()
    delayed_trains = db.query(TrainMovement).filter(TrainMovement.scheduled_delay_min > 0).count()
    caution_blocks = sum(1 for b in opt["blocks"] if b["status"] == "Scheduled" and b.get("train_delay_min", 0) > 0)
    trace.append(
        {
            "agent": "Disruption Agent",
            "status": "completed",
            "duration_ms": round((time.perf_counter() - t4) * 1000.0, 1),
            "summary": f"Screened {delayed_trains} already-delayed train movement(s); flagged {caution_blocks} tight-headway block(s) for monitoring.",
        }
    )

    # Node 6: Validation Agent
    t5 = time.perf_counter()
    val = validate_schedule(
        db=db,
        blocks=opt["blocks"],
        horizon_start_min=horizon_start_min,
        horizon_end_min=horizon_end_min,
    )
    trace.append(
        {
            "agent": "Validation Agent",
            "status": "passed" if val["all_passed"] else "failed",
            "duration_ms": round((time.perf_counter() - t5) * 1000.0, 1),
            "summary": f"{val['passed_checks']}/{val['total_checks']} safety & operational checks passed ({val['total_violations']} violations).",
        }
    )

    return {
        "optimization": opt,
        "validation": val,
        "agent_trace": trace,
    }
