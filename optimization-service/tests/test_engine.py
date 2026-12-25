"""Behavioural tests for the CP-SAT fulfillment optimizer."""

from __future__ import annotations

import pytest

from builders import (
    CAIRO,
    NO_SOFT_COSTS,
    allocated,
    by_strategy,
    delivered_units,
    inv,
    item,
    payload,
    ph,
    run,
)

STRATEGIES = {"min_cost", "min_time", "min_pharmacies"}


def test_one_pharmacy_covers_the_whole_prescription():
    p = payload(
        items=[item("med-amox", 2, "Amoxicillin 500mg"), item("med-para", 1, "Paracetamol 500mg")],
        pharmacies=[
            ph("PH-1", delivery_fee=20, minutes=40, inventory=[inv("med-amox", 45.0, 10), inv("med-para", 15.0, 10)]),
            ph("PH-2", lat=30.06, lon=31.25, delivery_fee=15, minutes=25, inventory=[inv("med-amox", 60.0, 3)]),
        ],
    )
    resp = run(p)

    assert resp.status == "optimal"
    assert set(by_strategy(resp)) == STRATEGIES
    for plan in resp.plans:
        assert plan.unfulfilled == []
        assert plan.pharmacies_used == 1
        assert allocated(plan) == {"PH-1": {"med-amox": 2, "med-para": 1}}
        # 2 * 45 + 1 * 15 + 20 delivery, no soft costs switched on
        assert plan.medicine_cost == 105.0
        assert plan.delivery_cost == 20.0
        assert plan.total_cost == 125.0


def test_two_pharmacies_together_cover_the_prescription():
    p = payload(
        items=[item("med-a", 1, "Med A"), item("med-b", 1, "Med B")],
        pharmacies=[
            ph("PH-A", delivery_fee=15, minutes=40, inventory=[inv("med-a", 50.0, 5)]),
            ph("PH-B", lat=30.06, lon=31.25, delivery_fee=25, minutes=60, inventory=[inv("med-b", 80.0, 5)]),
        ],
    )
    resp = run(p)

    assert resp.status == "optimal"
    assert resp.missing == []
    for plan in resp.plans:
        assert plan.pharmacies_used == 2
        assert plan.delivery_cost == 40.0
        assert allocated(plan) == {"PH-A": {"med-a": 1}, "PH-B": {"med-b": 1}}
        assert plan.estimated_delivery_minutes == 60  # slowest leg wins
    assert by_strategy(resp)["min_cost"].total_cost == 170.0


def test_stock_cap_forces_a_split_even_when_one_pharmacy_is_cheaper():
    p = payload(
        items=[item("med-a", 5, "Med A")],
        pharmacies=[
            ph("PH-CHEAP", delivery_fee=10, inventory=[inv("med-a", 50.0, 2)]),
            ph("PH-BULK", delivery_fee=10, inventory=[inv("med-a", 60.0, 10)]),
        ],
    )
    resp = run(p)
    cost_plan = by_strategy(resp)["min_cost"]
    few_plan = by_strategy(resp)["min_pharmacies"]

    # Cheapest valid answer takes the 2 cheap units and buys the rest at 60.
    assert allocated(cost_plan) == {"PH-CHEAP": {"med-a": 2}, "PH-BULK": {"med-a": 3}}
    assert cost_plan.medicine_cost == 280.0
    assert cost_plan.total_cost == 300.0

    # One-stop answer pays a higher unit price to avoid a second pharmacy.
    assert few_plan.pharmacies_used == 1
    assert allocated(few_plan) == {"PH-BULK": {"med-a": 5}}
    assert few_plan.total_cost == 310.0


