"""CP-SAT fulfilment optimizer (Part 7 of the روشيتي (Roshyti) specification).

Model
-----
    x[p,m]  integer >= 0   units of medicine m bought from pharmacy p
    y[p]    binary         pharmacy p is part of the plan
    T       integer >= 0   minutes until the last pharmacy delivers

    minimise   medicine + delivery + transport + split penalty + time penalty
               + uncertainty penalty

    subject to sum_p x[p,m] == required[m]              full fulfilment, no gaps
               x[p,m] <= min(stock[p,m], required[m]) * y[p]
               sum_m x[p,m] >= y[p]                     y=1 means really used
               T >= estimatedMinutes[p] * y[p]           delivery = slowest leg
               T <= maxDeliveryMinutes

Eligible pharmacies are filtered before the model is built: a pharmacy that is
closed now, or whose estimated delivery time exceeds the customer's limit, is
excluded with a recorded reason. Reserved stock is excluded upstream: the
backend sends ``availableQuantity`` already net of active reservations, so the
solver never has to reason about reservations.

Three strategies are solved on the same model, each with a lexicographic
objective:

    min_cost         minimise the weighted total
    min_time         minimise T, then the weighted total
    min_pharmacies   minimise the pharmacy count, then the weighted total

Lexicographic ordering is encoded as ``BIG * primary + total`` where BIG is one
more than an upper bound on the weighted total, so the primary term always wins
and the secondary term only breaks ties. That is one solve per strategy instead
of two, and it stays exact rather than approximate.
"""

from __future__ import annotations

import os
import time
from dataclasses import dataclass, field

from ortools.sat.python import cp_model

from .costing import (
    SCALE,
    Weights,
    costs_from_allocations,
    haversine_km,
    money,
    resolve_weights,
)
from .schemas import (
    Allocation,
    AllocationItem,
    Diagnostics,
    ExcludedPharmacy,
    InventoryLineIn,
    Missing,
    PharmacyIn,
    Plan,
    SolveRequest,
    SolveResponse,
)

STRATEGIES = ("min_cost", "min_time", "min_pharmacies")

#: Per-solve wall clock budget. Small models finish in milliseconds; this only
#: bounds pathological ones.
DEFAULT_TIME_LIMIT_SECONDS = float(os.environ.get("SOLVER_TIME_LIMIT_SECONDS", "5"))


@dataclass
class Eligible:
    """A pharmacy that passed the eligibility filter."""

    pharmacy: PharmacyIn
    distance_km: float
    transport_cost: float
    stock: dict[str, InventoryLineIn] = field(default_factory=dict)

    @property
    def minutes(self) -> int:
        return self.pharmacy.estimated_delivery_minutes


def _label(pharmacy: PharmacyIn) -> str:
    return pharmacy.name or pharmacy.pharmacy_id


def _requirements(req: SolveRequest) -> tuple[dict[str, int], dict[str, str]]:
    """Aggregate the prescription per medicine.

    Two prescription lines can name the same medicine (for example two strengths
    of the same pack split across lines); the model needs the total quantity of
    each medicine, not the per-line quantity.
    """
    required: dict[str, int] = {}
    names: dict[str, str] = {}
    for item in req.items:
        required[item.medicine_id] = required.get(item.medicine_id, 0) + item.quantity
        if item.medicine_name and not names.get(item.medicine_id):
            names[item.medicine_id] = item.medicine_name
    for mid in required:
        names.setdefault(mid, mid)
    return required, names


