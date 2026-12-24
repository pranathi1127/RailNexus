"""
Seed realistic synthetic railway operations dataset grounded in the
Vijayawada -> Eluru -> Rajahmundry -> Samalkot -> Anakapalle -> Visakhapatnam
trunk corridor (South Central Railway / East Coast Railway geography).

NOTE: Section names and station coordinates reflect public geographical data;
train slots, delays, maintenance requests, crews, equipment, and execution
histories are deterministically generated synthetic prototype records (seed=42).
"""
import random
from datetime import datetime, timedelta
from sqlalchemy.orm import Session

from .models import (
    CompatibilityRule,
    Crew,
    Equipment,
    ExecutionHistory,
    MaintenanceRequest,
    RailwaySection,
    TrainMovement,
)

# 21 real stations along the BZA-VSKP corridor + Vijayawada-Guntur-Tenali branch = 20 sections
CORRIDOR_STATIONS = [
    ("Vijayawada Jn (BZA)", 16.5186, 80.6197, 430.0),
    ("Ramavarappadu (RMV)", 16.5301, 80.6710, 436.2),
    ("Gannavaram (GWM)", 16.5449, 80.8054, 451.8),
    ("Nuzvid (NZD)", 16.6213, 80.8841, 464.5),
    ("Eluru (EE)", 16.7107, 81.1030, 489.4),
    ("Bhimadolu (BMD)", 16.8147, 81.2588, 509.2),
    ("Tadepalligudem (TDD)", 16.8152, 81.5250, 537.6),
    ("Nidadavolu Jn (NDD)", 16.9056, 81.6730, 558.1),
    ("Kovvur (KVR)", 17.0145, 81.7279, 571.0),
    ("Rajahmundry (RJY)", 16.9891, 81.7840, 579.3),
    ("Dwarapudi (DWP)", 16.9602, 81.9255, 598.4),
    ("Anaparti (APT)", 16.9420, 81.9708, 605.7),
    ("Samalkot Jn (SLO)", 17.0537, 82.1695, 629.5),
    ("Pithapuram (PAP)", 17.1157, 82.2512, 640.8),
    ("Annavaram (ANV)", 17.2830, 82.4050, 667.2),
    ("Tuni (TUNI)", 17.3582, 82.5480, 684.0),
    ("Narsipatnam Rd (NRP)", 17.5030, 82.6601, 709.6),
    ("Yelamanchili (YLM)", 17.5540, 82.8608, 731.4),
    ("Anakapalle (AKP)", 17.6860, 83.0055, 750.2),
    ("Duvvada (DVD)", 17.7010, 83.1538, 766.8),
    ("Visakhapatnam (VSKP)", 17.7219, 83.2899, 783.4),
]

TASK_CATALOG = {
    "ENG": [
        ("Sleeper Replacement", "Track Gang", "Tamping Machine", 120, False),
        ("Rail Grinding", "Weld & Grind", "Rail Grinder", 90, False),
        ("Ballast Tamping", "Track Gang", "Tamping Machine", 75, False),
        ("Turnout Renewal", "P-Way Renewal", "Track Crane", 135, False),
        ("Ultrasonic Rail Inspection", "USFD Testing", "USFD Trolley", 60, False),
        ("Bridge Bearing Check", "Bridge Works", "Inspection Van", 90, False),
    ],
    "S&T": [
        ("Track-Circuit Repair", "Signal Tech", "S&T Test Van", 60, False),
        ("Point Machine Overhaul", "Signal Tech", "S&T Test Van", 75, False),
        ("Axle Counter Calibration", "Telecom/Axle", "Calibration Kit", 45, False),
        ("Interlocking Relay Test", "Interlocking", "S&T Test Van", 60, False),
        ("OFC Cable Splicing", "Telecom/Axle", "Cable Splicer", 50, False),
        ("Signal Aspect Upgrade", "Signal Tech", "Ladder Truck", 90, False),
    ],
    "TRD": [
        ("OHE Catenary Inspection", "OHE Line", "Tower Wagon", 90, True),
        ("Insulator Replacement", "OHE Line", "Tower Wagon", 105, True),
        ("Contact Wire Tensioning", "OHE Heavy", "Wiring Train", 120, True),
        ("Neutral Section Servicing", "OHE Heavy", "Tower Wagon", 90, True),
        ("Dropper & Bracket Check", "OHE Line", "Tower Wagon", 60, True),
        ("Substation Feeder Test", "Substation", "HV Test Van", 75, True),
    ],
}

