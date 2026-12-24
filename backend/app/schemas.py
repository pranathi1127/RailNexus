from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class MaintenanceRequestCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=120)
    department: str = Field(..., pattern="^(ENG|S&T|TRD)$")
    task_type: str = Field(..., min_length=2, max_length=64)
    section_id: str
    location_km: Optional[float] = None
    planned_duration_min: int = Field(..., ge=15, le=300)
    defect_severity: float = Field(0.6, ge=0.0, le=1.0)
    asset_age_years: float = Field(10.0, ge=0.0, le=60.0)
    days_since_last_maint: int = Field(60, ge=0, le=730)
    deadline_days: int = Field(3, ge=0, le=30)
    base_priority: str = Field("Medium", pattern="^(Critical|High|Medium|Low)$")
    required_skill: Optional[str] = None
    required_equipment_type: Optional[str] = None
    requires_ohe_isolation: bool = False
    requires_traffic_block: bool = True
    predecessor_id: Optional[str] = None
    earliest_start_min: int = Field(0, ge=0, le=1440)
    latest_end_min: int = Field(420, ge=30, le=1440)
    notes: Optional[str] = None


class MaintenanceRequestUpdate(BaseModel):
    title: Optional[str] = None
    base_priority: Optional[str] = Field(None, pattern="^(Critical|High|Medium|Low)$")
    planned_duration_min: Optional[int] = Field(None, ge=15, le=300)
    defect_severity: Optional[float] = Field(None, ge=0.0, le=1.0)
    deadline_days: Optional[int] = Field(None, ge=0, le=30)
    status: Optional[str] = Field(None, pattern="^(Pending|Scheduled|Completed|Deferred)$")
    notes: Optional[str] = None


class CompleteRequestPayload(BaseModel):
    actual_duration_min: float = Field(..., ge=5, le=600)
    had_weather_impact: bool = False
    notes: Optional[str] = None


class OptimizationWeights(BaseModel):
    w_train_disruption: int = Field(10, ge=1, le=50)
    w_downtime: int = Field(3, ge=1, le=50)
    w_resource_conflict: int = Field(25, ge=1, le=100)
    w_schedule_change: int = Field(8, ge=1, le=50)


class OptimizePayload(BaseModel):
    name: Optional[str] = "Corridor Block Plan"
    horizon_start_min: int = Field(0, ge=0, le=720)
    horizon_end_min: int = Field(420, ge=180, le=1440)
    weights: OptimizationWeights = Field(default_factory=OptimizationWeights)
    enable_compatibility: bool = True
    enable_uncertainty_buffer: bool = True
    enable_ml_priority: bool = True
    algorithm: str = Field("RAILNEXUS_CPSAT", pattern="^(RAILNEXUS_CPSAT|STANDARD_CPSAT|GREEDY)$")
    max_requests: int = Field(100, ge=5, le=150)


class SimulatePayload(BaseModel):
    base_run_id: Optional[str] = None
    disruption_type: str = Field(
        ..., pattern="^(train_delay|overrun|crew_unavailable|equipment_fault)$"
    )
    target_id: str
    magnitude_min: int = Field(45, ge=0, le=240)
    description: Optional[str] = None
    w_schedule_change: int = Field(12, ge=1, le=50)


class ApprovalPayload(BaseModel):
    actor_name: str = Field(..., min_length=2, max_length=80)
    actor_role: str = Field("Chief Controller", min_length=2, max_length=80)
    decision: str = Field(..., pattern="^(Approved|Revision Requested)$")
    comment: str = Field(..., min_length=4, max_length=600)


class BenchmarkPayload(BaseModel):
    scenario_count: int = Field(5, ge=3, le=10)
    horizon_end_min: int = Field(420, ge=300, le=720)


class ORMBase(BaseModel):
    class Config:
        from_attributes = True


class AuditLogOut(ORMBase):
    id: int
    run_id: str
    actor_name: str
    actor_role: str
    decision: str
    comment: str
    created_at: datetime


class GenericStatusOut(BaseModel):
    ok: bool
    message: str
    data: Optional[Dict[str, Any]] = None