def eligible_pharmacies(
    req: SolveRequest, required: dict[str, int], weights: Weights
) -> tuple[list[Eligible], list[ExcludedPharmacy]]:
    """Apply the hard business filters and keep only usable stock lines."""
    eligible: list[Eligible] = []
    excluded: list[ExcludedPharmacy] = []
    seen: set[str] = set()

    for pharmacy in req.pharmacies:
        if pharmacy.pharmacy_id in seen:
            excluded.append(
                ExcludedPharmacy(
                    pharmacy_id=pharmacy.pharmacy_id,
                    name=_label(pharmacy),
                    reason="duplicate pharmacyId in request; first record kept",
                )
            )
            continue
        seen.add(pharmacy.pharmacy_id)

        if not pharmacy.open_now:
            excluded.append(
                ExcludedPharmacy(
                    pharmacy_id=pharmacy.pharmacy_id,
                    name=_label(pharmacy),
                    reason="closed now",
                )
            )
            continue

        if pharmacy.estimated_delivery_minutes > req.max_delivery_minutes:
            excluded.append(
                ExcludedPharmacy(
                    pharmacy_id=pharmacy.pharmacy_id,
                    name=_label(pharmacy),
                    reason=(
                        f"estimated delivery {pharmacy.estimated_delivery_minutes} min "
                        f"exceeds the {req.max_delivery_minutes} min limit"
                    ),
                )
            )
            continue

        stock: dict[str, InventoryLineIn] = {}
        for line in pharmacy.inventory:
            if line.medicine_id not in required or line.available_quantity <= 0:
                continue
            previous = stock.get(line.medicine_id)
            # Defensive: a duplicated line for the same medicine keeps the
            # larger availability and the lower price rather than summing, so a
            # malformed payload cannot invent stock.
            if previous is None:
                stock[line.medicine_id] = line
            else:
                stock[line.medicine_id] = InventoryLineIn(
                    medicineId=line.medicine_id,
                    unitPrice=min(previous.unit_price, line.unit_price),
                    availableQuantity=max(previous.available_quantity, line.available_quantity),
                )

        if not stock:
            excluded.append(
                ExcludedPharmacy(
                    pharmacy_id=pharmacy.pharmacy_id,
                    name=_label(pharmacy),
                    reason="no stock for any requested medicine",
                )
            )
            continue

        distance = haversine_km(
            pharmacy.lat, pharmacy.lon, req.delivery_address.lat, req.delivery_address.lon
        )
        eligible.append(
            Eligible(
                pharmacy=pharmacy,
                distance_km=round(distance, 3),
                transport_cost=distance * weights.transport_per_km,
                stock=stock,
            )
        )

    return eligible, excluded


def _missing(required: dict[str, int], names: dict[str, str], eligible: list[Eligible]) -> list[Missing]:
    """Medicines the eligible pharmacies cannot cover in full."""
    missing: list[Missing] = []
    for medicine_id, quantity in required.items():
        available = 0
        for candidate in eligible:
            line = candidate.stock.get(medicine_id)
            if line is not None:
                available += min(line.available_quantity, quantity)
        if available < quantity:
            missing.append(
                Missing(
                    medicine_id=medicine_id,
                    medicine_name=names.get(medicine_id, medicine_id),
                    required=quantity,
                    available=min(available, quantity),
                )
            )
    return missing


def _scaled(value: float) -> int:
    return int(round(float(value) * SCALE))


