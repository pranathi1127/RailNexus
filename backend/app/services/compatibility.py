"""
NetworkX-based task compatibility and precedence dependency analyzer.

Evaluates whether two maintenance requests on the same section can safely share
a single traffic possession block based on documented rules:
- Task type compatibility rule matrix
- Spatial kilometer separation threshold
- Overhead electrical (OHE) isolation conflict checks
- Predecessor DAG validation (cycle detection)
"""
from typing import Any, Dict, List, Optional, Tuple
import networkx as nx
from sqlalchemy.orm import Session

from ..models import CompatibilityRule, MaintenanceRequest


def _rule_lookup_key(dept_a: str, task_a: str, dept_b: str, task_b: str) -> Tuple[str, str, str, str]:
    pair = sorted([(dept_a, task_a), (dept_b, task_b)])
    return (pair[0][0], pair[0][1], pair[1][0], pair[1][1])


def build_rule_map(rules: List[CompatibilityRule]) -> Dict[Tuple[str, str, str, str], CompatibilityRule]:
    mapping = {}
    for rule in rules:
        mapping[_rule_lookup_key(rule.dept_a, rule.task_type_a, rule.dept_b, rule.task_type_b)] = rule
    return mapping


def check_pair_compatibility(
    req_a: MaintenanceRequest,
    req_b: MaintenanceRequest,
    rule_map: Dict[Tuple[str, str, str, str], CompatibilityRule],
) -> Dict[str, Any]:
    if req_a.id == req_b.id:
        return {"compatible": False, "reason": "Same request"}
    if req_a.section_id != req_b.section_id:
        return {"compatible": False, "reason": "Different railway sections"}

    sep_km = abs(req_a.location_km - req_b.location_km)
    key = _rule_lookup_key(req_a.department, req_a.task_type, req_b.department, req_b.task_type)
    rule = rule_map.get(key)

    if rule is not None:
        if not rule.compatible:
            return {
                "compatible": False,
                "rule_id": rule.id,
                "separation_km": round(sep_km, 2),
                "min_separation_km": rule.min_separation_km,
                "requires_joint_supervision": rule.requires_joint_supervision,
                "reason": rule.condition_note,
            }
        if sep_km < rule.min_separation_km:
            return {
                "compatible": False,
                "rule_id": rule.id,
                "separation_km": round(sep_km, 2),
                "min_separation_km": rule.min_separation_km,
                "requires_joint_supervision": rule.requires_joint_supervision,
                "reason": (
                    f"Insufficient spatial buffer: {sep_km:.2f} km < required {rule.min_separation_km:.2f} km."
                ),
            }
        return {
            "compatible": True,
            "rule_id": rule.id,
            "separation_km": round(sep_km, 2),
            "min_separation_km": rule.min_separation_km,
            "requires_joint_supervision": rule.requires_joint_supervision,
            "reason": rule.condition_note,
        }

    # Conservative fallback domain policy when no explicit pairing rule exists:
    # One-sided OHE isolation is NOT auto-grouped for safety.
    if req_a.requires_ohe_isolation != req_b.requires_ohe_isolation:
        return {
            "compatible": False,
            "rule_id": "DEFAULT-OHE",
            "separation_km": round(sep_km, 2),
            "min_separation_km": 2.5,
            "requires_joint_supervision": True,
            "reason": "Safety default: OHE-isolated work cannot share a block with non-isolated work without explicit rule.",
        }

    if req_a.department == req_b.department and sep_km >= 1.5:
        return {
            "compatible": True,
            "rule_id": "DEFAULT-SAME-DEPT",
            "separation_km": round(sep_km, 2),
            "min_separation_km": 1.5,
            "requires_joint_supervision": False,
            "reason": f"Same department ({req_a.department}) with >=1.5 km working headway ({sep_km:.2f} km).",
        }

    if {req_a.department, req_b.department} == {"ENG", "S&T"} and sep_km >= 1.0:
        return {
            "compatible": True,
            "rule_id": "DEFAULT-ENG-ST",
            "separation_km": round(sep_km, 2),
            "min_separation_km": 1.0,
            "requires_joint_supervision": True,
            "reason": f"ENG + S&T non-isolated pairing with {sep_km:.2f} km separation under joint supervision.",
        }

    return {
        "compatible": False,
        "rule_id": "DEFAULT-CONSERVATIVE",
        "separation_km": round(sep_km, 2),
        "min_separation_km": 2.0,
        "requires_joint_supervision": True,
        "reason": "No approved co-location rule found; assign separate maintenance blocks.",
    }


