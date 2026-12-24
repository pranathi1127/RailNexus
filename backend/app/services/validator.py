"""
Independent hard-constraint safety & operational validator.

Verifies every scheduled block produced by the optimizer or greedy baseline
against approved safety rules without trusting the solver:
1. Train Movement Clearance (zero overlap with active train movements)
2. Crew Double-Booking Check (zero overlapping assignments)
3. Equipment Conflict Check (zero overlapping allocations)
4. OHE Electrical Isolation & Compatibility Check (incompatible tasks separated)
5. Task Precedence Order Check (predecessor finishes before successor starts)
6. Planning Horizon Bounds Check
7. Crew OHE Certification Check
"""
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from ..models import (
    CompatibilityRule,
    Crew,
    MaintenanceRequest,
    TrainMovement,
)
from .compatibility import build_rule_map, check_pair_compatibility


def validate_schedule(
    db: Session,
    blocks: List[Dict[str, Any]],
    horizon_start_min: int,
    horizon_end_min: int,
    trains_override: Optional[List[TrainMovement]] = None,
    crews_override: Optional[List[Crew]] = None,
) -> Dict[str, Any]:
    requests = {r.id: r for r in db.query(MaintenanceRequest).all()}
    trains = trains_override if trains_override is not None else db.query(TrainMovement).all()
    crews = {c.id: c for c in (crews_override if crews_override is not None else db.query(Crew).all())}
    rule_map = build_rule_map(db.query(CompatibilityRule).all())

    trains_by_sec: Dict[str, List[TrainMovement]] = {}
    for t in trains:
        trains_by_sec.setdefault(t.section_id, []).append(t)

    scheduled = [b for b in blocks if b["status"] == "Scheduled"]
    block_by_req = {b["request_id"]: b for b in scheduled}

    checks = []

    # 1. Train movement clearance
    train_violations = []
    for b in scheduled:
        for t in trains_by_sec.get(b["section_id"], []):
            ts = t.entry_min + t.scheduled_delay_min
            te = t.exit_min + t.scheduled_delay_min
            if b["start_min"] < te and b["end_min"] > ts:
                train_violations.append(
                    f"{b['request_id']} overlaps Train {t.train_number} ({ts}–{te}m) on {b['section_id']}"
                )
    checks.append(
        {
            "id": "CHK-TRAIN",
            "rule": "Train Movement Clearance",
            "severity": "Hard Safety",
            "passed": len(train_violations) == 0,
            "violation_count": len(train_violations),
            "details": train_violations[:10],
            "summary": "Zero overlap with scheduled/delayed train passages." if not train_violations else f"{len(train_violations)} train movement conflict(s) detected.",
        }
    )

    # 2. Crew non-overlap
    crew_map: Dict[str, List[Dict[str, Any]]] = {}
    for b in scheduled:
        if b.get("assigned_crew_id"):
            crew_map.setdefault(b["assigned_crew_id"], []).append(b)
    crew_violations = []
    for cid, cblocks in crew_map.items():
        cblocks.sort(key=lambda x: x["start_min"])
        for a, b in zip(cblocks, cblocks[1:]):
            if b["start_min"] < a["end_min"]:
                crew_violations.append(f"Crew {cid} double-booked on {a['request_id']} and {b['request_id']}")
    checks.append(
        {
            "id": "CHK-CREW",
            "rule": "Crew Non-Overlap",
            "severity": "Hard Operational",
            "passed": len(crew_violations) == 0,
            "violation_count": len(crew_violations),
            "details": crew_violations[:10],
            "summary": f"All {len(crew_map)} active crews have conflict-free assignments." if not crew_violations else f"{len(crew_violations)} crew double-booking conflict(s).",
        }
    )

    # 3. Equipment non-overlap
    eq_map: Dict[str, List[Dict[str, Any]]] = {}
    for b in scheduled:
        if b.get("assigned_equipment_id"):
            eq_map.setdefault(b["assigned_equipment_id"], []).append(b)
    eq_violations = []
    for eid, eblocks in eq_map.items():
        eblocks.sort(key=lambda x: x["start_min"])
        for a, b in zip(eblocks, eblocks[1:]):
            if b["start_min"] < a["end_min"]:
                eq_violations.append(f"Equipment {eid} double-allocated on {a['request_id']} and {b['request_id']}")
    checks.append(
        {
            "id": "CHK-EQUIP",
            "rule": "Equipment Non-Overlap",
            "severity": "Hard Operational",
            "passed": len(eq_violations) == 0,
            "violation_count": len(eq_violations),
            "details": eq_violations[:10],
            "summary": f"All {len(eq_map)} active equipment units free of overlap." if not eq_violations else f"{len(eq_violations)} equipment conflict(s).",
        }
    )

    # 4. Compatibility & OHE Electrical Isolation separation
    compat_violations = []
    by_sec: Dict[str, List[Dict[str, Any]]] = {}
    for b in scheduled:
        by_sec.setdefault(b["section_id"], []).append(b)
    for sec_id, sblocks in by_sec.items():
        for i in range(len(sblocks)):
            for j in range(i + 1, len(sblocks)):
                a, b = sblocks[i], sblocks[j]
                if a["start_min"] < b["end_min"] and a["end_min"] > b["start_min"]:
                    res = check_pair_compatibility(requests[a["request_id"]], requests[b["request_id"]], rule_map)
                    if not res["compatible"]:
                        compat_violations.append(
                            f"Incompatible overlap on {sec_id}: {a['request_id']} + {b['request_id']} ({res['reason']})"
                        )
    checks.append(
        {
            "id": "CHK-COMPAT",
            "rule": "Work Compatibility & OHE Isolation Safety",
            "severity": "Hard Safety",
            "passed": len(compat_violations) == 0,
            "violation_count": len(compat_violations),
            "details": compat_violations[:10],
            "summary": "All overlapping shared blocks comply with compatibility, spatial buffer & OHE isolation rules." if not compat_violations else f"{len(compat_violations)} incompatible overlap(s).",
        }
    )

    # 5. Precedence DAG order
    prec_violations = []
    for b in scheduled:
        req = requests.get(b["request_id"])
        if req and req.predecessor_id:
            pred = block_by_req.get(req.predecessor_id)
            if not pred:
                prec_violations.append(f"{req.id} scheduled without predecessor {req.predecessor_id}")
            elif b["start_min"] < pred["end_min"]:
                prec_violations.append(f"{req.id} starts before predecessor {req.predecessor_id} completes")
    checks.append(
        {
            "id": "CHK-PREC",
            "rule": "Task Precedence Dependencies",
            "severity": "Hard Operational",
            "passed": len(prec_violations) == 0,
            "violation_count": len(prec_violations),
            "details": prec_violations[:10],
            "summary": "All predecessor-successor task order constraints satisfied." if not prec_violations else f"{len(prec_violations)} precedence violation(s).",
        }
    )

    # 6. Horizon Bounds
    bounds_violations = []
    for b in scheduled:
        if b["start_min"] < horizon_start_min or b["end_min"] > horizon_end_min:
            bounds_violations.append(f"{b['request_id']} ({b['start_min']}–{b['end_min']}m) outside horizon")
    checks.append(
        {
            "id": "CHK-HORIZON",
            "rule": "Planning Horizon Bounds",
            "severity": "Hard Operational",
            "passed": len(bounds_violations) == 0,
            "violation_count": len(bounds_violations),
            "details": bounds_violations[:10],
            "summary": "All scheduled blocks fit strictly inside the authorized corridor horizon." if not bounds_violations else f"{len(bounds_violations)} out-of-horizon block(s).",
        }
    )

    # 7. Crew OHE certification
    cert_violations = []
    for b in scheduled:
        req = requests.get(b["request_id"])
        cid = b.get("assigned_crew_id")
        if req and req.requires_ohe_isolation and cid and cid in crews:
            if not crews[cid].ohe_certified:
                cert_violations.append(f"Crew {cid} lacks OHE certification for {req.id}")
    checks.append(
        {
            "id": "CHK-CERT",
            "rule": "Crew OHE Certification",
            "severity": "Hard Safety",
            "passed": len(cert_violations) == 0,
            "violation_count": len(cert_violations),
            "details": cert_violations[:10],
            "summary": "Every OHE-isolated block is staffed by a certified crew." if not cert_violations else f"{len(cert_violations)} certification mismatch(es).",
        }
    )

    all_passed = all(c["passed"] for c in checks)
    total_violations = sum(c["violation_count"] for c in checks)

    return {
        "all_passed": all_passed,
        "total_checks": len(checks),
        "passed_checks": sum(1 for c in checks if c["passed"]),
        "total_violations": total_violations,
        "checks": checks,
    }
