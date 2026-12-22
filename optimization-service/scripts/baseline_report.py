"""Print the optimizer-vs-naive-baseline comparison table.

    .venv/bin/python scripts/baseline_report.py
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tests"))

from app.baselines import cheapest_per_item_baseline, nearest_pharmacy_baseline  # noqa: E402
from app.costing import resolve_weights  # noqa: E402
from app.engine import solve  # noqa: E402
from app.schemas import SolveRequest  # noqa: E402
from builders import inv, item, payload, ph  # noqa: E402

NO_SOFT = {"splitPenalty": 0.0, "timePenaltyPerMinute": 0.0, "transportPerKm": 0.0, "uncertaintyPerUnit": 0.0}

SCENARIOS = {
    "bundled beats per-item": payload(
        items=[item("med-a", 1, "Med A"), item("med-b", 1, "Med B")],
        pharmacies=[
            ph("PH-BOTH", delivery_fee=10, inventory=[inv("med-a", 100.0, 5), inv("med-b", 100.0, 5)]),
            ph("PH-A", lat=30.10, lon=31.30, delivery_fee=60, inventory=[inv("med-a", 70.0, 5)]),
            ph("PH-B", lat=30.12, lon=31.32, delivery_fee=60, inventory=[inv("med-b", 70.0, 5)]),
        ],
    ),
    "nearest is not cheapest": payload(
        items=[item("med-a", 2, "Med A")],
        pharmacies=[
            ph("PH-NEAR", lat=30.045, lon=31.236, delivery_fee=20, inventory=[inv("med-a", 300.0, 5)]),
            ph("PH-FAR", lat=30.20, lon=31.40, delivery_fee=20, inventory=[inv("med-a", 150.0, 5)]),
        ],
        weights={"splitPenalty": 0.0, "timePenaltyPerMinute": 0.0, "transportPerKm": 3.0, "uncertaintyPerUnit": 0.0},
    ),
    "nearest cannot split": payload(
        items=[item("med-a", 1, "Med A"), item("med-b", 1, "Med B")],
        pharmacies=[
            ph("PH-NEAR", delivery_fee=15, inventory=[inv("med-a", 50.0, 5)]),
            ph("PH-FAR", lat=30.06, lon=31.25, delivery_fee=25, inventory=[inv("med-b", 80.0, 5)]),
        ],
    ),
    "stock cap splits order": payload(
        items=[item("med-a", 5, "Med A")],
        pharmacies=[
            ph("PH-CHEAP", delivery_fee=10, inventory=[inv("med-a", 50.0, 2)]),
            ph("PH-BULK", delivery_fee=10, inventory=[inv("med-a", 60.0, 10)]),
        ],
    ),
    "speed vs cost": payload(
        items=[item("med-a", 1, "Med A")],
        pharmacies=[
            ph("PH-SLOW", minutes=60, inventory=[inv("med-a", 100.0, 5)]),
            ph("PH-FAST", minutes=20, inventory=[inv("med-a", 200.0, 5)]),
        ],
    ),
    "default cost preset": payload(
        items=[item("med-a", 2, "Med A"), item("med-b", 1, "Med B")],
        pharmacies=[
            ph("PH-1", delivery_fee=12.5, minutes=35, inventory=[inv("med-a", 40.0, 2), inv("med-b", 70.0, 2)]),
            ph("PH-2", lat=30.07, lon=31.26, delivery_fee=18, minutes=50, inventory=[inv("med-a", 42.0, 3)]),
            ph("PH-3", lat=30.02, lon=31.21, delivery_fee=8, minutes=70, inventory=[inv("med-b", 65.0, 1)]),
        ],
        weights=None,
    ),
}


def main() -> None:
    cols = (26, 16, 7, 6, 14, 14)
    header = (
        "scenario".ljust(cols[0])
        + "engine".rjust(cols[1])
        + "pharm".rjust(cols[2])
        + "min".rjust(cols[3])
        + "nearest".rjust(cols[4])
        + "cheapest/item".rjust(cols[5])
    )
    print(header)
    print("-" * len(header))
    for name, raw in SCENARIOS.items():
        request = SolveRequest.model_validate(raw)
        weights = resolve_weights(request.priority, request.weights)
        response = solve(request)
        nearest = nearest_pharmacy_baseline(request, weights)
        cheapest = cheapest_per_item_baseline(request, weights)

        if response.plans:
            best = min(response.plans, key=lambda p: p.total_cost)
            engine = f"{best.total_cost:.2f} EGP"
            pharmacies = str(best.pharmacies_used)
            minutes = str(best.estimated_delivery_minutes)
        else:
            engine, pharmacies, minutes = "infeasible", "-", "-"

        def cell(result) -> str:
            return f"{result.total_cost:.2f}" if result.feasible else "cannot fulfil"

        print(
            name.ljust(cols[0])
            + engine.rjust(cols[1])
            + pharmacies.rjust(cols[2])
            + minutes.rjust(cols[3])
            + cell(nearest).rjust(cols[4])
            + cell(cheapest).rjust(cols[5])
        )

    print("\nAll figures in EGP, computed with the same cost function for every column.")
    print("'cannot fulfil' means that naive strategy leaves part of the prescription unbought.")


if __name__ == "__main__":
    main()