def test_cheapest_individual_items_lose_to_a_bundled_plan():
    """Buying every item at its lowest unit price costs more once delivery is counted."""
    p = payload(
        items=[item("med-a", 1, "Med A"), item("med-b", 1, "Med B")],
        pharmacies=[
            ph("PH-BOTH", delivery_fee=10, inventory=[inv("med-a", 100.0, 5), inv("med-b", 100.0, 5)]),
            ph("PH-A", lat=30.10, lon=31.30, delivery_fee=60, inventory=[inv("med-a", 70.0, 5)]),
            ph("PH-B", lat=30.12, lon=31.32, delivery_fee=60, inventory=[inv("med-b", 70.0, 5)]),
        ],
    )
    resp = run(p)
    cost_plan = by_strategy(resp)["min_cost"]

    assert cost_plan.total_cost == 210.0  # 100 + 100 + 10
    assert cost_plan.pharmacies_used == 1
    # The per-item-cheapest route would be 70 + 70 + 60 + 60 = 260.
    assert 70 + 70 + 60 + 60 == 260 > cost_plan.total_cost


def test_nearest_pharmacy_is_not_the_cheapest_plan():
    p = payload(
        items=[item("med-a", 1, "Med A")],
        pharmacies=[
            ph("PH-NEAR", lat=30.045, lon=31.236, delivery_fee=20, inventory=[inv("med-a", 300.0, 5)]),
            ph("PH-FAR", lat=30.20, lon=31.40, delivery_fee=20, inventory=[inv("med-a", 150.0, 5)]),
        ],
        weights={**NO_SOFT_COSTS, "transportPerKm": 3.0},
    )
    resp = run(p)
    cost_plan = by_strategy(resp)["min_cost"]

    assert allocated(cost_plan) == {"PH-FAR": {"med-a": 1}}
    assert cost_plan.medicine_cost == 150.0
    # Transport is charged for the chosen pharmacy only, and it is further away.
    assert cost_plan.transportation_cost > 3.0
    assert cost_plan.total_cost < 300.0 + 20.0


def test_min_time_and_min_cost_choose_different_pharmacies():
    p = payload(
        items=[item("med-a", 1, "Med A")],
        pharmacies=[
            ph("PH-SLOW", minutes=60, inventory=[inv("med-a", 100.0, 5)]),
            ph("PH-FAST", minutes=20, inventory=[inv("med-a", 200.0, 5)]),
        ],
    )
    resp = run(p)
    plans = by_strategy(resp)

    assert allocated(plans["min_cost"]) == {"PH-SLOW": {"med-a": 1}}
    assert plans["min_cost"].total_cost == 100.0
    assert plans["min_cost"].estimated_delivery_minutes == 60

    assert allocated(plans["min_time"]) == {"PH-FAST": {"med-a": 1}}
    assert plans["min_time"].estimated_delivery_minutes == 20
    assert plans["min_time"].total_cost == 200.0


def test_max_delivery_time_excludes_the_cheap_far_pharmacy():
    p = payload(
        items=[item("med-a", 1, "Med A")],
        pharmacies=[
            ph("PH-NEAR", minutes=30, inventory=[inv("med-a", 120.0, 5)]),
            ph("PH-FAR", lat=30.30, lon=31.50, minutes=90, inventory=[inv("med-a", 60.0, 5)]),
        ],
        max_minutes=45,
    )
    resp = run(p)

    assert resp.status == "optimal"
    for plan in resp.plans:
        assert allocated(plan) == {"PH-NEAR": {"med-a": 1}}
        assert plan.estimated_delivery_minutes == 30
    assert any(e.pharmacy_id == "PH-FAR" and "90" in e.reason for e in resp.diagnostics.excluded)


