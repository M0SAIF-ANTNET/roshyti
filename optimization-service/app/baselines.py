"""Naive allocation baselines, kept as a yardstick rather than as a product path.

The specification (Part 7) asks for proof that the optimizer beats two obvious
human strategies. Both are implemented here with exactly the same cost
arithmetic, the same eligibility filter and the same input as the optimizer, so
a comparison isolates the allocation decision and nothing else.

    nearest_pharmacy      buy the whole prescription at the closest pharmacy
    cheapest_per_item     buy every item wherever its unit price is lowest,
                          then pay one delivery fee per pharmacy touched
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .costing import Weights, costs_from_allocations, money
from .engine import eligible_pharmacies
from .schemas import Allocation, AllocationItem, SolveRequest, Unfulfilled


@dataclass
class BaselineResult:
    label: str
    feasible: bool
    allocations: list[Allocation] = field(default_factory=list)
    unfulfilled: list[Unfulfilled] = field(default_factory=list)
    total_cost: float = 0.0
    medicine_cost: float = 0.0
    delivery_cost: float = 0.0
    transportation_cost: float = 0.0
    split_penalty: float = 0.0
    time_penalty: float = 0.0
    uncertainty_penalty: float = 0.0
    pharmacies_used: int = 0
    estimated_delivery_minutes: int = 0

    @property
    def delivered_units(self) -> int:
        return sum(item.quantity for a in self.allocations for item in a.items)


def _required(req: SolveRequest) -> dict[str, int]:
    required: dict[str, int] = {}
    for item in req.items:
        required[item.medicine_id] = required.get(item.medicine_id, 0) + item.quantity
    return required


def _names(req: SolveRequest) -> dict[str, str]:
    names: dict[str, str] = {}
    for item in req.items:
        if item.medicine_name:
            names.setdefault(item.medicine_id, item.medicine_name)
    return names


def _build(
    label: str,
    picks: dict[str, tuple[object, int]],
    required: dict[str, int],
    names: dict[str, str],
    weights: Weights,
) -> BaselineResult:
    """Turn {medicine: (candidate, quantity)} into a scored result."""
    grouped: dict[str, list[AllocationItem]] = {}
    for medicine_id, (candidate, quantity) in picks.items():
        if quantity <= 0:
            continue
        grouped.setdefault(candidate.pharmacy.pharmacy_id, []).append(  # type: ignore[attr-defined]
            AllocationItem(
                medicine_id=medicine_id,
                medicine_name=names.get(medicine_id, medicine_id),
                quantity=quantity,
                unit_price=money(candidate.stock[medicine_id].unit_price),  # type: ignore[attr-defined]
            )
        )

    allocations: list[Allocation] = []
    for candidate in {c.pharmacy.pharmacy_id: c for c in [v[0] for v in picks.values()]}.values():
        items = grouped.get(candidate.pharmacy.pharmacy_id)  # type: ignore[attr-defined]
        if not items:
            continue
        items.sort(key=lambda i: i.medicine_id)
        allocations.append(
            Allocation(
                pharmacy_id=candidate.pharmacy.pharmacy_id,  # type: ignore[attr-defined]
                pharmacy_name=candidate.pharmacy.name or candidate.pharmacy.pharmacy_id,  # type: ignore[attr-defined]
                lat=candidate.pharmacy.lat,  # type: ignore[attr-defined]
                lon=candidate.pharmacy.lon,  # type: ignore[attr-defined]
                distance_km=round(candidate.distance_km, 2),  # type: ignore[attr-defined]
                medicine_subtotal=money(sum(i.quantity * i.unit_price for i in items)),
                delivery_fee=money(candidate.pharmacy.delivery_fee),  # type: ignore[attr-defined]
                estimated_delivery_minutes=candidate.minutes,  # type: ignore[attr-defined]
                confirmed=candidate.pharmacy.confirmed,  # type: ignore[attr-defined]
                items=items,
            )
        )

    allocations.sort(key=lambda a: (a.pharmacy_name, a.pharmacy_id))
    costs = costs_from_allocations(allocations, weights)

    delivered = {item.medicine_id: item.quantity for a in allocations for item in a.items}
    unfulfilled = [
        Unfulfilled(
            medicine_id=medicine_id,
            medicine_name=names.get(medicine_id, medicine_id),
            missing_quantity=quantity - delivered.get(medicine_id, 0),
        )
        for medicine_id, quantity in required.items()
        if delivered.get(medicine_id, 0) < quantity
    ]

    return BaselineResult(
        label=label,
        feasible=not unfulfilled,
        allocations=allocations,
        unfulfilled=unfulfilled,
        total_cost=costs.total_cost,
        medicine_cost=costs.medicine_cost,
        delivery_cost=costs.delivery_cost,
        transportation_cost=costs.transportation_cost,
        split_penalty=costs.split_penalty,
        time_penalty=costs.time_penalty,
        uncertainty_penalty=costs.uncertainty_penalty,
        pharmacies_used=costs.pharmacies_used,
        estimated_delivery_minutes=costs.estimated_delivery_minutes,
    )


def nearest_pharmacy_baseline(req: SolveRequest, weights: Weights) -> BaselineResult:
    """Everything from the closest eligible pharmacy, however much of it it has."""
    required = _required(req)
    names = _names(req)
    eligible, _ = eligible_pharmacies(req, required, weights)
    if not eligible:
        return BaselineResult(label="nearest_pharmacy", feasible=False)

    nearest = min(eligible, key=lambda c: (c.distance_km, c.pharmacy.pharmacy_id))
    picks: dict[str, tuple[object, int]] = {}
    for medicine_id, quantity in required.items():
        line = nearest.stock.get(medicine_id)
        picks[medicine_id] = (nearest, min(quantity, line.available_quantity) if line else 0)
    return _build("nearest_pharmacy", picks, required, names, weights)


def cheapest_per_item_baseline(req: SolveRequest, weights: Weights) -> BaselineResult:
    """Each item wherever its unit price is lowest, delivery fees ignored."""
    required = _required(req)
    names = _names(req)
    eligible, _ = eligible_pharmacies(req, required, weights)
    if not eligible:
        return BaselineResult(label="cheapest_per_item", feasible=False)

    picks: dict[str, tuple[object, int]] = {}
    for medicine_id, quantity in required.items():
        options = [
            (c.stock[medicine_id].unit_price, -c.stock[medicine_id].available_quantity, c.pharmacy.pharmacy_id, c)
            for c in eligible
            if medicine_id in c.stock
        ]
        if not options:
            continue
        options.sort()
        _, _, _, best = options[0]
        line = best.stock[medicine_id]
        picks[medicine_id] = (best, min(quantity, line.available_quantity))
    return _build("cheapest_per_item", picks, required, names, weights)


def evaluate_baselines(req: SolveRequest, weights: Weights) -> list[BaselineResult]:
    return [nearest_pharmacy_baseline(req, weights), cheapest_per_item_baseline(req, weights)]
