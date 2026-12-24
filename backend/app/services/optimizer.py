"""
Core RAILNEXUS optimization engine powered by Google OR-Tools CP-SAT.

Implements three comparable scheduling approaches on identical inputs:
1. GREEDY (Baseline 1): Priority-ordered greedy earliest-slot placement without co-location.
2. STANDARD_CPSAT (Baseline 2): Exact CP-SAT with strict 1-task-per-section non-overlap,
   no ML risk scoring, and no uncertainty duration buffer.
3. RAILNEXUS_CPSAT (Proposed): Exact CP-SAT with compatibility-aware shared block
   co-location, ML risk priorities, uncertainty duration buffers, crew & equipment
   disjunctive constraints, task precedence DAG, and stability-weighted replanning.
"""
import math
import time
from typing import Any, Dict, List, Optional, Tuple
from ortools.sat.python import cp_model
from sqlalchemy.orm import Session

from ..models import (
    CompatibilityRule,
    Crew,
    Equipment,
    MaintenanceRequest,
    RailwaySection,
    TrainMovement,
)
from .compatibility import build_rule_map, check_pair_compatibility

TICK = 5  # 5-minute discrete ticks

BASE_PRIORITY_VALUE = {
    "Critical": 95,
    "High": 75,
    "Medium": 52,
    "Low": 30,
}


def _ceil_tick(minutes: float) -> int:
    return int(math.ceil(minutes / TICK))


def _floor_tick(minutes: float) -> int:
    return int(math.floor(minutes / TICK))


def _merged_interval_length(intervals: List[Tuple[int, int]]) -> int:
    if not intervals:
        return 0
    sorted_iv = sorted(intervals, key=lambda x: x[0])
    cur_s, cur_e = sorted_iv[0]
    total = 0
    for s, e in sorted_iv[1:]:
        if s <= cur_e:
            cur_e = max(cur_e, e)
        else:
            total += cur_e - cur_s
            cur_s, cur_e = s, e
    total += cur_e - cur_s
    return total