def test_closed_pharmacy_is_used_when_it_still_delivers_in_time():
    """A pharmacy that opens in an hour is a real option, not a dead end.

    estimatedDeliveryMinutes already carries the wait, so a shut pharmacy that
    can still deliver inside the customer's limit competes on the same terms.
    """
    p = payload(
        items=[item("med-a", 1, "Med A")],
        pharmacies=[
            ph("PH-CLOSED", open_now=False, minutes=90, inventory=[inv("med-a", 10.0, 5)]),
            ph("PH-OPEN", minutes=30, inventory=[inv("med-a", 100.0, 5)]),
        ],
        weights=NO_SOFT_COSTS,
    )
    resp = run(p)
    assert resp.diagnostics.eligible_pharmacies == 2
    assert allocated(by_strategy(resp)["min_cost"]) == {"PH-CLOSED": {"med-a": 1}}


def test_closed_pharmacy_whose_wait_exceeds_the_limit_is_excluded():
    p = payload(
        items=[item("med-a", 1, "Med A")],
        pharmacies=[
            ph("PH-CLOSED-LATE", open_now=False, minutes=300, inventory=[inv("med-a", 10.0, 5)]),
            ph("PH-OPEN", minutes=30, inventory=[inv("med-a", 100.0, 5)]),
        ],
        max_minutes=240,
    )
    resp = run(p)
    assert allocated(by_strategy(resp)["min_cost"]) == {"PH-OPEN": {"med-a": 1}}
    excluded = {e.pharmacy_id: e.reason for e in resp.diagnostics.excluded}
    assert "PH-CLOSED-LATE" in excluded and "300" in excluded["PH-CLOSED-LATE"]


def test_unconfirmed_stock_loses_to_confirmed_stock_at_equal_price():
    p = payload(
        items=[item("med-a", 3, "Med A")],
        pharmacies=[
            ph("PH-CONF", delivery_fee=10, confirmed=True, inventory=[inv("med-a", 100.0, 5)]),
            ph("PH-UNCONF", delivery_fee=10, confirmed=False, inventory=[inv("med-a", 100.0, 5)]),
        ],
        weights={**NO_SOFT_COSTS, "uncertaintyPerUnit": 5.0},
    )
    resp = run(p)
    plan = by_strategy(resp)["min_cost"]

    assert allocated(plan) == {"PH-CONF": {"med-a": 3}}
    assert plan.uncertain_units == 0
    assert plan.total_cost == 310.0


def test_plan_built_on_unconfirmed_stock_is_flagged():
    p = payload(
        items=[item("med-a", 3, "Med A")],
        pharmacies=[ph("PH-UNCONF", delivery_fee=10, confirmed=False, inventory=[inv("med-a", 100.0, 5)])],
        weights={**NO_SOFT_COSTS, "uncertaintyPerUnit": 5.0},
    )
    resp = run(p)
    plan = by_strategy(resp)["min_cost"]

    assert plan.uncertain_units == 3
    assert plan.uncertainty_penalty == 15.0
    assert "not confirmed" in plan.explanation


def test_one_unavailable_item_returns_infeasible_with_the_missing_quantity():
    p = payload(
        items=[item("med-a", 2, "Med A"), item("med-missing", 4, "Med Missing")],
        pharmacies=[
            ph("PH-1", inventory=[inv("med-a", 50.0, 5), inv("med-missing", 30.0, 1)]),
        ],
    )
    resp = run(p)

    assert resp.status == "infeasible"
    assert resp.plans == []
    assert [m.medicine_id for m in resp.missing] == ["med-missing"]
    missing = resp.missing[0]
    assert (missing.required, missing.available) == (4, 1)
    assert "Med Missing" in resp.reason
    assert resp.next_steps  # actionable, and free of medical advice


def test_no_feasible_plan_when_no_pharmacy_can_serve():
    p = payload(
        items=[item("med-a", 1, "Med A")],
        pharmacies=[ph("PH-1", minutes=600, inventory=[inv("med-a", 50.0, 5)])],
        max_minutes=240,
    )
    resp = run(p)

    assert resp.status == "infeasible"
    assert resp.plans == []
    assert resp.missing[0].available == 0
    assert "cannot deliver" in resp.reason


