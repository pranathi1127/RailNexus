import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_SQLITE_URL = f"sqlite:///{DATA_DIR / 'railnexus.db'}"
DATABASE_URL = os.getenv("DATABASE_URL", DEFAULT_SQLITE_URL)

# Normalize postgres:// if passed by cloud platforms
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

# Planning horizon in minutes from midnight (00:00 to 07:00 = 420 min primary night corridor,
# expandable up to 1440 min = 24 hours for extended horizon scenarios)
DEFAULT_HORIZON_START = 0       # 00:00
DEFAULT_HORIZON_END = 420       # 07:00 (420 min)
TIME_SLOT_GRANULARITY = 5       # 5-minute discrete ticks for CP-SAT

# Default objective weights for multi-objective optimization
DEFAULT_WEIGHTS = {
    "w_train_disruption": 10,
    "w_downtime": 3,
    "w_resource_conflict": 25,
    "w_schedule_change": 8,
}
