from datetime import datetime
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from .database import Base


class RailwaySection(Base):
    __tablename__ = "railway_sections"

    id = Column(String(24), primary_key=True)
    name = Column(String(120), nullable=False)
    division = Column(String(60), nullable=False, default="Vijayawada (SCR)")
    from_station = Column(String(80), nullable=False)
    to_station = Column(String(80), nullable=False)
    from_km = Column(Float, nullable=False)
    to_km = Column(Float, nullable=False)
    length_km = Column(Float, nullable=False)
    track_count = Column(Integer, nullable=False, default=2)
    electrified = Column(Boolean, nullable=False, default=True)
    speed_limit_kmph = Column(Integer, nullable=False, default=130)
    criticality = Column(Float, nullable=False, default=0.7)  # 0.0 to 1.0
    from_lat = Column(Float, nullable=False)
    from_lng = Column(Float, nullable=False)
    to_lat = Column(Float, nullable=False)
    to_lng = Column(Float, nullable=False)
    line_code = Column(String(32), nullable=False, default="UP/DN")


class TrainMovement(Base):
    __tablename__ = "train_movements"

    id = Column(String(24), primary_key=True)
    train_number = Column(String(16), nullable=False)
    train_name = Column(String(100), nullable=False)
    train_type = Column(String(32), nullable=False)  # Superfast, Express, Passenger, Freight
    section_id = Column(String(24), ForeignKey("railway_sections.id"), nullable=False, index=True)
    direction = Column(String(8), nullable=False)  # UP / DOWN
    entry_min = Column(Integer, nullable=False)  # minutes from 00:00
    exit_min = Column(Integer, nullable=False)
    scheduled_delay_min = Column(Integer, nullable=False, default=0)
    priority_weight = Column(Integer, nullable=False, default=5)  # 1-10
    day_pattern = Column(String(32), nullable=False, default="Daily")
    section = relationship("RailwaySection")


class Crew(Base):
    __tablename__ = "crews"

    id = Column(String(24), primary_key=True)
    name = Column(String(80), nullable=False)
    department = Column(String(16), nullable=False, index=True)  # ENG, S&T, TRD
    skills = Column(JSON, nullable=False, default=list)
    base_station = Column(String(80), nullable=False)
    available_from_min = Column(Integer, nullable=False, default=0)
    available_to_min = Column(Integer, nullable=False, default=420)
    is_available = Column(Boolean, nullable=False, default=True)
    headcount = Column(Integer, nullable=False, default=8)
    ohe_certified = Column(Boolean, nullable=False, default=False)


class Equipment(Base):
    __tablename__ = "equipment"

    id = Column(String(24), primary_key=True)
    name = Column(String(80), nullable=False)
    equipment_type = Column(String(48), nullable=False)
    department = Column(String(16), nullable=False, index=True)
    home_station = Column(String(80), nullable=False)
    available_from_min = Column(Integer, nullable=False, default=0)
    available_to_min = Column(Integer, nullable=False, default=420)
    is_available = Column(Boolean, nullable=False, default=True)
    condition_score = Column(Float, nullable=False, default=0.9)


class CompatibilityRule(Base):
    __tablename__ = "compatibility_rules"

    id = Column(String(32), primary_key=True)
    dept_a = Column(String(16), nullable=False)
    dept_b = Column(String(16), nullable=False)
    task_type_a = Column(String(64), nullable=False)
    task_type_b = Column(String(64), nullable=False)
    compatible = Column(Boolean, nullable=False)
    min_separation_km = Column(Float, nullable=False, default=0.0)
    requires_ohe_isolation = Column(Boolean, nullable=False, default=False)
    requires_joint_supervision = Column(Boolean, nullable=False, default=False)
    condition_note = Column(Text, nullable=False)


class MaintenanceRequest(Base):
    __tablename__ = "maintenance_requests"

    id = Column(String(24), primary_key=True)
    title = Column(String(120), nullable=False)
    department = Column(String(16), nullable=False, index=True)  # ENG, S&T, TRD
    task_type = Column(String(64), nullable=False)
    section_id = Column(String(24), ForeignKey("railway_sections.id"), nullable=False, index=True)
    location_km = Column(Float, nullable=False)
    planned_duration_min = Column(Integer, nullable=False)
    predicted_duration_min = Column(Float, nullable=True)
    uncertainty_buffer_min = Column(Integer, nullable=False, default=10)
    defect_severity = Column(Float, nullable=False, default=0.5)  # 0.0-1.0
    asset_age_years = Column(Float, nullable=False, default=10.0)
    days_since_last_maint = Column(Integer, nullable=False, default=60)
    deadline_days = Column(Integer, nullable=False, default=3)
    traffic_density_score = Column(Float, nullable=False, default=0.7)
    base_priority = Column(String(16), nullable=False, default="Medium")  # Critical, High, Medium, Low
    ml_risk_score = Column(Float, nullable=True)  # 0.0 - 100.0
    ml_risk_drivers = Column(JSON, nullable=True, default=list)
    required_skill = Column(String(48), nullable=False)
    required_equipment_type = Column(String(48), nullable=True)
    requires_ohe_isolation = Column(Boolean, nullable=False, default=False)
    requires_traffic_block = Column(Boolean, nullable=False, default=True)
    predecessor_id = Column(String(24), ForeignKey("maintenance_requests.id"), nullable=True)
    earliest_start_min = Column(Integer, nullable=False, default=0)
    latest_end_min = Column(Integer, nullable=False, default=420)
    status = Column(String(24), nullable=False, default="Pending")  # Pending, Scheduled, Completed, Deferred
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    notes = Column(Text, nullable=True)
    section = relationship("RailwaySection")