def test_no_pharmacies_at_all_is_infeasible_not_an_error():
    p = payload(items=[item("med-a", 1, "Med A")], pharmacies=[])
    resp = run(p)
    assert resp.status == "infeasible"
    assert "No pharmacies" in resp.reason


def test_duplicate_prescription_lines_are_aggregated():
    p = payload(
        items=[item("med-a", 2, line="line-1"), item("med-a", 3, line="line-2")],
        pharmacies=[ph("PH-1", inventory=[inv("med-a", 10.0, 10)])],
    )
    resp = run(p)
    plan = by_strategy(resp)["min_cost"]
    assert delivered_units(plan) == {"med-a": 5}
    assert plan.medicine_cost == 50.0


def test_duplicate_pharmacy_records_do_not_invent_stock():
    p = payload(
        items=[item("med-a", 6, "Med A")],
        pharmacies=[
            ph("PH-1", inventory=[inv("med-a", 10.0, 3)]),
            ph("PH-1", inventory=[inv("med-a", 10.0, 3)]),
        ],
    )
    resp = run(p)
    assert resp.status == "infeasible"
    assert resp.missing[0].available == 3
    assert any("duplicate" in e.reason for e in resp.diagnostics.excluded)


def test_every_plan_fulfils_every_line_and_components_add_up():
    p = payload(
        items=[item("med-a", 2, "Med A"), item("med-b", 1, "Med B"), item("med-c", 3, "Med C")],
        pharmacies=[
            ph("PH-1", delivery_fee=12.5, minutes=35, inventory=[inv("med-a", 40.0, 2), inv("med-c", 9.5, 4)]),
            ph("PH-2", lat=30.07, lon=31.26, delivery_fee=18, minutes=50, inventory=[inv("med-a", 42.0, 3), inv("med-b", 70.0, 2)]),
            ph("PH-3", lat=30.02, lon=31.21, delivery_fee=8, minutes=70, inventory=[inv("med-b", 65.0, 1), inv("med-c", 11.0, 6)]),
        ],
        weights={"splitPenalty": 7.0, "timePenaltyPerMinute": 0.5, "transportPerKm": 2.0, "uncertaintyPerUnit": 4.0},
    )
    resp = run(p)

    assert resp.status == "optimal"
    assert len(resp.plans) == 3
    for plan in resp.plans:
        assert delivered_units(plan) == {"med-a": 2, "med-b": 1, "med-c": 3}
        assert plan.unfulfilled == []
        total = (
            plan.medicine_cost
            + plan.delivery_cost
            + plan.transportation_cost
            + plan.split_penalty
            + plan.time_penalty
            + plan.uncertainty_penalty
        )
        assert total == pytest.approx(plan.total_cost, abs=0.011)
        assert plan.pharmacies_used == len(plan.allocations)
        assert plan.estimated_delivery_minutes == max(a.estimated_delivery_minutes for a in plan.allocations)
        assert plan.explanation
        for allocation in plan.allocations:
            assert allocation.medicine_subtotal == pytest.approx(
                sum(i.quantity * i.unit_price for i in allocation.items), abs=0.011
            )


def test_min_cost_plan_is_the_cheapest_of_the_three():
    p = payload(
        items=[item("med-a", 1, "Med A"), item("med-b", 1, "Med B")],
        pharmacies=[
            ph("PH-1", delivery_fee=10, minutes=90, inventory=[inv("med-a", 100.0, 5), inv("med-b", 100.0, 5)]),
            ph("PH-2", delivery_fee=40, minutes=20, inventory=[inv("med-a", 90.0, 5)]),
            ph("PH-3", delivery_fee=40, minutes=20, inventory=[inv("med-b", 90.0, 5)]),
        ],
    )
    resp = run(p)
    plans = by_strategy(resp)

    assert plans["min_cost"].total_cost == min(pl.total_cost for pl in resp.plans)
    assert plans["min_pharmacies"].pharmacies_used == min(pl.pharmacies_used for pl in resp.plans)
    assert plans["min_time"].estimated_delivery_minutes == min(
        pl.estimated_delivery_minutes for pl in resp.plans
    )