def analyze_compatibility_graph(db: Session) -> Dict[str, Any]:
    requests = db.query(MaintenanceRequest).order_by(MaintenanceRequest.id).all()
    rules = db.query(CompatibilityRule).all()
    rule_map = build_rule_map(rules)

    comp_graph = nx.Graph()
    dep_graph = nx.DiGraph()

    for req in requests:
        comp_graph.add_node(
            req.id,
            title=req.title,
            department=req.department,
            section_id=req.section_id,
            task_type=req.task_type,
            location_km=req.location_km,
            duration=req.planned_duration_min,
            ohe=req.requires_ohe_isolation,
        )
        dep_graph.add_node(req.id, section_id=req.section_id, department=req.department)
        if req.predecessor_id:
            dep_graph.add_edge(req.predecessor_id, req.id)

    compatible_edges = []
    incompatible_pairs = []
    by_section: Dict[str, List[MaintenanceRequest]] = {}
    for r in requests:
        by_section.setdefault(r.section_id, []).append(r)

    for sec_id, sec_reqs in by_section.items():
        for i in range(len(sec_reqs)):
            for j in range(i + 1, len(sec_reqs)):
                a, b = sec_reqs[i], sec_reqs[j]
                res = check_pair_compatibility(a, b, rule_map)
                if res["compatible"]:
                    comp_graph.add_edge(a.id, b.id, **res)
                    compatible_edges.append(
                        {
                            "section_id": sec_id,
                            "a_id": a.id,
                            "a_dept": a.department,
                            "a_task": a.task_type,
                            "b_id": b.id,
                            "b_dept": b.department,
                            "b_task": b.task_type,
                            "separation_km": res["separation_km"],
                            "rule_id": res.get("rule_id"),
                            "requires_joint_supervision": res.get("requires_joint_supervision", False),
                            "reason": res["reason"],
                        }
                    )
                elif a.department != b.department and len(incompatible_pairs) < 40:
                    incompatible_pairs.append(
                        {
                            "section_id": sec_id,
                            "a_id": a.id,
                            "a_dept": a.department,
                            "a_task": a.task_type,
                            "b_id": b.id,
                            "b_dept": b.department,
                            "b_task": b.task_type,
                            "separation_km": res["separation_km"],
                            "rule_id": res.get("rule_id"),
                            "reason": res["reason"],
                        }
                    )

    # Candidate multi-task groups (connected components of size >= 2)
    candidate_groups = []
    for comp in nx.connected_components(comp_graph):
        if len(comp) >= 2:
            ids = sorted(comp)
            sample = comp_graph.nodes[ids[0]]
            depts = sorted({comp_graph.nodes[x]["department"] for x in ids})
            candidate_groups.append(
                {
                    "section_id": sample["section_id"],
                    "request_ids": ids,
                    "departments": depts,
                    "is_cross_department": len(depts) > 1,
                    "max_duration_min": max(comp_graph.nodes[x]["duration"] for x in ids),
                    "sum_duration_min": sum(comp_graph.nodes[x]["duration"] for x in ids),
                    "estimated_savings_min": sum(comp_graph.nodes[x]["duration"] for x in ids)
                    - max(comp_graph.nodes[x]["duration"] for x in ids),
                }
            )
    candidate_groups.sort(key=lambda g: (g["is_cross_department"], g["estimated_savings_min"]), reverse=True)

    dag_edges = [{"from": u, "to": v} for u, v in dep_graph.edges()]
    is_acyclic = nx.is_directed_acyclic_graph(dep_graph)

    return {
        "rules": [
            {
                "id": r.id,
                "dept_a": r.dept_a,
                "dept_b": r.dept_b,
                "task_type_a": r.task_type_a,
                "task_type_b": r.task_type_b,
                "compatible": r.compatible,
                "min_separation_km": r.min_separation_km,
                "requires_ohe_isolation": r.requires_ohe_isolation,
                "requires_joint_supervision": r.requires_joint_supervision,
                "condition_note": r.condition_note,
            }
            for r in rules
        ],
        "compatible_pairs_count": len(compatible_edges),
        "compatible_pairs": compatible_edges[:40],
        "incompatible_pairs": incompatible_pairs[:25],
        "candidate_groups": candidate_groups[:25],
        "dependency_dag": {
            "is_acyclic": is_acyclic,
            "edges": dag_edges,
        },
    }