def _compute_train_impact(
    section_trains: List[TrainMovement], start_min: int, end_min: int
) -> Tuple[List[Dict[str, Any]], int]:
    """
    Calculate headway buffer impact (minutes) around nearby train movements.
    Hard clearance guarantees 0 direct overlap; tight (<20 min) clearance incurs
    a realistic caution/headway ripple penalty in minutes.
    """
    affected = []
    penalty_min = 0
    for tr in section_trains:
        t_start = tr.entry_min + tr.scheduled_delay_min
        t_end = tr.exit_min + tr.scheduled_delay_min
        if start_min < t_end and end_min > t_start:
            overlap = min(end_min, t_end) - max(start_min, t_start)
            affected.append(
                {
                    "train_id": tr.id,
                    "train_number": tr.train_number,
                    "train_name": tr.train_name,
                    "impact_type": "overlap",
                    "minutes": overlap,
                }
            )
            penalty_min += overlap * 2
        else:
            gap = min(abs(start_min - t_end), abs(t_start - end_min))
            if gap < 20:
                caution_min = max(1, (20 - gap) // 2)
                # Weighted slightly higher for Superfast/Express trains
                if tr.priority_weight >= 8:
                    caution_min += 2
                affected.append(
                    {
                        "train_id": tr.id,
                        "train_number": tr.train_number,
                        "train_name": tr.train_name,
                        "impact_type": "headway_caution",
                        "minutes": caution_min,
                    }
                )
                penalty_min += caution_min
    return affected, penalty_min


def _assign_block_groups(
    blocks: List[Dict[str, Any]],
    req_by_id: Dict[str, MaintenanceRequest],
    rule_map: dict,
) -> int:
    """
    Identify overlapping compatible blocks on the same section and assign
    shared possession group IDs (BLK-GRP-XX). Returns count of shared groups.
    """
    by_sec: Dict[str, List[Dict[str, Any]]] = {}
    for blk in blocks:
        if blk["status"] == "Scheduled":
            by_sec.setdefault(blk["section_id"], []).append(blk)

    grp_counter = 1
    for sec_id, sec_blocks in by_sec.items():
        sec_blocks.sort(key=lambda b: (b["start_min"], b["end_min"]))
        visited = set()
        for i in range(len(sec_blocks)):
            if i in visited:
                continue
            cluster = [sec_blocks[i]]
            visited.add(i)
            for j in range(i + 1, len(sec_blocks)):
                if j in visited:
                    continue
                cand = sec_blocks[j]
                if any(
                    cand["start_min"] < m["end_min"] and cand["end_min"] > m["start_min"]
                    for m in cluster
                ):
                    req_cand = req_by_id[cand["request_id"]]
                    ok = all(
                        check_pair_compatibility(req_cand, req_by_id[m["request_id"]], rule_map)["compatible"]
                        for m in cluster
                    )
                    if ok:
                        cluster.append(cand)
                        visited.add(j)
            if len(cluster) >= 2:
                gid = f"BLK-{sec_id.replace('SEC-', '')}-G{grp_counter:02d}"
                grp_counter += 1
                depts = sorted({req_by_id[b["request_id"]].department for b in cluster})
                note = (
                    f"Co-located {' + '.join(depts)} shared possession ({len(cluster)} tasks) "
                    f"verified under approved compatibility rules."
                )
                for b in cluster:
                    b["block_group_id"] = gid
                    b["is_shared_block"] = True
                    b["compatibility_note"] = note
    return grp_counter - 1


def _finalize_metrics(
    blocks: List[Dict[str, Any]],
    requests: List[MaintenanceRequest],
    crews: List[Crew],
    equipment: List[Equipment],
    horizon_start_min: int,
    horizon_end_min: int,
    previous_blocks: Optional[Dict[str, Dict[str, Any]]] = None,
    rule_map: Optional[dict] = None,
) -> Dict[str, Any]:
    req_by_id = {r.id: r for r in requests}
    shared_groups = _assign_block_groups(blocks, req_by_id, rule_map or {})

    # Merged section downtime (so co-located compatible work saves track possession!)
    sec_intervals: Dict[str, List[Tuple[int, int]]] = {}
    crew_busy = 0
    eq_busy = 0
    train_disruption_total = 0
    scheduled_count = 0
    deferred_count = 0
    schedule_changes = 0

    crew_usage_map: Dict[str, List[Tuple[int, int]]] = {}
    eq_usage_map: Dict[str, List[Tuple[int, int]]] = {}

    for blk in blocks:
        if blk["status"] == "Scheduled":
            scheduled_count += 1
            sec_intervals.setdefault(blk["section_id"], []).append((blk["start_min"], blk["end_min"]))
            dur = blk["end_min"] - blk["start_min"]
            if blk.get("assigned_crew_id"):
                crew_busy += dur
                crew_usage_map.setdefault(blk["assigned_crew_id"], []).append((blk["start_min"], blk["end_min"]))
            if blk.get("assigned_equipment_id"):
                eq_busy += dur
                eq_usage_map.setdefault(blk["assigned_equipment_id"], []).append((blk["start_min"], blk["end_min"]))
            train_disruption_total += blk.get("train_delay_min", 0)
        else:
            deferred_count += 1

        if previous_blocks and blk["request_id"] in previous_blocks:
            prev = previous_blocks[blk["request_id"]]
            if prev["status"] != blk["status"] or prev["start_min"] != blk["start_min"]:
                schedule_changes += 1

    # Count conflicts independently
    conflicts = 0
    for ivs in crew_usage_map.values():
        s_ivs = sorted(ivs)
        for a, b in zip(s_ivs, s_ivs[1:]):
            if b[0] < a[1]:
                conflicts += 1
    for ivs in eq_usage_map.values():
        s_ivs = sorted(ivs)
        for a, b in zip(s_ivs, s_ivs[1:]):
            if b[0] < a[1]:
                conflicts += 1

    total_downtime = sum(_merged_interval_length(ivs) for ivs in sec_intervals.values())
    horizon_len = max(1, horizon_end_min - horizon_start_min)
    avail_crews = max(1, sum(1 for c in crews if c.is_available))
    avail_eq = max(1, sum(1 for e in equipment if e.is_available))

    # Peak practical utilization relative to available shift window
    crew_util = round(min(100.0, (crew_busy / (avail_crews * horizon_len)) * 100.0), 1)
    eq_util = round(min(100.0, (eq_busy / (avail_eq * horizon_len)) * 100.0), 1)

    return {
        "total_requests": len(requests),
        "scheduled_count": scheduled_count,
        "deferred_count": deferred_count,
        "shared_block_count": shared_groups,
        "total_downtime_min": total_downtime,
        "train_disruption_min": train_disruption_total,
        "resource_conflicts": conflicts,
        "schedule_changes": schedule_changes,
        "crew_utilization_pct": crew_util,
        "equipment_utilization_pct": eq_util,
    }


def _greedy_schedule(
    requests: List[MaintenanceRequest],
    trains_by_sec: Dict[str, List[TrainMovement]],
    crews: List[Crew],
    equipment: List[Equipment],
    rule_map: dict,
    horizon_start_min: int,
    horizon_end_min: int,
    enable_uncertainty_buffer: bool,
    enable_ml_priority: bool,
) -> Tuple[List[Dict[str, Any]], float, str]:
    """Baseline 1: Simple priority-ordered greedy scheduler (no compatibility grouping)."""
    t0 = time.perf_counter()

    def prio_key(r: MaintenanceRequest):
        score = r.ml_risk_score if (enable_ml_priority and r.ml_risk_score is not None) else BASE_PRIORITY_VALUE.get(r.base_priority, 50)
        return (-score, r.deadline_days, r.id)

    sorted_reqs = sorted(requests, key=prio_key)
    sec_busy: Dict[str, List[Tuple[int, int]]] = {}
    crew_busy: Dict[str, List[Tuple[int, int]]] = {}
    eq_busy: Dict[str, List[Tuple[int, int]]] = {}
    scheduled_end: Dict[str, int] = {}

    def overlaps_any(ivs: List[Tuple[int, int]], s: int, e: int) -> bool:
        return any(s < ie and e > is_ for is_, ie in ivs)

    blocks = []
    for req in sorted_reqs:
        eff_dur = int(req.planned_duration_min) + (int(req.uncertainty_buffer_min) if enable_uncertainty_buffer else 0)
        eff_dur = _ceil_tick(eff_dur) * TICK
        e_start = max(horizon_start_min, req.earliest_start_min)
        if req.predecessor_id and req.predecessor_id in scheduled_end:
            e_start = max(e_start, scheduled_end[req.predecessor_id])
        l_end = min(horizon_end_min, req.latest_end_min)

        sec_tr = trains_by_sec.get(req.section_id, [])
        tr_ivs = [(t.entry_min + t.scheduled_delay_min, t.exit_min + t.scheduled_delay_min) for t in sec_tr]

        elig_crews = [
            c for c in crews
            if c.is_available and c.department == req.department and (not req.requires_ohe_isolation or c.ohe_certified)
        ]
        elig_eq = [
            e for e in equipment
            if e.is_available and e.equipment_type == req.required_equipment_type
        ] if req.required_equipment_type else []

        placed = False
        for s in range(e_start, l_end - eff_dur + 1, TICK):
            e = s + eff_dur
            if overlaps_any(tr_ivs, s, e):
                continue
            if overlaps_any(sec_busy.get(req.section_id, []), s, e):
                continue
            chosen_crew = None
            for c in elig_crews:
                if s >= c.available_from_min and e <= c.available_to_min and not overlaps_any(crew_busy.get(c.id, []), s, e):
                    chosen_crew = c
                    break
            if not chosen_crew:
                continue
            chosen_eq = None
            if elig_eq:
                for eq in elig_eq:
                    if s >= eq.available_from_min and e <= eq.available_to_min and not overlaps_any(eq_busy.get(eq.id, []), s, e):
                        chosen_eq = eq
                        break
                if not chosen_eq:
                    continue
            sec_busy.setdefault(req.section_id, []).append((s, e))
            crew_busy.setdefault(chosen_crew.id, []).append((s, e))
            if chosen_eq:
                eq_busy.setdefault(chosen_eq.id, []).append((s, e))
            scheduled_end[req.id] = e
            affected, tdelay = _compute_train_impact(sec_tr, s, e)
            blocks.append(
                {
                    "request_id": req.id,
                    "section_id": req.section_id,
                    "block_group_id": None,
                    "is_shared_block": False,
                    "start_min": s,
                    "end_min": e,
                    "effective_duration_min": eff_dur,
                    "assigned_crew_id": chosen_crew.id,
                    "assigned_equipment_id": chosen_eq.id if chosen_eq else None,
                    "affected_trains": affected,
                    "train_delay_min": tdelay,
                    "compatibility_note": "Greedy sequential placement (no co-location evaluation).",
                    "explanation": f"Baseline greedy first-fit at {_fmt_min(s)}–{_fmt_min(e)} using {chosen_crew.id}.",
                    "status": "Scheduled",
                }
            )
            placed = True
            break

        if not placed:
            blocks.append(
                {
                    "request_id": req.id,
                    "section_id": req.section_id,
                    "block_group_id": None,
                    "is_shared_block": False,
                    "start_min": horizon_start_min,
                    "end_min": horizon_start_min,
                    "effective_duration_min": eff_dur,
                    "assigned_crew_id": None,
                    "assigned_equipment_id": None,
                    "affected_trains": [],
                    "train_delay_min": 0,
                    "compatibility_note": "No conflict-free single slot found in horizon.",
                    "explanation": "Deferred to next planning window due to train or resource contention.",
                    "status": "Deferred",
                }
            )

    runtime_ms = (time.perf_counter() - t0) * 1000.0
    return blocks, round(runtime_ms, 1), "GREEDY_DONE"


def _fmt_min(m: int) -> str:
    m_clamped = max(0, int(m))
    return f"{(m_clamped // 60) % 24:02d}:{m_clamped % 60:02d}"


def run_optimization(
    db: Session,
    algorithm: str = "RAILNEXUS_CPSAT",
    horizon_start_min: int = 0,
    horizon_end_min: int = 420,
    weights: Optional[Dict[str, int]] = None,
    enable_compatibility: bool = True,
    enable_uncertainty_buffer: bool = True,
    enable_ml_priority: bool = True,
    max_requests: int = 100,
    requests_override: Optional[List[MaintenanceRequest]] = None,
    trains_override: Optional[List[TrainMovement]] = None,
    crews_override: Optional[List[Crew]] = None,
    equipment_override: Optional[List[Equipment]] = None,
    previous_blocks: Optional[Dict[str, Dict[str, Any]]] = None,
    duration_overrides: Optional[Dict[str, int]] = None,
    time_limit_sec: float = 4.0,
) -> Dict[str, Any]:
    weights = weights or {
        "w_train_disruption": 10,
        "w_downtime": 3,
        "w_resource_conflict": 25,
        "w_schedule_change": 8,
    }
    w_td = int(weights.get("w_train_disruption", 10))
    w_dt = int(weights.get("w_downtime", 3))
    w_rc = int(weights.get("w_resource_conflict", 25))
    w_sc = int(weights.get("w_schedule_change", 8))

    requests = requests_override if requests_override is not None else (
        db.query(MaintenanceRequest)
        .filter(MaintenanceRequest.status != "Completed")
        .order_by(MaintenanceRequest.id)
        .limit(max_requests)
        .all()
    )
    trains = trains_override if trains_override is not None else db.query(TrainMovement).all()
    crews = crews_override if crews_override is not None else db.query(Crew).all()
    equipment = equipment_override if equipment_override is not None else db.query(Equipment).all()
    rules = db.query(CompatibilityRule).all()
    rule_map = build_rule_map(rules)

    trains_by_sec: Dict[str, List[TrainMovement]] = {}
    for t in trains:
        trains_by_sec.setdefault(t.section_id, []).append(t)

    if algorithm == "GREEDY":
        blocks, runtime_ms, status_str = _greedy_schedule(
            requests=requests,
            trains_by_sec=trains_by_sec,
            crews=crews,
            equipment=equipment,
            rule_map=rule_map,
            horizon_start_min=horizon_start_min,
            horizon_end_min=horizon_end_min,
            enable_uncertainty_buffer=False,
            enable_ml_priority=False,
        )
        metrics = _finalize_metrics(
            blocks, requests, crews, equipment, horizon_start_min, horizon_end_min, previous_blocks, rule_map
        )
        obj_val = float(
            metrics["scheduled_count"] * 100
            - metrics["train_disruption_min"] * w_td
            - metrics["total_downtime_min"] * 0.1 * w_dt
        )
        return {
            "solver_status": status_str,
            "objective_value": round(obj_val, 1),
            "runtime_ms": runtime_ms,
            "blocks": blocks,
            "metrics": metrics,
        }

    # CP-SAT Formulation (STANDARD_CPSAT vs RAILNEXUS_CPSAT)
    use_compat = enable_compatibility if algorithm == "RAILNEXUS_CPSAT" else False
    use_buffer = enable_uncertainty_buffer if algorithm == "RAILNEXUS_CPSAT" else False
    use_ml = enable_ml_priority if algorithm == "RAILNEXUS_CPSAT" else False

    t0 = time.perf_counter()
    model = cp_model.CpModel()
    h_ticks = _floor_tick(horizon_end_min - horizon_start_min)
    req_by_id = {r.id: r for r in requests}

    # Variables per request
    present: Dict[str, cp_model.IntVar] = {}
    start_v: Dict[str, cp_model.IntVar] = {}
    end_v: Dict[str, cp_model.IntVar] = {}
    interval_v: Dict[str, cp_model.IntervalVar] = {}
    dur_ticks: Dict[str, int] = {}

    crew_assign: Dict[Tuple[str, str], cp_model.IntVar] = {}
    crew_intervals: Dict[str, List[cp_model.IntervalVar]] = {c.id: [] for c in crews}
    eq_assign: Dict[Tuple[str, str], cp_model.IntVar] = {}
    eq_intervals: Dict[str, List[cp_model.IntervalVar]] = {e.id: [] for e in equipment}
    sec_reqs: Dict[str, List[str]] = {}

    obj_terms = []

    for req in requests:
        rid = req.id
        base_dur = duration_overrides.get(rid, req.planned_duration_min) if duration_overrides else req.planned_duration_min
        eff_min = int(base_dur) + (int(req.uncertainty_buffer_min) if use_buffer else 0)
        dt = max(1, _ceil_tick(eff_min))
        dur_ticks[rid] = dt

        lb = max(0, _ceil_tick(req.earliest_start_min - horizon_start_min))
        ub = min(h_ticks, _floor_tick(req.latest_end_min - horizon_start_min))
        if ub - lb < dt:
            # Allow horizon placement or deferral cleanly
            lb = 0
            ub = h_ticks

        p = model.NewBoolVar(f"p_{rid}")
        s = model.NewIntVar(lb, max(lb, ub - dt if ub >= dt else lb), f"s_{rid}")
        e = model.NewIntVar(lb, max(lb, ub), f"e_{rid}")
        iv = model.NewOptionalIntervalVar(s, dt, e, p, f"iv_{rid}")

        present[rid] = p
        start_v[rid] = s
        end_v[rid] = e
        interval_v[rid] = iv
        sec_reqs.setdefault(req.section_id, []).append(rid)

        # Eligible crews
        elig_crews = [
            c for c in crews
            if c.is_available
            and c.department == req.department
            and (not req.requires_ohe_isolation or c.ohe_certified)
            and (c.available_to_min - c.available_from_min >= dt * TICK)
        ]
        # Prefer skill-matching crews when available
        skill_matched = [c for c in elig_crews if req.required_skill in (c.skills or [])]
        if skill_matched:
            elig_crews = skill_matched

        if not elig_crews:
            model.Add(p == 0)
        else:
            c_lits = []
            for c in elig_crews:
                lit = model.NewBoolVar(f"c_{rid}_{c.id}")
                crew_assign[(rid, c.id)] = lit
                c_lits.append(lit)
                c_lb = max(0, _ceil_tick(c.available_from_min - horizon_start_min))
                c_ub = min(h_ticks, _floor_tick(c.available_to_min - horizon_start_min))
                model.Add(s >= c_lb).OnlyEnforceIf(lit)
                model.Add(e <= c_ub).OnlyEnforceIf(lit)
                c_iv = model.NewOptionalIntervalVar(s, dt, e, lit, f"civ_{rid}_{c.id}")
                crew_intervals[c.id].append(c_iv)
            model.Add(sum(c_lits) == p)

        # Eligible equipment
        if req.required_equipment_type:
            elig_eq = [
                eq for eq in equipment
                if eq.is_available and eq.equipment_type == req.required_equipment_type
            ]
            if not elig_eq:
                model.Add(p == 0)
            else:
                e_lits = []
                for eq in elig_eq:
                    lit = model.NewBoolVar(f"e_{rid}_{eq.id}")
                    eq_assign[(rid, eq.id)] = lit
                    e_lits.append(lit)
                    eq_iv = model.NewOptionalIntervalVar(s, dt, e, lit, f"eiv_{rid}_{eq.id}")
                    eq_intervals[eq.id].append(eq_iv)
                model.Add(sum(e_lits) == p)

        # Priority reward (scaled for integer CP-SAT)
        prio_score = (
            int(round(req.ml_risk_score * 10))
            if (use_ml and req.ml_risk_score is not None)
            else BASE_PRIORITY_VALUE.get(req.base_priority, 50) * 10
        )
        # Penalize unscheduled proportionally to w_rc + priority
        obj_terms.append((prio_score + w_rc * 22) * p)

        # Small preference for earlier feasible slots (improves operational predictability)
        earliness_bonus = model.NewIntVar(0, h_ticks, f"early_{rid}")
        model.Add(earliness_bonus == h_ticks - s).OnlyEnforceIf(p)
        model.Add(earliness_bonus == 0).OnlyEnforceIf(p.Not())
        obj_terms.append(earliness_bonus * 1)

        # Headway cushion penalty around high-priority trains
        sec_tr = trains_by_sec.get(req.section_id, [])
        for idx_t, tr in enumerate(sec_tr):
            t_s = _floor_tick((tr.entry_min + tr.scheduled_delay_min) - horizon_start_min)
            t_e = _ceil_tick((tr.exit_min + tr.scheduled_delay_min) - horizon_start_min)
            if t_e <= 0 or t_s >= h_ticks:
                continue
            # Hard clearance: maintenance MUST NOT overlap train movement
            fs = max(0, t_s)
            fe = min(h_ticks, t_e)
            if fe > fs:
                before = model.NewBoolVar(f"bf_{rid}_{idx_t}")
                model.Add(e <= fs).OnlyEnforceIf([p, before])
                model.Add(s >= fe).OnlyEnforceIf([p, before.Not()])

            # Soft headway caution penalty if within 15 min (3 ticks) of train passage
            pad = 3
            ps = max(0, t_s - pad)
            pe = min(h_ticks, t_e + pad)
            if pe > ps and tr.priority_weight >= 7:
                clear_before = model.NewBoolVar(f"cb_{rid}_{idx_t}")
                clear_after = model.NewBoolVar(f"ca_{rid}_{idx_t}")
                in_caution = model.NewBoolVar(f"cau_{rid}_{idx_t}")
                model.Add(e <= ps).OnlyEnforceIf(clear_before)
                model.Add(s >= pe).OnlyEnforceIf(clear_after)
                model.AddBoolOr([p.Not(), clear_before, clear_after, in_caution])
                obj_terms.append(-w_td * 6 * in_caution)

        # Schedule stability penalty when replanning after disruption
        if previous_blocks and rid in previous_blocks and previous_blocks[rid]["status"] == "Scheduled":
            prev_s = _floor_tick(previous_blocks[rid]["start_min"] - horizon_start_min)
            if 0 <= prev_s <= h_ticks:
                same_slot = model.NewBoolVar(f"same_{rid}")
                model.Add(s == prev_s).OnlyEnforceIf([p, same_slot])
                model.Add(same_slot == 0).OnlyEnforceIf(p.Not())
                obj_terms.append(w_sc * 35 * same_slot)
            prev_cid = previous_blocks[rid].get("assigned_crew_id")
            if prev_cid and (rid, prev_cid) in crew_assign:
                obj_terms.append(w_sc * 12 * crew_assign[(rid, prev_cid)])
            prev_eid = previous_blocks[rid].get("assigned_equipment_id")
            if prev_eid and (rid, prev_eid) in eq_assign:
                obj_terms.append(w_sc * 8 * eq_assign[(rid, prev_eid)])

    # Disjunctive resource constraints (no crew or equipment double-booking)
    for ivs in crew_intervals.values():
        if len(ivs) > 1:
            model.AddNoOverlap(ivs)
    for ivs in eq_intervals.values():
        if len(ivs) > 1:
            model.AddNoOverlap(ivs)

    # Precedence DAG constraints
    for req in requests:
        if req.predecessor_id and req.predecessor_id in present:
            pred = req.predecessor_id
            model.AddImplication(present[req.id], present[pred])
            model.Add(start_v[req.id] >= end_v[pred]).OnlyEnforceIf([present[req.id], present[pred]])

    # Section constraints: strict no-overlap vs compatibility-aware co-location
    for sec_id, rids in sec_reqs.items():
        if len(rids) <= 1:
            continue
        if not use_compat:
            model.AddNoOverlap([interval_v[r] for r in rids])
        else:
            for i in range(len(rids)):
                for j in range(i + 1, len(rids)):
                    ra, rb = rids[i], rids[j]
                    compat = check_pair_compatibility(req_by_id[ra], req_by_id[rb], rule_map)["compatible"]
                    if not compat:
                        # Hard separation: incompatible tasks MUST NOT share the same section window
                        a_before_b = model.NewBoolVar(f"ord_{ra}_{rb}")
                        model.Add(end_v[ra] <= start_v[rb]).OnlyEnforceIf([present[ra], present[rb], a_before_b])
                        model.Add(end_v[rb] <= start_v[ra]).OnlyEnforceIf([present[ra], present[rb], a_before_b.Not()])
                    else:
                        # Encourage co-location to minimize total section possession downtime!
                        ov_a = model.NewBoolVar(f"ova_{ra}_{rb}")
                        ov_b = model.NewBoolVar(f"ovb_{ra}_{rb}")
                        shared = model.NewBoolVar(f"sh_{ra}_{rb}")
                        model.Add(start_v[ra] < end_v[rb]).OnlyEnforceIf(ov_a)
                        model.Add(start_v[rb] < end_v[ra]).OnlyEnforceIf(ov_b)
                        model.Add(shared <= present[ra])
                        model.Add(shared <= present[rb])
                        model.Add(shared <= ov_a)
                        model.Add(shared <= ov_b)
                        # Bonus proportional to w_downtime (sharing saves line possession!)
                        shorter = min(dur_ticks[ra], dur_ticks[rb])
                        obj_terms.append((w_dt * shorter * 8 + 120) * shared)

    model.Maximize(sum(obj_terms))

    # Warm-start hint when replanning for faster convergence and lower churn
    if previous_blocks:
        for rid, pb in previous_blocks.items():
            if rid in present and pb.get("status") == "Scheduled":
                prev_s = _floor_tick(pb["start_min"] - horizon_start_min)
                if 0 <= prev_s <= h_ticks:
                    model.AddHint(start_v[rid], prev_s)
                    model.AddHint(present[rid], 1)

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = time_limit_sec
    solver.parameters.num_search_workers = 4
    solver.parameters.random_seed = 42
    status = solver.Solve(model)
    runtime_ms = round((time.perf_counter() - t0) * 1000.0, 1)

    status_name = solver.StatusName(status)
    blocks: List[Dict[str, Any]] = []

    if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        obj_val = round(float(solver.ObjectiveValue()), 1)
        for req in requests:
            rid = req.id
            if solver.Value(present[rid]) == 1:
                s_min = horizon_start_min + solver.Value(start_v[rid]) * TICK
                e_min = horizon_start_min + solver.Value(end_v[rid]) * TICK
                chosen_crew = next(
                    (c.id for c in crews if (rid, c.id) in crew_assign and solver.Value(crew_assign[(rid, c.id)]) == 1),
                    None,
                )
                chosen_eq = next(
                    (eq.id for eq in equipment if (rid, eq.id) in eq_assign and solver.Value(eq_assign[(rid, eq.id)]) == 1),
                    None,
                )
                sec_tr = trains_by_sec.get(req.section_id, [])
                affected, tdelay = _compute_train_impact(sec_tr, s_min, e_min)
                risk_txt = (
                    f"ML risk {req.ml_risk_score:.1f}"
                    if (use_ml and req.ml_risk_score is not None)
                    else f"{req.base_priority} priority"
                )
                buf_txt = f" (+{req.uncertainty_buffer_min}m buffer)" if use_buffer else ""
                blocks.append(
                    {
                        "request_id": rid,
                        "section_id": req.section_id,
                        "block_group_id": None,
                        "is_shared_block": False,
                        "start_min": s_min,
                        "end_min": e_min,
                        "effective_duration_min": e_min - s_min,
                        "assigned_crew_id": chosen_crew,
                        "assigned_equipment_id": chosen_eq,
                        "affected_trains": affected,
                        "train_delay_min": tdelay,
                        "compatibility_note": "Scheduled as standalone possession." if not use_compat else "Standalone feasible window (no compatible overlapping peer).",
                        "explanation": (
                            f"CP-SAT placed {rid} ({risk_txt}) at {_fmt_min(s_min)}–{_fmt_min(e_min)}{buf_txt} "
                            f"with {chosen_crew}" + (f" & {chosen_eq}" if chosen_eq else "") + "."
                        ),
                        "status": "Scheduled",
                    }
                )
            else:
                blocks.append(
                    {
                        "request_id": rid,
                        "section_id": req.section_id,
                        "block_group_id": None,
                        "is_shared_block": False,
                        "start_min": horizon_start_min,
                        "end_min": horizon_start_min,
                        "effective_duration_min": dur_ticks[rid] * TICK,
                        "assigned_crew_id": None,
                        "assigned_equipment_id": None,
                        "affected_trains": [],
                        "train_delay_min": 0,
                        "compatibility_note": "No feasible conflict-free slot within current horizon.",
                        "explanation": f"Deferred beyond {_fmt_min(horizon_end_min)} due to train movements, resource limits, or incompatible overlap rules.",
                        "status": "Deferred",
                    }
                )
    else:
        obj_val = 0.0
        for req in requests:
            blocks.append(
                {
                    "request_id": req.id,
                    "section_id": req.section_id,
                    "block_group_id": None,
                    "is_shared_block": False,
                    "start_min": horizon_start_min,
                    "end_min": horizon_start_min,
                    "effective_duration_min": dur_ticks[req.id] * TICK,
                    "assigned_crew_id": None,
                    "assigned_equipment_id": None,
                    "affected_trains": [],
                    "train_delay_min": 0,
                    "compatibility_note": "Solver returned infeasible.",
                    "explanation": "Try expanding the planning horizon or relaxing constraints.",
                    "status": "Deferred",
                }
            )

    metrics = _finalize_metrics(
        blocks, requests, crews, equipment, horizon_start_min, horizon_end_min, previous_blocks, rule_map
    )

    return {
        "solver_status": status_name,
        "objective_value": obj_val,
        "runtime_ms": runtime_ms,
        "blocks": blocks,
        "metrics": metrics,
    }
