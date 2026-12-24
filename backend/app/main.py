"""
RAILNEXUS Backend API (FastAPI + SQLAlchemy + OR-Tools CP-SAT + Scikit-learn + NetworkX + SimPy)
SIH 2026 | Problem Statement SIH26027
"""
import uuid
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import desc
from sqlalchemy.orm import Session

from .config import CORS_ORIGINS, DEFAULT_HORIZON_END, DEFAULT_HORIZON_START, DEFAULT_WEIGHTS
from .database import Base, SessionLocal, engine, get_db
from .models import (
    ApprovalAuditLog,
    BenchmarkRun,
    Crew,
    DisruptionEvent,
    Equipment,
    ExecutionHistory,
    MaintenanceRequest,
    OptimizationRun,
    RailwaySection,
    ScheduledBlock,
    TrainMovement,
)
from .schemas import (
    ApprovalPayload,
    BenchmarkPayload,
    CompleteRequestPayload,
    MaintenanceRequestCreate,
    MaintenanceRequestUpdate,
    OptimizePayload,
    SimulatePayload,
)
from .seed_data import seed_database
from .services.agents import execute_planning_pipeline
from .services.benchmarks import run_benchmark_suite
from .services.compatibility import analyze_compatibility_graph
from .services.ml_models import ml_manager
from .services.simulator import simulate_and_replan


def _serialize_run(run: OptimizationRun, include_blocks: bool = False, db: Optional[Session] = None) -> Dict[str, Any]:
    out = {
        "id": run.id,
        "name": run.name,
        "algorithm": run.algorithm,
        "horizon_start_min": run.horizon_start_min,
        "horizon_end_min": run.horizon_end_min,
        "weights": run.weights,
        "enable_compatibility": run.enable_compatibility,
        "enable_uncertainty_buffer": run.enable_uncertainty_buffer,
        "enable_ml_priority": run.enable_ml_priority,
        "solver_status": run.solver_status,
        "objective_value": run.objective_value,
        "runtime_ms": run.runtime_ms,
        "total_requests": run.total_requests,
        "scheduled_count": run.scheduled_count,
        "deferred_count": run.deferred_count,
        "shared_block_count": run.shared_block_count,
        "total_downtime_min": run.total_downtime_min,
        "train_disruption_min": run.train_disruption_min,
        "resource_conflicts": run.resource_conflicts,
        "schedule_changes": run.schedule_changes,
        "crew_utilization_pct": run.crew_utilization_pct,
        "equipment_utilization_pct": run.equipment_utilization_pct,
        "validation_passed": run.validation_passed,
        "validation_summary": run.validation_summary,
        "agent_trace": run.agent_trace,
        "approval_status": run.approval_status,
        "parent_run_id": run.parent_run_id,
        "created_at": run.created_at.isoformat() + "Z",
    }
    if include_blocks and db is not None:
        blocks = (
            db.query(ScheduledBlock)
            .filter(ScheduledBlock.run_id == run.id)
            .order_by(ScheduledBlock.section_id, ScheduledBlock.start_min, ScheduledBlock.request_id)
            .all()
        )
        req_map = {r.id: r for r in db.query(MaintenanceRequest).all()}
        sec_map = {s.id: s for s in db.query(RailwaySection).all()}
        crew_map = {c.id: c for c in db.query(Crew).all()}
        eq_map = {e.id: e for e in db.query(Equipment).all()}
        serialized = []
        for b in blocks:
            req = req_map.get(b.request_id)
            sec = sec_map.get(b.section_id)
            crew = crew_map.get(b.assigned_crew_id) if b.assigned_crew_id else None
            eq = eq_map.get(b.assigned_equipment_id) if b.assigned_equipment_id else None
            serialized.append(
                {
                    "id": b.id,
                    "request_id": b.request_id,
                    "title": req.title if req else b.request_id,
                    "department": req.department if req else "ENG",
                    "task_type": req.task_type if req else "",
                    "base_priority": req.base_priority if req else "Medium",
                    "ml_risk_score": req.ml_risk_score if req else None,
                    "planned_duration_min": req.planned_duration_min if req else b.effective_duration_min,
                    "predicted_duration_min": req.predicted_duration_min if req else None,
                    "uncertainty_buffer_min": req.uncertainty_buffer_min if req else 0,
                    "requires_ohe_isolation": req.requires_ohe_isolation if req else False,
                    "location_km": req.location_km if req else None,
                    "section_id": b.section_id,
                    "section_name": sec.name if sec else b.section_id,
                    "block_group_id": b.block_group_id,
                    "is_shared_block": b.is_shared_block,
                    "start_min": b.start_min,
                    "end_min": b.end_min,
                    "effective_duration_min": b.effective_duration_min,
                    "assigned_crew_id": b.assigned_crew_id,
                    "assigned_crew_name": crew.name if crew else None,
                    "assigned_equipment_id": b.assigned_equipment_id,
                    "assigned_equipment_name": eq.name if eq else None,
                    "affected_trains": b.affected_trains or [],
                    "train_delay_min": b.train_delay_min,
                    "compatibility_note": b.compatibility_note,
                    "explanation": b.explanation,
                    "status": b.status,
                }
            )
        out["blocks"] = serialized
    return out