def test_priority_changes_the_recommended_plan():
    """Same inventory, different priority: cost picks the cheap slow one."""
    inventory = [
        ph("PH-CHEAP", minutes=90, delivery_fee=0, inventory=[inv("med-a", 100.0, 5)]),
        ph("PH-FAST", minutes=15, delivery_fee=0, inventory=[inv("med-a", 180.0, 5)]),
    ]
    items = [item("med-a", 1, "Med A")]

    cost_resp = run(payload(items=items, pharmacies=inventory, priority="cost",
                            weights={"splitPenalty": 10.0, "timePenaltyPerMinute": 0.0,
                                     "transportPerKm": 0.0, "uncertaintyPerUnit": 0.0}))
    speed_resp = run(payload(items=items, pharmacies=inventory, priority="speed",
                             weights={"splitPenalty": 2.0, "timePenaltyPerMinute": 2.0,
                                      "transportPerKm": 0.0, "uncertaintyPerUnit": 0.0}))

    assert allocated(by_strategy(cost_resp)["min_cost"]) == {"PH-CHEAP": {"med-a": 1}}
    assert allocated(by_strategy(speed_resp)["min_cost"]) == {"PH-FAST": {"med-a": 1}}


def test_solve_is_deterministic():
    p = payload(
        items=[item("med-a", 1, "Med A"), item("med-b", 2, "Med B")],
        pharmacies=[
            ph("PH-1", delivery_fee=10, inventory=[inv("med-a", 50.0, 1), inv("med-b", 20.0, 2)]),
            ph("PH-2", lat=30.06, lon=31.25, delivery_fee=10, inventory=[inv("med-a", 50.0, 1), inv("med-b", 20.0, 2)]),
        ],
    )
    first = run(p).model_dump(by_alias=True)
    second = run(p).model_dump(by_alias=True)
    first["diagnostics"].pop("solveTimeMs")
    second["diagnostics"].pop("solveTimeMs")
    assert first == second


def test_zero_stock_lines_are_ignored():
    p = payload(
        items=[item("med-a", 1, "Med A")],
        pharmacies=[ph("PH-1", inventory=[inv("med-a", 10.0, 0)]), ph("PH-2", inventory=[inv("med-a", 90.0, 1)])],
    )
    resp = run(p)
    assert allocated(by_strategy(resp)["min_cost"]) == {"PH-2": {"med-a": 1}}
    assert any(e.pharmacy_id == "PH-1" for e in resp.diagnostics.excluded)


def test_larger_instance_solves_quickly():
    """Ten pharmacies, fifty stock lines, twelve prescription lines."""
    import time

    pharmacies = []
    for p_index in range(10):
        stock = []
        for m_index in range(12):
            if (p_index + m_index) % 3 == 0:
                continue
            stock.append(inv(f"med-{m_index}", 20.0 + p_index * 3 + m_index, 4 + (p_index * m_index) % 9))
        pharmacies.append(
            ph(f"PH-{p_index}", lat=CAIRO["lat"] + p_index * 0.01, lon=CAIRO["lon"] + p_index * 0.01,
               delivery_fee=10 + p_index, minutes=20 + p_index * 5, inventory=stock)
        )
    items = [item(f"med-{m}", 1 + m % 3, f"Med {m}") for m in range(12)]

    started = time.perf_counter()
    resp = run(payload(items=items, pharmacies=pharmacies, max_minutes=300))
    elapsed = time.perf_counter() - started

    assert resp.status == "optimal"
    assert len(resp.plans) == 3
    assert elapsed < 20.0
    for plan in resp.plans:
        assert delivered_units(plan) == {f"med-{m}": 1 + m % 3 for m in range(12)}