def _solve_strategy(
    req: SolveRequest,
    eligible: list[Eligible],
    required: dict[str, int],
    names: dict[str, str],
    weights: Weights,
    strategy: str,
    time_limit_seconds: float,
) -> tuple[Plan | None, str]:
    """Solve one strategy. Returns (plan, solver status string)."""
    model = cp_model.CpModel()
    n = len(eligible)

    variables: dict[tuple[int, str], cp_model.IntVar] = {}
    caps: dict[tuple[int, str], int] = {}
    counter = 0
    for index, candidate in enumerate(eligible):
        for medicine_id, quantity in required.items():
            line = candidate.stock.get(medicine_id)
            if line is None:
                continue
            cap = min(quantity, line.available_quantity)
            if cap <= 0:
                continue
            # Names come from a counter, never from hash(): string hashing is
            # salted per process and the model must be byte-identical across runs.
            variables[(index, medicine_id)] = model.NewIntVar(0, cap, f"x{counter}")
            counter += 1
            caps[(index, medicine_id)] = cap

    # Every medicine must be covered in full.
    for medicine_id, quantity in required.items():
        terms = [variables[(i, medicine_id)] for i in range(n) if (i, medicine_id) in variables]
        if not terms:
            return None, "INFEASIBLE"
        model.Add(sum(terms) == quantity)

    used = [model.NewBoolVar(f"y_{i}") for i in range(n)]

    # Stock cap and the link between an allocation and "this pharmacy is used".
    for (index, medicine_id), var in variables.items():
        model.Add(var <= caps[(index, medicine_id)] * used[index])
    for index in range(n):
        own = [variables[(index, medicine_id)] for medicine_id in required if (index, medicine_id) in variables]
        if own:
            model.Add(sum(own) >= used[index])
        else:
            model.Add(used[index] == 0)

    # Delivery time of the plan is its slowest leg; all legs run in parallel.
    upper_minutes = max([candidate.minutes for candidate in eligible] + [1])
    slowest = model.NewIntVar(0, max(upper_minutes, 1), "T")
    for index, candidate in enumerate(eligible):
        model.Add(slowest >= candidate.minutes * used[index])
    model.Add(slowest <= req.max_delivery_minutes)

    # Objective terms, in piastres.
    medicine_cost = sum(
        _scaled(eligible[index].stock[medicine_id].unit_price) * var
        for (index, medicine_id), var in variables.items()
    )
    delivery_cost = sum(_scaled(candidate.pharmacy.delivery_fee) * used[index] for index, candidate in enumerate(eligible))
    transport_cost = sum(_scaled(candidate.transport_cost) * used[index] for index, candidate in enumerate(eligible))
    pharmacy_count = sum(used)
    time_cost = _scaled(weights.time_penalty_per_minute) * slowest
    uncertainty_cost = sum(
        _scaled(weights.uncertainty_per_unit) * var
        for (index, medicine_id), var in variables.items()
        if not eligible[index].pharmacy.confirmed
    )

    objective = medicine_cost + delivery_cost + transport_cost + time_cost + uncertainty_cost
    if weights.split_penalty > 0:
        objective = objective + _scaled(weights.split_penalty) * (pharmacy_count - 1)

    # An upper bound on the weighted total, used as the lexicographic weight so
    # the primary term can never be traded away for the secondary one.
    max_price = max(
        [line.unit_price for candidate in eligible for line in candidate.stock.values()] + [0.0]
    )
    bound = (
        _scaled(max_price) * sum(required.values())
        + sum(_scaled(c.pharmacy.delivery_fee) + _scaled(c.transport_cost) for c in eligible)
        + _scaled(weights.split_penalty) * n
        + _scaled(weights.time_penalty_per_minute) * upper_minutes
        + _scaled(weights.uncertainty_per_unit) * sum(required.values())
    )
    big = int(bound) + 1

    if strategy == "min_time":
        objective = objective + big * slowest
    elif strategy == "min_pharmacies":
        objective = objective + big * pharmacy_count

    model.Minimize(objective)

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = max(0.1, float(time_limit_seconds))
    solver.parameters.num_search_workers = 1
    solver.parameters.random_seed = 0
    status = solver.Solve(model)

    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return None, solver.StatusName(status)

    allocations: list[Allocation] = []
    for index, candidate in enumerate(eligible):
        if solver.Value(used[index]) == 0:
            continue
        items: list[AllocationItem] = []
        for medicine_id in required:
            var = variables.get((index, medicine_id))
            if var is None:
                continue
            quantity = solver.Value(var)
            if quantity <= 0:
                continue
            items.append(
                AllocationItem(
                    medicine_id=medicine_id,
                    medicine_name=names.get(medicine_id, medicine_id),
                    quantity=quantity,
                    unit_price=money(candidate.stock[medicine_id].unit_price),
                )
            )
        if not items:
            continue
        allocations.append(
            Allocation(
                pharmacy_id=candidate.pharmacy.pharmacy_id,
                pharmacy_name=_label(candidate.pharmacy),
                lat=candidate.pharmacy.lat,
                lon=candidate.pharmacy.lon,
                distance_km=round(candidate.distance_km, 2),
                medicine_subtotal=money(sum(i.quantity * i.unit_price for i in items)),
                delivery_fee=money(candidate.pharmacy.delivery_fee),
                estimated_delivery_minutes=candidate.minutes,
                confirmed=candidate.pharmacy.confirmed,
                items=items,
            )
        )

    allocations.sort(key=lambda a: (a.pharmacy_name, a.pharmacy_id))
    costs = costs_from_allocations(allocations, weights)

    plan = Plan(
        strategy=strategy,  # type: ignore[arg-type]
        medicine_cost=costs.medicine_cost,
        delivery_cost=costs.delivery_cost,
        transportation_cost=costs.transportation_cost,
        split_penalty=costs.split_penalty,
        time_penalty=costs.time_penalty,
        uncertainty_penalty=costs.uncertainty_penalty,
        total_cost=costs.total_cost,
        pharmacies_used=costs.pharmacies_used,
        estimated_delivery_minutes=costs.estimated_delivery_minutes,
        uncertain_units=costs.uncertain_units,
        allocations=allocations,
        unfulfilled=[],
        explanation="",
    )
    return plan, solver.StatusName(status)