COMPATIBILITY_RULES = [
    ("CR-01", "ENG", "S&T", "Sleeper Replacement", "Track-Circuit Repair", True, 0.5, False, True,
     "ENG and S&T can share a traffic possession when work zones maintain >=0.5 km separation and joint supervision."),
    ("CR-02", "ENG", "S&T", "Ballast Tamping", "Track-Circuit Repair", True, 1.0, False, True,
     "Compatible if S&T protects track-circuit bonds prior to tamping and maintains >=1.0 km buffer."),
    ("CR-03", "ENG", "S&T", "Ultrasonic Rail Inspection", "Axle Counter Calibration", True, 0.2, False, False,
     "Low-interference diagnostic works; co-location reduces total line possession."),
    ("CR-04", "ENG", "S&T", "Rail Grinding", "Signal Aspect Upgrade", True, 1.5, False, True,
     "Permitted under single traffic block with >=1.5 km spark/dust clearance from signal housings."),
    ("CR-05", "ENG", "S&T", "Bridge Bearing Check", "OFC Cable Splicing", True, 0.3, False, False,
     "Independent structural and telecom work; safe to execute concurrently."),
    ("CR-06", "ENG", "S&T", "Turnout Renewal", "Point Machine Overhaul", True, 0.0, False, True,
     "Synergistic renewal at same turnout; must coordinate point locking sequence."),
    ("CR-07", "ENG", "TRD", "Sleeper Replacement", "OHE Catenary Inspection", False, 3.0, True, True,
     "Separated by default: TRD requires overhead power isolation & earthing protection; heavy track machinery raises clearance risk."),
    ("CR-08", "ENG", "TRD", "Turnout Renewal", "Contact Wire Tensioning", False, 3.0, True, True,
     "Incompatible inside same possession: cranes violate safe approach distance during overhead tensioning."),
    ("CR-09", "S&T", "TRD", "Track-Circuit Repair", "OHE Catenary Inspection", False, 2.0, True, True,
     "Separated by default: induced voltage/earthing protocol requires dedicated TRD isolation window unless separately authorized."),
    ("CR-10", "S&T", "TRD", "Signal Aspect Upgrade", "Dropper & Bracket Check", True, 1.2, True, True,
     "Conditionally compatible under de-energized OHE permit-to-work and >=1.2 km separation."),
    ("CR-11", "ENG", "ENG", "Ballast Tamping", "Rail Grinding", True, 2.0, False, False,
     "Two ENG units may share a possession with >=2.0 km safe headway."),
    ("CR-12", "TRD", "TRD", "OHE Catenary Inspection", "Dropper & Bracket Check", True, 1.5, True, True,
     "Same power block can serve multiple TRD inspection teams with shared earthing."),
    ("CR-13", "S&T", "S&T", "Axle Counter Calibration", "Interlocking Relay Test", True, 0.0, False, False,
     "Compatible S&T diagnostic tasks sharing a coordinated signal disconnection memo."),
    ("CR-14", "ENG", "TRD", "Ultrasonic Rail Inspection", "Dropper & Bracket Check", True, 1.5, True, True,
     "Manual trolley inspection may proceed alongside light OHE checks under permit."),
]

TRAIN_TEMPLATES = [
    ("12728", "Godavari Express", "Superfast", 8, 18, 22),
    ("12840", "Coromandel Express", "Superfast", 9, 95, 118),
    ("12863", "Howrah-SMVT Express", "Superfast", 8, 210, 232),
    ("17480", "Tirupati-Puri Express", "Express", 6, 305, 326),
    ("12704", "Falaknuma Express", "Superfast", 9, 390, 412),
    ("58301", "Freight Parcel BZA-VSKP", "Freight", 4, 155, 178),
    ("18048", "Amaravati Express", "Express", 7, 245, 268),
    ("12718", "Ratnachal Express", "Express", 6, 465, 488),
]


