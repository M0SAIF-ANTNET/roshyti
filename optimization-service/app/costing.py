"""Distance and cost arithmetic shared by the optimizer, the baselines and tests.

Every cost component is defined exactly once here so that a plan produced by the
CP-SAT model and a plan produced by a naive baseline are compared on identical
arithmetic.
"""

from __future__ import annotations

from dataclasses import dataclass
from math import asin, cos, radians, sin, sqrt

from .schemas import Allocation, WeightsIn

#: Money is scaled to integer piastres for CP-SAT, which only accepts integers.
SCALE = 100

#: Mean Earth radius in kilometres.
EARTH_RADIUS_KM = 6371.0088


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in kilometres."""
    p1, p2 = radians(lat1), radians(lat2)
    dphi = p2 - p1
    dlambda = radians(lon2 - lon1)
    a = sin(dphi / 2) ** 2 + cos(p1) * cos(p2) * sin(dlambda / 2) ** 2
    return 2 * EARTH_RADIUS_KM * asin(sqrt(min(1.0, a)))


@dataclass(frozen=True)
class Weights:
    """Resolved objective weights, in EGP."""

    split_penalty: float
    time_penalty_per_minute: float
    transport_per_km: float
    uncertainty_per_unit: float

    def as_dict(self) -> dict[str, float]:
        return {
            "splitPenalty": self.split_penalty,
            "timePenaltyPerMinute": self.time_penalty_per_minute,
            "transportPerKm": self.transport_per_km,
            "uncertaintyPerUnit": self.uncertainty_per_unit,
        }


#: Defaults per priority. An explicit ``weights`` block overrides field by field.
PRIORITY_PRESETS: dict[str, Weights] = {
    # Cost first: extra pharmacies are penalised, minutes are not priced.
    "cost": Weights(split_penalty=10.0, time_penalty_per_minute=0.0, transport_per_km=2.0, uncertainty_per_unit=5.0),
    # Speed first: a minute of delivery is worth real money, splitting is cheap.
    "speed": Weights(split_penalty=2.0, time_penalty_per_minute=1.0, transport_per_km=0.5, uncertainty_per_unit=5.0),
    # Balanced: a mild time price and a mild split price.
    "balanced": Weights(split_penalty=10.0, time_penalty_per_minute=0.25, transport_per_km=1.5, uncertainty_per_unit=5.0),
}


def resolve_weights(priority: str, given: WeightsIn | None) -> Weights:
    base = PRIORITY_PRESETS.get(priority, PRIORITY_PRESETS["balanced"])
    if given is None:
        return base

    def pick(value: float | None, fallback: float) -> float:
        return fallback if value is None else float(value)

    return Weights(
        split_penalty=pick(given.split_penalty, base.split_penalty),
        time_penalty_per_minute=pick(given.time_penalty_per_minute, base.time_penalty_per_minute),
        transport_per_km=pick(given.transport_per_km, base.transport_per_km),
        uncertainty_per_unit=pick(given.uncertainty_per_unit, base.uncertainty_per_unit),
    )


def money(value: float) -> float:
    """Round to piastres, the smallest unit in circulation."""
    return round(float(value) + 0.0, 2)


@dataclass(frozen=True)
class CostBreakdown:
    medicine_cost: float
    delivery_cost: float
    transportation_cost: float
    split_penalty: float
    time_penalty: float
    uncertainty_penalty: float
    total_cost: float
    pharmacies_used: int
    estimated_delivery_minutes: int
    uncertain_units: int


def costs_from_allocations(allocations: list[Allocation], weights: Weights) -> CostBreakdown:
    """Apply the objective function of Part 7 to a concrete set of allocations.

    Total = medicine + delivery + transport + split penalty + time penalty
            + uncertainty penalty.
    """
    if not allocations:
        return CostBreakdown(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0, 0, 0)

    medicine = sum(a.medicine_subtotal for a in allocations)
    delivery = sum(a.delivery_fee for a in allocations)
    transport = sum(a.distance_km * weights.transport_per_km for a in allocations)
    pharmacies_used = len(allocations)
    split = weights.split_penalty * max(0, pharmacies_used - 1)
    minutes = max(a.estimated_delivery_minutes for a in allocations)
    time_penalty = weights.time_penalty_per_minute * minutes
    uncertain_units = sum(
        sum(item.quantity for item in a.items) for a in allocations if not a.confirmed
    )
    uncertainty = weights.uncertainty_per_unit * uncertain_units

    medicine = money(medicine)
    delivery = money(delivery)
    transport = money(transport)
    split = money(split)
    time_penalty = money(time_penalty)
    uncertainty = money(uncertainty)
    total = money(medicine + delivery + transport + split + time_penalty + uncertainty)

    return CostBreakdown(
        medicine_cost=medicine,
        delivery_cost=delivery,
        transportation_cost=transport,
        split_penalty=split,
        time_penalty=time_penalty,
        uncertainty_penalty=uncertainty,
        total_cost=total,
        pharmacies_used=pharmacies_used,
        estimated_delivery_minutes=minutes,
        uncertain_units=uncertain_units,
    )