def _fmt(value: float) -> str:
    return f"{value:.2f}"


def _explain(plan: Plan, weights: Weights, cheapest_total: float, proven: bool) -> str:
    n = plan.pharmacies_used
    plural = "pharmacy" if n == 1 else "pharmacies"
    breakdown = (
        f"medicines {_fmt(plan.medicine_cost)}, delivery {_fmt(plan.delivery_cost)}, "
        f"transport {_fmt(plan.transportation_cost)}, split penalty {_fmt(plan.split_penalty)}, "
        f"time penalty {_fmt(plan.time_penalty)}, uncertainty {_fmt(plan.uncertainty_penalty)}"
    )

    if plan.strategy == "min_cost":
        text = (
            f"Lowest total cost: {_fmt(plan.total_cost)} EGP from {n} {plural} in about "
            f"{plan.estimated_delivery_minutes} min ({breakdown}). No other valid combination "
            f"of the eligible pharmacies is cheaper once delivery fees, distance and the "
            f"extra-pharmacy penalty are counted."
        )
    elif plan.strategy == "min_time":
        text = (
            f"Fastest feasible fulfilment: about {plan.estimated_delivery_minutes} min from "
            f"{n} {plural}, total {_fmt(plan.total_cost)} EGP ({breakdown})."
        )
        if plan.total_cost > cheapest_total:
            text += (
                f" That is {_fmt(plan.total_cost - cheapest_total)} EGP more than the cheapest "
                f"plan, which is what speed costs here."
            )
        else:
            text += " It is also the cheapest plan, so nothing is being traded away for speed."
    else:
        text = (
            f"Fewest pharmacies: {n} {plural}, total {_fmt(plan.total_cost)} EGP in about "
            f"{plan.estimated_delivery_minutes} min ({breakdown})."
        )
        if plan.total_cost > cheapest_total:
            text += (
                f" It costs {_fmt(plan.total_cost - cheapest_total)} EGP more than the cheapest "
                f"plan in exchange for fewer stops and fewer handovers."
            )
        else:
            text += " It is also the cheapest plan."

    if plan.uncertain_units:
        text += (
            f" {plan.uncertain_units} unit(s) come from stock the pharmacy has not confirmed; "
            f"they carry an uncertainty penalty of {_fmt(weights.uncertainty_per_unit)} EGP per "
            f"unit and should be treated as tentative until the pharmacy confirms."
        )
    if not proven:
        text += " The solver hit its time limit, so this plan is valid but not proven optimal."
    return text


def _plural(count: int, singular: str, plural: str | None = None) -> str:
    return f"{count} {singular if count == 1 else (plural or singular + 's')}"