def _bootstrap_initial_data():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db, force=False)
        ml_manager.train_and_score(db)
        if db.query(OptimizationRun).count() == 0:
            _create_optimization_run(
                db=db,
                name="Initial Baseline Night Corridor Plan",
                algorithm="RAILNEXUS_CPSAT",
                horizon_start_min=DEFAULT_HORIZON_START,
                horizon_end_min=DEFAULT_HORIZON_END,
                weights=DEFAULT_WEIGHTS,
                enable_compatibility=True,
                enable_uncertainty_buffer=True,
                enable_ml_priority=True,
                max_requests=100,
                actor="System Bootstrap",
            )
    finally:
        db.close()


def _create_optimization_run(
    db: Session,
    name: str,
    algorithm: str,
    horizon_start_min: int,
    horizon_end_min: int,
    weights: Dict[str, int],
    enable_compatibility: bool,
    enable_uncertainty_buffer: bool,
    enable_ml_priority: bool,
    max_requests: int,
    actor: str = "Chief Controller",
) -> OptimizationRun:
    pipeline = execute_planning_pipeline(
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
    opt = pipeline["optimization"]
    val = pipeline["validation"]
    m = opt["metrics"]

    run_id = f"RUN-{uuid.uuid4().hex[:8].upper()}"
    run = OptimizationRun(
        id=run_id,
        name=name,
        algorithm=algorithm,
        horizon_start_min=horizon_start_min,
        horizon_end_min=horizon_end_min,
        weights=weights,
        enable_compatibility=enable_compatibility,
        enable_uncertainty_buffer=enable_uncertainty_buffer,
        enable_ml_priority=enable_ml_priority,
        solver_status=opt["solver_status"],
        objective_value=opt["objective_value"],
        runtime_ms=opt["runtime_ms"],
        total_requests=m["total_requests"],
        scheduled_count=m["scheduled_count"],
        deferred_count=m["deferred_count"],
        shared_block_count=m["shared_block_count"],
        total_downtime_min=m["total_downtime_min"],
        train_disruption_min=m["train_disruption_min"],
        resource_conflicts=m["resource_conflicts"],
        schedule_changes=m["schedule_changes"],
        crew_utilization_pct=m["crew_utilization_pct"],
        equipment_utilization_pct=m["equipment_utilization_pct"],
        validation_passed=val["all_passed"],
        validation_summary=val,
        agent_trace=pipeline["agent_trace"],
        approval_status="Pending Review",
    )
    db.add(run)
    db.flush()

    for b in opt["blocks"]:
        db.add(ScheduledBlock(run_id=run_id, **b))

    db.add(
        ApprovalAuditLog(
            run_id=run_id,
            actor_name=actor,
            actor_role="Optimization Pipeline",
            decision="Optimized",
            comment=(
                f"Executed {algorithm}: {m['scheduled_count']}/{m['total_requests']} scheduled, "
                f"{m['shared_block_count']} shared block group(s), validation={'PASSED' if val['all_passed'] else 'FAILED'}."
            ),
        )
    )
    db.commit()
    db.refresh(run)
    return run


@asynccontextmanager
async def lifespan(_app: FastAPI):
    _bootstrap_initial_data()
    yield


app = FastAPI(
    title="RAILNEXUS API",
    description="Intelligent Optimization Framework for Coordinated Railway Maintenance Block Planning (SIH26027)",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    return {
        "status": "ok",
        "service": "RAILNEXUS API",
        "sections": db.query(RailwaySection).count(),
        "requests": db.query(MaintenanceRequest).count(),
        "runs": db.query(OptimizationRun).count(),
    }


@app.get("/api/overview")
def get_overview(db: Session = Depends(get_db)):
    ml_summary = ml_manager.ensure_trained(db)
    sections = db.query(RailwaySection).all()
    requests = db.query(MaintenanceRequest).all()
    latest_run = db.query(OptimizationRun).order_by(desc(OptimizationRun.created_at)).first()
    trains = db.query(TrainMovement).all()
    delayed_trains = sum(1 for t in trains if t.scheduled_delay_min > 0)

    dept_counts = {}
    for dept in ("ENG", "S&T", "TRD"):
        d_reqs = [r for r in requests if r.department == dept]
        dept_counts[dept] = {
            "total": len(d_reqs),
            "pending": sum(1 for r in d_reqs if r.status == "Pending"),
            "completed": sum(1 for r in d_reqs if r.status == "Completed"),
            "high_risk": sum(1 for r in d_reqs if (r.ml_risk_score or 0) >= 75),
            "avg_planned_min": round(sum(r.planned_duration_min for r in d_reqs) / max(1, len(d_reqs)), 1),
            "avg_predicted_min": round(
                sum((r.predicted_duration_min or r.planned_duration_min) for r in d_reqs) / max(1, len(d_reqs)), 1
            ),
        }

    top_risk = sorted(
        [r for r in requests if r.status != "Completed"],
        key=lambda x: -(x.ml_risk_score or 0),
    )[:8]
    sec_map = {s.id: s.name for s in sections}

    return {
        "corridor_name": "Vijayawada – Visakhapatnam Trunk Corridor",
        "division_scope": "SCR / ECoR Prototype (20 Sections)",
        "counts": {
            "sections": len(sections),
            "requests_total": len(requests),
            "requests_pending": sum(1 for r in requests if r.status == "Pending"),
            "requests_completed": sum(1 for r in requests if r.status == "Completed"),
            "trains_total": len(trains),
            "trains_delayed": delayed_trains,
            "crews_total": db.query(Crew).count(),
            "equipment_total": db.query(Equipment).count(),
            "execution_history": db.query(ExecutionHistory).count(),
            "disruptions_simulated": db.query(DisruptionEvent).count(),
        },
        "department_breakdown": dept_counts,
        "latest_run": _serialize_run(latest_run, include_blocks=False) if latest_run else None,
        "high_risk_requests": [
            {
                "id": r.id,
                "title": r.title,
                "department": r.department,
                "task_type": r.task_type,
                "section_id": r.section_id,
                "section_name": sec_map.get(r.section_id, r.section_id),
                "location_km": r.location_km,
                "planned_duration_min": r.planned_duration_min,
                "predicted_duration_min": r.predicted_duration_min,
                "base_priority": r.base_priority,
                "ml_risk_score": r.ml_risk_score,
                "ml_risk_drivers": r.ml_risk_drivers or [],
                "deadline_days": r.deadline_days,
                "status": r.status,
                "requires_ohe_isolation": r.requires_ohe_isolation,
            }
            for r in top_risk
        ],
        "ml_summary": ml_summary,
    }


@app.get("/api/sections")
def get_sections(db: Session = Depends(get_db)):
    sections = db.query(RailwaySection).order_by(RailwaySection.id).all()
    trains = db.query(TrainMovement).all()
    requests = db.query(MaintenanceRequest).filter(MaintenanceRequest.status != "Completed").all()
    latest_run = db.query(OptimizationRun).order_by(desc(OptimizationRun.created_at)).first()
    blocks = (
        db.query(ScheduledBlock).filter(ScheduledBlock.run_id == latest_run.id).all()
        if latest_run
        else []
    )

    out = []
    for s in sections:
        s_tr = [t for t in trains if t.section_id == s.id]
        s_req = [r for r in requests if r.section_id == s.id]
        s_blk = [b for b in blocks if b.section_id == s.id and b.status == "Scheduled"]
        shared = any(b.is_shared_block for b in s_blk)
        delayed = any(t.scheduled_delay_min > 0 for t in s_tr)
        max_risk = max((r.ml_risk_score or 0 for r in s_req), default=0)
        out.append(
            {
                "id": s.id,
                "name": s.name,
                "division": s.division,
                "from_station": s.from_station,
                "to_station": s.to_station,
                "from_km": s.from_km,
                "to_km": s.to_km,
                "length_km": s.length_km,
                "track_count": s.track_count,
                "electrified": s.electrified,
                "speed_limit_kmph": s.speed_limit_kmph,
                "criticality": s.criticality,
                "line_code": s.line_code,
                "from_lat": s.from_lat,
                "from_lng": s.from_lng,
                "to_lat": s.to_lat,
                "to_lng": s.to_lng,
                "request_count": len(s_req),
                "scheduled_block_count": len(s_blk),
                "has_shared_block": shared,
                "has_delayed_train": delayed,
                "max_risk_score": round(max_risk, 1),
                "trains": [
                    {
                        "id": t.id,
                        "train_number": t.train_number,
                        "train_name": t.train_name,
                        "train_type": t.train_type,
                        "direction": t.direction,
                        "entry_min": t.entry_min,
                        "exit_min": t.exit_min,
                        "scheduled_delay_min": t.scheduled_delay_min,
                        "priority_weight": t.priority_weight,
                    }
                    for t in sorted(s_tr, key=lambda x: x.entry_min)
                ],
                "scheduled_blocks": [
                    {
                        "request_id": b.request_id,
                        "start_min": b.start_min,
                        "end_min": b.end_min,
                        "is_shared_block": b.is_shared_block,
                        "block_group_id": b.block_group_id,
                        "assigned_crew_id": b.assigned_crew_id,
                        "assigned_equipment_id": b.assigned_equipment_id,
                    }
                    for b in sorted(s_blk, key=lambda x: x.start_min)
                ],
            }
        )
    return {"sections": out, "latest_run_id": latest_run.id if latest_run else None}


@app.get("/api/trains")
def get_trains(section_id: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(TrainMovement)
    if section_id:
        q = q.filter(TrainMovement.section_id == section_id)
    trains = q.order_by(TrainMovement.section_id, TrainMovement.entry_min).all()
    sec_map = {s.id: s.name for s in db.query(RailwaySection).all()}
    return {
        "trains": [
            {
                "id": t.id,
                "train_number": t.train_number,
                "train_name": t.train_name,
                "train_type": t.train_type,
                "section_id": t.section_id,
                "section_name": sec_map.get(t.section_id, t.section_id),
                "direction": t.direction,
                "entry_min": t.entry_min,
                "exit_min": t.exit_min,
                "scheduled_delay_min": t.scheduled_delay_min,
                "priority_weight": t.priority_weight,
            }
            for t in trains
        ]
    }


@app.get("/api/requests")
def list_requests(
    department: Optional[str] = None,
    section_id: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(MaintenanceRequest)
    if department and department != "ALL":
        q = q.filter(MaintenanceRequest.department == department)
    if section_id and section_id != "ALL":
        q = q.filter(MaintenanceRequest.section_id == section_id)
    if status and status != "ALL":
        q = q.filter(MaintenanceRequest.status == status)
    reqs = q.order_by(MaintenanceRequest.id).all()
    if search:
        s_low = search.lower()
        reqs = [
            r for r in reqs
            if s_low in r.id.lower()
            or s_low in r.title.lower()
            or s_low in r.task_type.lower()
            or s_low in r.section_id.lower()
        ]
    sec_map = {s.id: s.name for s in db.query(RailwaySection).all()}
    return {
        "requests": [
            {
                "id": r.id,
                "title": r.title,
                "department": r.department,
                "task_type": r.task_type,
                "section_id": r.section_id,
                "section_name": sec_map.get(r.section_id, r.section_id),
                "location_km": r.location_km,
                "planned_duration_min": r.planned_duration_min,
                "predicted_duration_min": r.predicted_duration_min,
                "uncertainty_buffer_min": r.uncertainty_buffer_min,
                "defect_severity": r.defect_severity,
                "asset_age_years": r.asset_age_years,
                "days_since_last_maint": r.days_since_last_maint,
                "deadline_days": r.deadline_days,
                "traffic_density_score": r.traffic_density_score,
                "base_priority": r.base_priority,
                "ml_risk_score": r.ml_risk_score,
                "ml_risk_drivers": r.ml_risk_drivers or [],
                "required_skill": r.required_skill,
                "required_equipment_type": r.required_equipment_type,
                "requires_ohe_isolation": r.requires_ohe_isolation,
                "requires_traffic_block": r.requires_traffic_block,
                "predecessor_id": r.predecessor_id,
                "earliest_start_min": r.earliest_start_min,
                "latest_end_min": r.latest_end_min,
                "status": r.status,
                "notes": r.notes,
            }
            for r in reqs
        ]
    }


@app.post("/api/requests", status_code=201)
def create_request(payload: MaintenanceRequestCreate, db: Session = Depends(get_db)):
    sec = db.query(RailwaySection).filter(RailwaySection.id == payload.section_id).first()
    if not sec:
        raise HTTPException(status_code=404, detail=f"Section {payload.section_id} not found.")

    default_skill = {"ENG": "Track Gang", "S&T": "Signal Tech", "TRD": "OHE Line"}[payload.department]
    loc_km = payload.location_km if payload.location_km is not None else round((sec.from_km + sec.to_km) / 2, 1)

    existing_ids = [r.id for r in db.query(MaintenanceRequest.id).all()]
    nums = []
    for rid in existing_ids:
        try:
            nums.append(int(rid.split("-")[1]))
        except Exception:
            pass
    next_num = (max(nums) + 1) if nums else 1
    new_id = f"REQ-{next_num:03d}"

    req = MaintenanceRequest(
        id=new_id,
        title=payload.title.strip(),
        department=payload.department,
        task_type=payload.task_type.strip(),
        section_id=payload.section_id,
        location_km=loc_km,
        planned_duration_min=payload.planned_duration_min,
        uncertainty_buffer_min=10 if payload.planned_duration_min >= 75 else 5,
        defect_severity=payload.defect_severity,
        asset_age_years=payload.asset_age_years,
        days_since_last_maint=payload.days_since_last_maint,
        deadline_days=payload.deadline_days,
        traffic_density_score=sec.criticality,
        base_priority=payload.base_priority,
        required_skill=payload.required_skill or default_skill,
        required_equipment_type=payload.required_equipment_type or None,
        requires_ohe_isolation=payload.requires_ohe_isolation or payload.department == "TRD",
        requires_traffic_block=payload.requires_traffic_block,
        predecessor_id=payload.predecessor_id or None,
        earliest_start_min=payload.earliest_start_min,
        latest_end_min=payload.latest_end_min,
        status="Pending",
        notes=payload.notes,
    )
    db.add(req)
    db.commit()
    ml_manager.train_and_score(db)
    db.refresh(req)
    return {"ok": True, "request": {"id": req.id, "ml_risk_score": req.ml_risk_score, "predicted_duration_min": req.predicted_duration_min}}


@app.patch("/api/requests/{request_id}")
def update_request(request_id: str, payload: MaintenanceRequestUpdate, db: Session = Depends(get_db)):
    req = db.query(MaintenanceRequest).filter(MaintenanceRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Maintenance request not found.")
    for field, val in payload.dict(exclude_unset=True).items():
        setattr(req, field, val)
    db.commit()
    ml_manager.train_and_score(db)
    db.refresh(req)
    return {"ok": True, "id": req.id, "status": req.status, "ml_risk_score": req.ml_risk_score}


@app.post("/api/requests/{request_id}/complete")
def complete_request(request_id: str, payload: CompleteRequestPayload, db: Session = Depends(get_db)):
    """Record actual execution duration to feed the continuous ML learning loop."""
    req = db.query(MaintenanceRequest).filter(MaintenanceRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Maintenance request not found.")
    req.status = "Completed"
    if payload.notes:
        req.notes = (req.notes or "") + f" | Actual: {payload.actual_duration_min}m ({payload.notes})"

    hist = ExecutionHistory(
        request_id=req.id,
        department=req.department,
        task_type=req.task_type,
        section_id=req.section_id,
        planned_duration_min=req.planned_duration_min,
        actual_duration_min=payload.actual_duration_min,
        defect_severity=req.defect_severity,
        asset_age_years=req.asset_age_years,
        days_since_last_maint=req.days_since_last_maint,
        traffic_density_score=req.traffic_density_score,
        requires_ohe_isolation=req.requires_ohe_isolation,
        had_weather_impact=payload.had_weather_impact,
        completed_on_time=(payload.actual_duration_min <= req.planned_duration_min * 1.15),
    )
    db.add(hist)
    db.commit()
    ml_summary = ml_manager.train_and_score(db)
    return {
        "ok": True,
        "message": f"Recorded actual duration ({payload.actual_duration_min} min) for {req.id} and retrained ML models.",
        "ml_summary": ml_summary,
    }


@app.get("/api/resources")
def get_resources(db: Session = Depends(get_db)):
    crews = db.query(Crew).order_by(Crew.id).all()
    equipment = db.query(Equipment).order_by(Equipment.id).all()
    latest_run = db.query(OptimizationRun).order_by(desc(OptimizationRun.created_at)).first()
    blocks = (
        db.query(ScheduledBlock).filter(ScheduledBlock.run_id == latest_run.id, ScheduledBlock.status == "Scheduled").all()
        if latest_run
        else []
    )
    horizon_len = max(1, (latest_run.horizon_end_min - latest_run.horizon_start_min) if latest_run else 420)

    crew_usage: Dict[str, List[ScheduledBlock]] = {}
    eq_usage: Dict[str, List[ScheduledBlock]] = {}
    for b in blocks:
        if b.assigned_crew_id:
            crew_usage.setdefault(b.assigned_crew_id, []).append(b)
        if b.assigned_equipment_id:
            eq_usage.setdefault(b.assigned_equipment_id, []).append(b)

    return {
        "latest_run_id": latest_run.id if latest_run else None,
        "crews": [
            {
                "id": c.id,
                "name": c.name,
                "department": c.department,
                "skills": c.skills,
                "base_station": c.base_station,
                "headcount": c.headcount,
                "ohe_certified": c.ohe_certified,
                "is_available": c.is_available,
                "assigned_count": len(crew_usage.get(c.id, [])),
                "busy_min": sum(b.end_min - b.start_min for b in crew_usage.get(c.id, [])),
                "utilization_pct": round(
                    min(100.0, sum(b.end_min - b.start_min for b in crew_usage.get(c.id, [])) / horizon_len * 100.0), 1
                ),
                "assignments": [
                    {"request_id": b.request_id, "section_id": b.section_id, "start_min": b.start_min, "end_min": b.end_min}
                    for b in sorted(crew_usage.get(c.id, []), key=lambda x: x.start_min)
                ],
            }
            for c in crews
        ],
        "equipment": [
            {
                "id": e.id,
                "name": e.name,
                "equipment_type": e.equipment_type,
                "department": e.department,
                "home_station": e.home_station,
                "condition_score": e.condition_score,
                "is_available": e.is_available,
                "assigned_count": len(eq_usage.get(e.id, [])),
                "busy_min": sum(b.end_min - b.start_min for b in eq_usage.get(e.id, [])),
                "utilization_pct": round(
                    min(100.0, sum(b.end_min - b.start_min for b in eq_usage.get(e.id, [])) / horizon_len * 100.0), 1
                ),
            }
            for e in equipment
        ],
    }


@app.get("/api/compatibility")
def get_compatibility(db: Session = Depends(get_db)):
    return analyze_compatibility_graph(db)


@app.get("/api/ml/summary")
def get_ml_summary(db: Session = Depends(get_db)):
    return ml_manager.ensure_trained(db)


@app.post("/api/ml/retrain")
def retrain_ml(db: Session = Depends(get_db)):
    summary = ml_manager.train_and_score(db)
    return {"ok": True, "summary": summary}


@app.post("/api/optimize")
def run_optimize_endpoint(payload: OptimizePayload, db: Session = Depends(get_db)):
    run = _create_optimization_run(
        db=db,
        name=payload.name or f"{payload.algorithm} Corridor Plan",
        algorithm=payload.algorithm,
        horizon_start_min=payload.horizon_start_min,
        horizon_end_min=payload.horizon_end_min,
        weights=payload.weights.dict(),
        enable_compatibility=payload.enable_compatibility,
        enable_uncertainty_buffer=payload.enable_uncertainty_buffer,
        enable_ml_priority=payload.enable_ml_priority,
        max_requests=payload.max_requests,
    )
    return _serialize_run(run, include_blocks=True, db=db)


@app.get("/api/runs")
def list_runs(limit: int = Query(15, ge=1, le=50), db: Session = Depends(get_db)):
    runs = db.query(OptimizationRun).order_by(desc(OptimizationRun.created_at)).limit(limit).all()
    return {"runs": [_serialize_run(r, include_blocks=False) for r in runs]}


@app.get("/api/runs/latest")
def get_latest_run(db: Session = Depends(get_db)):
    run = db.query(OptimizationRun).order_by(desc(OptimizationRun.created_at)).first()
    if not run:
        raise HTTPException(status_code=404, detail="No optimization runs yet.")
    return _serialize_run(run, include_blocks=True, db=db)


@app.get("/api/runs/{run_id}")
def get_run(run_id: str, db: Session = Depends(get_db)):
    run = db.query(OptimizationRun).filter(OptimizationRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=404, detail="Optimization run not found.")
    return _serialize_run(run, include_blocks=True, db=db)


@app.post("/api/runs/{run_id}/decision")
def decide_run(run_id: str, payload: ApprovalPayload, db: Session = Depends(get_db)):
    run = db.query(OptimizationRun).filter(OptimizationRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=404, detail="Optimization run not found.")
    if payload.decision == "Approved" and not run.validation_passed:
        raise HTTPException(
            status_code=400,
            detail="Cannot approve a schedule with failed hard safety constraints. Re-optimize first.",
        )
    run.approval_status = payload.decision
    log = ApprovalAuditLog(
        run_id=run_id,
        actor_name=payload.actor_name.strip(),
        actor_role=payload.actor_role.strip(),
        decision=payload.decision,
        comment=payload.comment.strip(),
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return {
        "ok": True,
        "run_id": run_id,
        "approval_status": run.approval_status,
        "audit_entry": {
            "id": log.id,
            "run_id": log.run_id,
            "actor_name": log.actor_name,
            "actor_role": log.actor_role,
            "decision": log.decision,
            "comment": log.comment,
            "created_at": log.created_at.isoformat() + "Z",
        },
    }


@app.post("/api/simulate")
def simulate_endpoint(payload: SimulatePayload, db: Session = Depends(get_db)):
    if payload.base_run_id:
        base_run = db.query(OptimizationRun).filter(OptimizationRun.id == payload.base_run_id).first()
    else:
        base_run = db.query(OptimizationRun).order_by(desc(OptimizationRun.created_at)).first()
    if not base_run:
        raise HTTPException(status_code=404, detail="No base optimization run available.")

    try:
        res = simulate_and_replan(
            db=db,
            base_run=base_run,
            disruption_type=payload.disruption_type,
            target_id=payload.target_id,
            magnitude_min=payload.magnitude_min,
            description=payload.description,
            w_schedule_change=payload.w_schedule_change,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    db.add(
        ApprovalAuditLog(
            run_id=res["revised_run_id"],
            actor_name="Disruption Simulator",
            actor_role="SimPy / Disruption Agent",
            decision="Simulated",
            comment=res["description"],
        )
    )
    db.commit()
    return res


@app.get("/api/disruptions")
def list_disruptions(db: Session = Depends(get_db)):
    events = db.query(DisruptionEvent).order_by(desc(DisruptionEvent.created_at)).limit(20).all()
    return {
        "events": [
            {
                "id": e.id,
                "base_run_id": e.base_run_id,
                "revised_run_id": e.revised_run_id,
                "disruption_type": e.disruption_type,
                "target_id": e.target_id,
                "target_label": e.target_label,
                "magnitude_min": e.magnitude_min,
                "description": e.description,
                "impacted_requests": e.impacted_requests,
                "diff_summary": e.diff_summary,
                "task_diffs": e.task_diffs,
                "created_at": e.created_at.isoformat() + "Z",
            }
            for e in events
        ]
    }


@app.get("/api/audit-logs")
def get_audit_logs(db: Session = Depends(get_db)):
    logs = db.query(ApprovalAuditLog).order_by(desc(ApprovalAuditLog.created_at)).limit(50).all()
    return {
        "logs": [
            {
                "id": l.id,
                "run_id": l.run_id,
                "actor_name": l.actor_name,
                "actor_role": l.actor_role,
                "decision": l.decision,
                "comment": l.comment,
                "created_at": l.created_at.isoformat() + "Z",
            }
            for l in logs
        ]
    }


@app.post("/api/benchmarks/run")
def run_benchmarks_endpoint(payload: BenchmarkPayload, db: Session = Depends(get_db)):
    return run_benchmark_suite(
        db=db,
        scenario_count=payload.scenario_count,
        horizon_end_min=payload.horizon_end_min,
    )


@app.get("/api/benchmarks/latest")
def get_latest_benchmark(db: Session = Depends(get_db)):
    row = db.query(BenchmarkRun).order_by(desc(BenchmarkRun.created_at)).first()
    if not row:
        return None
    return {
        "id": row.id,
        "scenario_count": row.scenario_count,
        "horizon_end_min": row.horizon_end_min,
        "results": row.results,
        "ablation": row.ablation,
        "created_at": row.created_at.isoformat() + "Z",
    }


@app.post("/api/dataset/reset")
def reset_dataset(db: Session = Depends(get_db)):
    summary = seed_database(db, force=True)
    ml_manager.train_and_score(db)
    run = _create_optimization_run(
        db=db,
        name="Reset Baseline Night Corridor Plan",
        algorithm="RAILNEXUS_CPSAT",
        horizon_start_min=DEFAULT_HORIZON_START,
        horizon_end_min=DEFAULT_HORIZON_END,
        weights=DEFAULT_WEIGHTS,
        enable_compatibility=True,
        enable_uncertainty_buffer=True,
        enable_ml_priority=True,
        max_requests=100,
        actor="Dataset Reset",
    )
    return {"ok": True, "seed": summary, "run_id": run.id}
