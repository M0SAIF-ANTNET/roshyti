"""The optimizer must beat the two naive strategies on constructed cases.

Every comparison uses the same payload, the same eligibility filter and the same
cost function; only the allocation strategy differs.
"""

from __future__ import annotations

from app.baselines import cheapest_per_item_baseline, nearest_pharmacy_baseline
from app.schemas import SolveRequest
from builders import allocated, by_strategy, inv, item, payload, ph, resolved_weights, run


def _baselines(p: dict):
    request = SolveRequest.model_validate(p)
    weights = resolved_weights(p)
    return nearest_pharmacy_baseline(request, weights), cheapest_per_item_baseline(request, weights)


def test_bundled_plan_beats_cheapest_per_item_once_delivery_is_counted():
    p = payload(
        items=[item("med-a", 1, "Med A"), item("med-b", 1, "Med B")],
        pharmacies=[
            ph("PH-BOTH", delivery_fee=10, inventory=[inv("med-a", 100.0, 5), inv("med-b", 100.0, 5)]),
            ph("PH-A", lat=30.10, lon=31.30, delivery_fee=60, inventory=[inv("med-a", 70.0, 5)]),
            ph("PH-B", lat=30.12, lon=31.32, delivery_fee=60, inventory=[inv("med-b", 70.0, 5)]),
        ],
    )
    engine = by_strategy(run(p))["min_cost"]
    nearest, cheapest = _baselines(p)

    print(
        f"\n[bundled] engine={engine.total_cost} EGP/{engine.pharmacies_used} pharmacies"
        f" | cheapest-per-item={cheapest.total_cost} EGP/{cheapest.pharmacies_used} pharmacies"
        f" | nearest={nearest.total_cost} EGP"
    )

    assert cheapest.feasible
    assert cheapest.medicine_cost == 140.0
    assert cheapest.delivery_cost == 120.0
    assert cheapest.total_cost == 260.0
    assert engine.total_cost == 210.0
    assert engine.total_cost < cheapest.total_cost


def test_engine_beats_nearest_pharmacy_which_is_not_the_cheapest():
    p = payload(
        items=[item("med-a", 2, "Med A")],
        pharmacies=[
            ph("PH-NEAR", lat=30.045, lon=31.236, delivery_fee=20, inventory=[inv("med-a", 300.0, 5)]),
            ph("PH-FAR", lat=30.20, lon=31.40, delivery_fee=20, inventory=[inv("med-a", 150.0, 5)]),
        ],
        weights={"splitPenalty": 0.0, "timePenaltyPerMinute": 0.0, "transportPerKm": 3.0, "uncertaintyPerUnit": 0.0},
    )
    engine = by_strategy(run(p))["min_cost"]
    nearest, _ = _baselines(p)

    print(f"\n[nearest] engine={engine.total_cost} EGP | nearest-only={nearest.total_cost} EGP")

    assert nearest.feasible
    assert allocated(nearest) == {"PH-NEAR": {"med-a": 2}}
    assert engine.total_cost < nearest.total_cost


def test_nearest_pharmacy_cannot_fulfil_a_split_prescription():
    p = payload(
        items=[item("med-a", 1, "Med A"), item("med-b", 1, "Med B")],
        pharmacies=[
            ph("PH-NEAR", delivery_fee=15, inventory=[inv("med-a", 50.0, 5)]),
            ph("PH-FAR", lat=30.06, lon=31.25, delivery_fee=25, inventory=[inv("med-b", 80.0, 5)]),
        ],
    )
    engine = by_strategy(run(p))["min_cost"]
    nearest, _ = _baselines(p)

    print(f"\n[split] engine={engine.total_cost} EGP | nearest-only feasible={nearest.feasible}")

    assert nearest.feasible is False
    assert [u.medicine_id for u in nearest.unfulfilled] == ["med-b"]
    assert engine.pharmacies_used == 2


def test_baselines_respect_the_same_eligibility_filter():
    """The baselines use the same rule as the engine: the time limit decides."""
    p = payload(
        items=[item("med-a", 1, "Med A")],
        pharmacies=[
            ph("PH-CLOSED", lat=30.06, lon=31.26, open_now=False, minutes=120, inventory=[inv("med-a", 1.0, 5)]),
            ph("PH-OPEN", minutes=30, inventory=[inv("med-a", 100.0, 5)]),
            ph("PH-TOO-SLOW", minutes=900, inventory=[inv("med-a", 1.0, 5)]),
        ],
        max_minutes=240,
    )
    nearest, cheapest = _baselines(p)
    assert [a.pharmacy_id for a in nearest.allocations] == ["PH-OPEN"]
    assert [a.pharmacy_id for a in cheapest.allocations] == ["PH-CLOSED"]


def test_baselines_report_no_plan_when_nothing_is_eligible():
    p = payload(
        items=[item("med-a", 1, "Med A")],
        pharmacies=[ph("PH-SLOW", minutes=900, inventory=[inv("med-a", 1.0, 5)])],
        max_minutes=240,
    )
    nearest, cheapest = _baselines(p)
    assert nearest.feasible is False and nearest.allocations == []
    assert cheapest.feasible is False and cheapest.allocations == []
