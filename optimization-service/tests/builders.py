"""Small payload builders so each test reads as a scenario, not as JSON."""

from __future__ import annotations

from app.engine import solve
from app.schemas import SolveRequest, SolveResponse

#: A delivery address in central Cairo (Tahrir Square).
CAIRO = {"lat": 30.0444, "lon": 31.2357}

#: Weights that switch off every soft term, so a test can assert raw arithmetic.
NO_SOFT_COSTS = {
    "splitPenalty": 0.0,
    "timePenaltyPerMinute": 0.0,
    "transportPerKm": 0.0,
    "uncertaintyPerUnit": 0.0,
}


def inv(medicine_id: str, unit_price: float, available_quantity: int) -> dict:
    return {
        "medicineId": medicine_id,
        "unitPrice": unit_price,
        "availableQuantity": available_quantity,
    }


def ph(
    pharmacy_id: str,
    *,
    lat: float = CAIRO["lat"],
    lon: float = CAIRO["lon"],
    delivery_fee: float = 0.0,
    minutes: int = 30,
    confirmed: bool = True,
    open_now: bool = True,
    inventory: list | tuple = (),
    name: str | None = None,
) -> dict:
    return {
        "pharmacyId": pharmacy_id,
        "name": name or pharmacy_id,
        "lat": lat,
        "lon": lon,
        "deliveryFee": delivery_fee,
        "estimatedDeliveryMinutes": minutes,
        "confirmed": confirmed,
        "openNow": open_now,
        "inventory": list(inventory),
    }


def item(medicine_id: str, quantity: int, name: str | None = None, line: str | None = None) -> dict:
    return {
        "prescriptionItemId": line or f"line-{medicine_id}",
        "medicineId": medicine_id,
        "medicineName": name or medicine_id,
        "quantity": quantity,
    }


def payload(
    items: list,
    pharmacies: list,
    *,
    max_minutes: int = 240,
    priority: str = "cost",
    weights: dict | None = None,
    address: dict | None = None,
) -> dict:
    return {
        "priority": priority,
        "maxDeliveryMinutes": max_minutes,
        "deliveryAddress": address or dict(CAIRO),
        "items": items,
        "pharmacies": pharmacies,
        "weights": weights if weights is not None else dict(NO_SOFT_COSTS),
    }


def run(p: dict) -> SolveResponse:
    return solve(SolveRequest.model_validate(p))


def by_strategy(response: SolveResponse) -> dict:
    return {plan.strategy: plan for plan in response.plans}


def allocated(plan_or_allocations) -> dict[str, dict[str, int]]:
    """{pharmacyId: {medicineId: quantity}} for a plan or a list of allocations."""
    allocations = getattr(plan_or_allocations, "allocations", plan_or_allocations)
    return {a.pharmacy_id: {i.medicine_id: i.quantity for i in a.items} for a in allocations}


def delivered_units(plan) -> dict[str, int]:
    out: dict[str, int] = {}
    for a in plan.allocations:
        for i in a.items:
            out[i.medicine_id] = out.get(i.medicine_id, 0) + i.quantity
    return out


def resolved_weights(p: dict):
    from app.costing import resolve_weights

    request = SolveRequest.model_validate(p)
    return resolve_weights(request.priority, request.weights)