class ExecutionHistory(Base):
    __tablename__ = "execution_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    request_id = Column(String(24), nullable=True)
    department = Column(String(16), nullable=False, index=True)
    task_type = Column(String(64), nullable=False)
    section_id = Column(String(24), ForeignKey("railway_sections.id"), nullable=False)
    planned_duration_min = Column(Integer, nullable=False)
    actual_duration_min = Column(Float, nullable=False)
    defect_severity = Column(Float, nullable=False)
    asset_age_years = Column(Float, nullable=False)
    days_since_last_maint = Column(Integer, nullable=False)
    traffic_density_score = Column(Float, nullable=False)
    requires_ohe_isolation = Column(Boolean, nullable=False, default=False)
    had_weather_impact = Column(Boolean, nullable=False, default=False)
    completed_on_time = Column(Boolean, nullable=False, default=True)
    recorded_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class OptimizationRun(Base):
    __tablename__ = "optimization_runs"

    id = Column(String(32), primary_key=True)
    name = Column(String(120), nullable=False)
    algorithm = Column(String(48), nullable=False)  # RAILNEXUS_CPSAT, STANDARD_CPSAT, GREEDY
    horizon_start_min = Column(Integer, nullable=False, default=0)
    horizon_end_min = Column(Integer, nullable=False, default=420)
    weights = Column(JSON, nullable=False)
    enable_compatibility = Column(Boolean, nullable=False, default=True)
    enable_uncertainty_buffer = Column(Boolean, nullable=False, default=True)
    enable_ml_priority = Column(Boolean, nullable=False, default=True)
    solver_status = Column(String(24), nullable=False)  # OPTIMAL, FEASIBLE, INFEASIBLE
    objective_value = Column(Float, nullable=False, default=0.0)
    runtime_ms = Column(Float, nullable=False, default=0.0)
    total_requests = Column(Integer, nullable=False, default=0)
    scheduled_count = Column(Integer, nullable=False, default=0)
    deferred_count = Column(Integer, nullable=False, default=0)
    shared_block_count = Column(Integer, nullable=False, default=0)
    total_downtime_min = Column(Integer, nullable=False, default=0)
    train_disruption_min = Column(Integer, nullable=False, default=0)
    resource_conflicts = Column(Integer, nullable=False, default=0)
    schedule_changes = Column(Integer, nullable=False, default=0)
    crew_utilization_pct = Column(Float, nullable=False, default=0.0)
    equipment_utilization_pct = Column(Float, nullable=False, default=0.0)
    validation_passed = Column(Boolean, nullable=False, default=False)
    validation_summary = Column(JSON, nullable=False, default=dict)
    agent_trace = Column(JSON, nullable=False, default=list)
    approval_status = Column(String(24), nullable=False, default="Pending Review")  # Pending Review, Approved, Revision Requested
    parent_run_id = Column(String(32), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    blocks = relationship("ScheduledBlock", back_populates="run", cascade="all, delete-orphan")


class ScheduledBlock(Base):
    __tablename__ = "scheduled_blocks"

    id = Column(Integer, primary_key=True, autoincrement=True)
    run_id = Column(String(32), ForeignKey("optimization_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    request_id = Column(String(24), ForeignKey("maintenance_requests.id"), nullable=False)
    section_id = Column(String(24), ForeignKey("railway_sections.id"), nullable=False)
    block_group_id = Column(String(32), nullable=True)  # shared possession ID if co-located
    is_shared_block = Column(Boolean, nullable=False, default=False)
    start_min = Column(Integer, nullable=False)
    end_min = Column(Integer, nullable=False)
    effective_duration_min = Column(Integer, nullable=False)
    assigned_crew_id = Column(String(24), ForeignKey("crews.id"), nullable=True)
    assigned_equipment_id = Column(String(24), ForeignKey("equipment.id"), nullable=True)
    affected_trains = Column(JSON, nullable=False, default=list)
    train_delay_min = Column(Integer, nullable=False, default=0)
    compatibility_note = Column(Text, nullable=True)
    explanation = Column(Text, nullable=True)
    status = Column(String(24), nullable=False, default="Scheduled")  # Scheduled, Deferred

    run = relationship("OptimizationRun", back_populates="blocks")
    request = relationship("MaintenanceRequest")
    section = relationship("RailwaySection")
    crew = relationship("Crew")
    equipment = relationship("Equipment")


class DisruptionEvent(Base):
    __tablename__ = "disruption_events"

    id = Column(String(32), primary_key=True)
    base_run_id = Column(String(32), nullable=False)
    revised_run_id = Column(String(32), nullable=False)
    disruption_type = Column(String(32), nullable=False)  # train_delay, overrun, crew_unavailable, equipment_fault
    target_id = Column(String(32), nullable=False)
    target_label = Column(String(120), nullable=False)
    magnitude_min = Column(Integer, nullable=False, default=0)
    description = Column(Text, nullable=False)
    impacted_requests = Column(JSON, nullable=False, default=list)
    diff_summary = Column(JSON, nullable=False, default=dict)
    task_diffs = Column(JSON, nullable=False, default=list)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class ApprovalAuditLog(Base):
    __tablename__ = "approval_audit_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    run_id = Column(String(32), nullable=False, index=True)
    actor_name = Column(String(80), nullable=False)
    actor_role = Column(String(80), nullable=False)
    decision = Column(String(32), nullable=False)  # Approved, Revision Requested, Simulated, Optimized
    comment = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class BenchmarkRun(Base):
    __tablename__ = "benchmark_runs"

    id = Column(String(32), primary_key=True)
    scenario_count = Column(Integer, nullable=False)
    horizon_end_min = Column(Integer, nullable=False)
    results = Column(JSON, nullable=False)
    ablation = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