def _infeasible_reason(
    req: SolveRequest,
    eligible: list[Eligible],
    excluded: list[ExcludedPharmacy],
    missing: list[Missing],
    names: dict[str, str],
) -> str:
    if not req.pharmacies:
        return "No pharmacies were supplied, so there is nothing to fulfil the prescription from."
    if not eligible:
        if len(req.pharmacies) == 1:
            return (
                "The only supplied pharmacy cannot serve this order right now: it is closed or "
                f"cannot deliver within {req.max_delivery_minutes} min."
            )
        return (
            f"None of the {_plural(len(req.pharmacies), 'supplied pharmacy', 'supplied pharmacies')} "
            f"can serve this order right now: each is closed or cannot deliver within "
            f"{req.max_delivery_minutes} min."
        )
    if missing:
        short = "; ".join(
            f"{m.medicine_name} needs {m.required}, only {m.available} available" for m in missing
        )
        reason = (
            f"No complete plan exists: {_plural(len(missing), 'medicine')} cannot be covered in "
            f"full across {_plural(len(eligible), 'eligible pharmacy', 'eligible pharmacies')} "
            f"({short})."
        )
        if excluded:
            verb = "was" if len(excluded) == 1 else "were"
            reason += (
                f" {_plural(len(excluded), 'pharmacy', 'pharmacies')} {verb} excluded before solving."
            )
        return reason
    return (
        "No complete plan exists for these pharmacies and constraints. "
        "Every medicine is individually available but no combination can be assembled "
        "within the delivery limit."
    )


NEXT_STEPS = [
    "Add or refresh pharmacy inventory so the missing quantities are available.",
    "Raise the maximum delivery time to allow pharmacies further away.",
    "Confirm stock with a pharmacy whose inventory is unconfirmed.",
]


def solve(req: SolveRequest) -> SolveResponse:
    """Solve a fulfilment request and return up to three plans."""
    started = time.perf_counter()
    weights = resolve_weights(req.priority, req.weights)
    required, names = _requirements(req)
    eligible, excluded = eligible_pharmacies(req, required, weights)
    missing = _missing(required, names, eligible)

    diagnostics = Diagnostics(
        eligible_pharmacies=len(eligible),
        excluded=excluded,
        weights=weights.as_dict(),
    )

    if missing:
        diagnostics.solve_time_ms = int((time.perf_counter() - started) * 1000)
        return SolveResponse(
            status="infeasible",
            plans=[],
            missing=missing,
            reason=_infeasible_reason(req, eligible, excluded, missing, names),
            next_steps=list(NEXT_STEPS),
            diagnostics=diagnostics,
        )

    budget = req.time_limit_seconds or DEFAULT_TIME_LIMIT_SECONDS
    # Split the budget across the three solves so the total stays bounded.
    per_solve = max(0.1, float(budget) / len(STRATEGIES))

    plans: list[Plan] = []
    statuses: dict[str, str] = {}
    proven = True
    for strategy in STRATEGIES:
        plan, status = _solve_strategy(req, eligible, required, names, weights, strategy, per_solve)
        statuses[strategy] = status
        if plan is None:
            continue
        if status != "OPTIMAL":
            proven = False
        plans.append(plan)

    diagnostics.solver_status = statuses
    diagnostics.proven_optimal = proven
    diagnostics.solve_time_ms = int((time.perf_counter() - started) * 1000)

    if not plans:
        diagnostics.solve_time_ms = int((time.perf_counter() - started) * 1000)
        return SolveResponse(
            status="infeasible",
            plans=[],
            missing=missing,
            reason=_infeasible_reason(req, eligible, excluded, missing, names),
            next_steps=list(NEXT_STEPS),
            diagnostics=diagnostics,
        )

    cheapest = min(plan.total_cost for plan in plans)
    for plan in plans:
        plan.explanation = _explain(plan, weights, cheapest, statuses.get(plan.strategy) == "OPTIMAL")

    return SolveResponse(
        status="optimal",
        plans=plans,
        missing=[],
        reason=(
            f"{_plural(len(plans), 'plan')} found for {_plural(len(required), 'medicine')} across "
            f"{_plural(len(eligible), 'eligible pharmacy', 'eligible pharmacies')}."
        ),
        next_steps=[],
        diagnostics=diagnostics,
    )