def seed_database(db: Session, force: bool = False) -> dict:
    existing = db.query(RailwaySection).count()
    if existing > 0 and not force:
        return {"seeded": False, "reason": "Database already populated"}

    if force:
        # Clear operational tables cleanly in dependency order
        from .models import (
            ApprovalAuditLog,
            BenchmarkRun,
            DisruptionEvent,
            OptimizationRun,
            ScheduledBlock,
        )
        for model in (
            ScheduledBlock,
            DisruptionEvent,
            ApprovalAuditLog,
            BenchmarkRun,
            OptimizationRun,
            ExecutionHistory,
            MaintenanceRequest,
            TrainMovement,
            CompatibilityRule,
            Equipment,
            Crew,
            RailwaySection,
        ):
            db.query(model).delete()
        db.commit()

    rng = random.Random(42)

    # 1. Create 20 Railway Sections
    sections = []
    for i in range(20):
        s_from = CORRIDOR_STATIONS[i]
        s_to = CORRIDOR_STATIONS[i + 1]
        sec_id = f"SEC-{i+1:02d}"
        length = round(s_to[3] - s_from[3], 1)
        criticality = round(
            0.95 if i in (0, 1, 4, 8, 9, 12, 18, 19) else rng.uniform(0.55, 0.88),
            2,
        )
        sec = RailwaySection(
            id=sec_id,
            name=f"{s_from[0].split(' (')[0]} – {s_to[0].split(' (')[0]}",
            division="Vijayawada (SCR)" if i < 13 else "Waltair (ECoR)",
            from_station=s_from[0],
            to_station=s_to[0],
            from_km=s_from[3],
            to_km=s_to[3],
            length_km=length,
            track_count=3 if i in (0, 9, 19) else 2,
            electrified=True,
            speed_limit_kmph=130 if i < 15 else 110,
            criticality=criticality,
            from_lat=s_from[1],
            from_lng=s_from[2],
            to_lat=s_to[1],
            to_lng=s_to[2],
            line_code="UP/DN/3RD" if i in (0, 9, 19) else "UP/DN",
        )
        sections.append(sec)
        db.add(sec)
    db.flush()

    # 2. Compatibility Rules
    for row in COMPATIBILITY_RULES:
        db.add(
            CompatibilityRule(
                id=row[0],
                dept_a=row[1],
                dept_b=row[2],
                task_type_a=row[3],
                task_type_b=row[4],
                compatible=row[5],
                min_separation_km=row[6],
                requires_ohe_isolation=row[7],
                requires_joint_supervision=row[8],
                condition_note=row[9],
            )
        )

    # 3. 30 Maintenance Crews (10 per department)
    crews = []
    skill_map = {
        "ENG": [
            ["Track Gang", "USFD Testing"],
            ["Weld & Grind", "Track Gang"],
            ["P-Way Renewal", "Bridge Works"],
            ["Track Gang", "Bridge Works"],
        ],
        "S&T": [
            ["Signal Tech", "Interlocking"],
            ["Telecom/Axle", "Signal Tech"],
            ["Interlocking", "Telecom/Axle"],
            ["Signal Tech", "Telecom/Axle"],
        ],
        "TRD": [
            ["OHE Line", "OHE Heavy"],
            ["OHE Line", "Substation"],
            ["OHE Heavy", "OHE Line"],
        ],
    }
    hubs = ["Vijayawada Jn (BZA)", "Eluru (EE)", "Rajahmundry (RJY)", "Samalkot Jn (SLO)", "Anakapalle (AKP)", "Visakhapatnam (VSKP)"]
    crew_idx = 1
    for dept in ("ENG", "S&T", "TRD"):
        for k in range(10):
            skills = skill_map[dept][k % len(skill_map[dept])]
            crews.append(
                Crew(
                    id=f"CRW-{crew_idx:02d}",
                    name=f"{dept} Unit {k+1:02d}",
                    department=dept,
                    skills=skills,
                    base_station=hubs[k % len(hubs)],
                    available_from_min=0,
                    available_to_min=420 if k < 8 else 600,
                    is_available=True,
                    headcount=10 if dept == "ENG" else (6 if dept == "S&T" else 8),
                    ohe_certified=(dept == "TRD") or (k % 3 == 0),
                )
            )
            crew_idx += 1
    db.add_all(crews)

    # 4. 15 Equipment Units
    equipment_specs = [
        ("EQ-01", "Plasser CSM Tamping #1", "Tamping Machine", "ENG", "Vijayawada Jn (BZA)"),
        ("EQ-02", "Plasser CSM Tamping #2", "Tamping Machine", "ENG", "Rajahmundry (RJY)"),
        ("EQ-03", "Plasser CSM Tamping #3", "Tamping Machine", "ENG", "Visakhapatnam (VSKP)"),
        ("EQ-04", "LORAM Rail Grinder #1", "Rail Grinder", "ENG", "Eluru (EE)"),
        ("EQ-05", "Track Portal Crane #1", "Track Crane", "ENG", "Samalkot Jn (SLO)"),
        ("EQ-06", "USFD Digital Trolley #1", "USFD Trolley", "ENG", "Vijayawada Jn (BZA)"),
        ("EQ-07", "Bridge Inspection Van #1", "Inspection Van", "ENG", "Kovvur (KVR)"),
        ("EQ-08", "S&T Mobile Test Van #1", "S&T Test Van", "S&T", "Vijayawada Jn (BZA)"),
        ("EQ-09", "S&T Mobile Test Van #2", "S&T Test Van", "S&T", "Rajahmundry (RJY)"),
        ("EQ-10", "Axle Calibration Kit #1", "Calibration Kit", "S&T", "Eluru (EE)"),
        ("EQ-11", "OFC Cable Splicer #1", "Cable Splicer", "S&T", "Samalkot Jn (SLO)"),
        ("EQ-12", "TRD 8-Wheel Tower Wagon #1", "Tower Wagon", "TRD", "Vijayawada Jn (BZA)"),
        ("EQ-13", "TRD 8-Wheel Tower Wagon #2", "Tower Wagon", "TRD", "Eluru (EE)"),
        ("EQ-14", "TRD OHE Wiring Train #1", "Wiring Train", "TRD", "Rajahmundry (RJY)"),
        ("EQ-15", "HV Substation Test Van #1", "HV Test Van", "TRD", "Anakapalle (AKP)"),
    ]
    for eq in equipment_specs:
        db.add(
            Equipment(
                id=eq[0],
                name=eq[1],
                equipment_type=eq[2],
                department=eq[3],
                home_station=eq[4],
                available_from_min=0,
                available_to_min=1440,
                is_available=True,
                condition_score=round(rng.uniform(0.84, 0.99), 2),
            )
        )

    # 5. Train Movements (creates realistic corridor windows, e.g. SEC-01 matches illustrative example:
    #    00:00–01:00 restricted, 01:00–03:00 open, 03:00–04:00 restricted, 04:00–07:00 open!)
    tm_idx = 1
    for s_idx, sec in enumerate(sections):
        if s_idx == 0:
            # Explicit textbook window on Vijayawada–Ramavarappadu/Eluru corridor lead
            fixed_slots = [
                ("12728", "Godavari Express", "Superfast", "UP", 0, 55, 0, 9),
                ("12840", "Coromandel Express", "Superfast", "DOWN", 185, 235, 0, 10),
                ("12704", "Falaknuma Express", "Superfast", "UP", 415, 445, 0, 9),
            ]
            for num, name, ttype, ddir, en, ex, dly, pw in fixed_slots:
                db.add(
                    TrainMovement(
                        id=f"TRN-{tm_idx:03d}",
                        train_number=num,
                        train_name=name,
                        train_type=ttype,
                        section_id=sec.id,
                        direction=ddir,
                        entry_min=en,
                        exit_min=ex,
                        scheduled_delay_min=dly,
                        priority_weight=pw,
                    )
                )
                tm_idx += 1
        else:
            # 3-4 trains per section staggered cleanly leaving viable maintenance possessions
            offset = (s_idx * 17) % 55
            chosen = rng.sample(TRAIN_TEMPLATES[:6], k=3)
            slot_bases = [offset, 180 + (s_idx * 11) % 45, 360 + (s_idx * 13) % 50]
            for idx_t, tpl in enumerate(chosen):
                en = slot_bases[idx_t]
                dur = tpl[5] - tpl[4]
                ex = en + dur
                delay_sample = rng.choices([0, 5, 10, 15, 25], weights=[55, 18, 12, 10, 5])[0]
                db.add(
                    TrainMovement(
                        id=f"TRN-{tm_idx:03d}",
                        train_number=tpl[0],
                        train_name=tpl[1],
                        train_type=tpl[2],
                        section_id=sec.id,
                        direction="UP" if (idx_t + s_idx) % 2 == 0 else "DOWN",
                        entry_min=en,
                        exit_min=ex,
                        scheduled_delay_min=delay_sample,
                        priority_weight=tpl[3],
                    )
                )
                tm_idx += 1

    # 6. Historical Execution Records (240 records for real ML duration/risk training)
    history_rows = []
    now = datetime.utcnow()
    for i in range(240):
        dept = ("ENG", "S&T", "TRD")[i % 3]
        spec = rng.choice(TASK_CATALOG[dept])
        sec = rng.choice(sections)
        planned = spec[3]
        severity = round(rng.uniform(0.18, 0.98), 2)
        age = round(rng.uniform(2.0, 32.0), 1)
        days_since = rng.randint(14, 240)
        traffic = round(sec.criticality * rng.uniform(0.75, 1.05), 2)
        weather = rng.random() < 0.16
        # Realistic structural relationship so ML learns genuine patterns!
        overrun_factor = (
            1.0
            + 0.22 * severity
            + 0.008 * max(age - 8, 0)
            + 0.0007 * max(days_since - 45, 0)
            + (0.14 if weather else 0.0)
            + (0.09 if spec[4] else 0.0)
            + 0.08 * (traffic - 0.6)
            + rng.gauss(0, 0.07)
        )
        actual = round(max(planned * 0.8, planned * overrun_factor), 1)
        history_rows.append(
            ExecutionHistory(
                request_id=None,
                department=dept,
                task_type=spec[0],
                section_id=sec.id,
                planned_duration_min=planned,
                actual_duration_min=actual,
                defect_severity=severity,
                asset_age_years=age,
                days_since_last_maint=days_since,
                traffic_density_score=traffic,
                requires_ohe_isolation=spec[4],
                had_weather_impact=weather,
                completed_on_time=(actual <= planned * 1.15),
                recorded_at=now - timedelta(days=rng.randint(1, 180)),
            )
        )
    db.add_all(history_rows)

    # 7. Seed 100 Maintenance Requests
    # First 3 requests replicate the exact illustrative Vijayawada–Eluru example on SEC-01
    featured = [
        MaintenanceRequest(
            id="REQ-001",
            title="Damaged sleeper replacement at Km 431.4",
            department="ENG",
            task_type="Sleeper Replacement",
            section_id="SEC-01",
            location_km=431.4,
            planned_duration_min=95,
            uncertainty_buffer_min=10,
            defect_severity=0.92,
            asset_age_years=21.5,
            days_since_last_maint=164,
            deadline_days=1,
            traffic_density_score=0.95,
            base_priority="Critical",
            required_skill="Track Gang",
            required_equipment_type="Tamping Machine",
            requires_ohe_isolation=False,
            requires_traffic_block=True,
            earliest_start_min=55,
            latest_end_min=420,
            status="Pending",
            notes="Primary BZA corridor lead: 14 cracked PSC sleepers flagged by track geometry car.",
        ),
        MaintenanceRequest(
            id="REQ-002",
            title="Track-circuit bond repair at Km 433.8",
            department="S&T",
            task_type="Track-Circuit Repair",
            section_id="SEC-01",
            location_km=433.8,
            planned_duration_min=55,
            uncertainty_buffer_min=5,
            defect_severity=0.69,
            asset_age_years=11.0,
            days_since_last_maint=96,
            deadline_days=2,
            traffic_density_score=0.95,
            base_priority="Medium",
            required_skill="Signal Tech",
            required_equipment_type="S&T Test Van",
            requires_ohe_isolation=False,
            requires_traffic_block=True,
            earliest_start_min=55,
            latest_end_min=420,
            status="Pending",
            notes="Compatible with ENG sleeper replacement under >=0.5 km separation and joint supervision.",
        ),
        MaintenanceRequest(
            id="REQ-003",
            title="OHE catenary & tension check at Km 432.6",
            department="TRD",
            task_type="OHE Catenary Inspection",
            section_id="SEC-01",
            location_km=432.6,
            planned_duration_min=85,
            uncertainty_buffer_min=10,
            defect_severity=0.84,
            asset_age_years=15.2,
            days_since_last_maint=118,
            deadline_days=1,
            traffic_density_score=0.95,
            base_priority="High",
            required_skill="OHE Line",
            required_equipment_type="Tower Wagon",
            requires_ohe_isolation=True,
            requires_traffic_block=True,
            earliest_start_min=60,
            latest_end_min=420,
            status="Pending",
            notes="Requires separate OHE power isolation permit and earthing before commencement.",
        ),
    ]
    for r in featured:
        db.add(r)
    db.flush()

    # Remaining 97 requests distributed across the 20 sections (with realistic pairs for co-location)
    req_list = []
    dept_cycle = ["ENG", "S&T", "TRD"]
    for idx in range(4, 101):
        dept = dept_cycle[(idx - 1) % 3]
        spec = rng.choice(TASK_CATALOG[dept])
        sec = sections[(idx * 3) % len(sections)]
        if idx <= 24:
            # Ensure rich ENG + S&T co-location pairs on first 8 sections
            sec = sections[((idx - 4) // 2) % 8]
            if idx % 2 == 0:
                dept = "ENG"
                spec = TASK_CATALOG["ENG"][0 if idx % 4 == 0 else 2]
            else:
                dept = "S&T"
                spec = TASK_CATALOG["S&T"][0]
        severity = round(rng.uniform(0.25, 0.96), 2)
        age = round(rng.uniform(3.0, 29.0), 1)
        days_since = rng.randint(18, 220)
        deadline = 1 if severity > 0.85 else (2 if severity > 0.68 else rng.randint(3, 12))
        priority = (
            "Critical" if severity >= 0.88 and deadline <= 1
            else "High" if severity >= 0.72
            else "Medium" if severity >= 0.48
            else "Low"
        )
        loc_km = round(rng.uniform(sec.from_km + 0.5, sec.to_km - 0.5), 1)
        dur = max(30, min(135, spec[3] + rng.choice([-15, -10, 0, 0, 10, 15])))
        predecessor_id = None
        if idx == 12:
            predecessor_id = "REQ-001"
        elif idx == 20:
            predecessor_id = "REQ-002"
        req_list.append(
            MaintenanceRequest(
                id=f"REQ-{idx:03d}",
                title=f"{spec[0]} at Km {loc_km:.1f}",
                department=dept,
                task_type=spec[0],
                section_id=sec.id,
                location_km=loc_km,
                planned_duration_min=dur,
                uncertainty_buffer_min=10 if dur >= 75 else 5,
                defect_severity=severity,
                asset_age_years=age,
                days_since_last_maint=days_since,
                deadline_days=deadline,
                traffic_density_score=round(sec.criticality, 2),
                base_priority=priority,
                required_skill=spec[1],
                required_equipment_type=spec[2],
                requires_ohe_isolation=spec[4],
                requires_traffic_block=True,
                predecessor_id=predecessor_id,
                earliest_start_min=0,
                latest_end_min=420,
                status="Pending",
                notes=f"Routine/defect-triggered {dept} possession request on {sec.name}.",
            )
        )
    db.add_all(req_list)
    db.commit()

    return {
        "seeded": True,
        "sections": len(sections),
        "crews": len(crews),
        "equipment": len(equipment_specs),
        "trains": tm_idx - 1,
        "compatibility_rules": len(COMPATIBILITY_RULES),
        "history_records": len(history_rows),
        "maintenance_requests": 100,
    }
