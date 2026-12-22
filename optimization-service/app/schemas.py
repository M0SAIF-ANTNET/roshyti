"""Request and response models for the روشيتي (Roshyti) optimization service.

The wire format is camelCase because the NestJS backend owns it. Python
attributes stay snake_case; FastAPI serialises responses by alias, so the JSON
the backend receives always matches the documented contract.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Priority = Literal["cost", "speed", "balanced"]
Strategy = Literal["min_cost", "min_time", "min_pharmacies"]


class CamelModel(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")


# --------------------------------------------------------------------------
# Request
# --------------------------------------------------------------------------


class DeliveryAddress(CamelModel):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


class ItemIn(CamelModel):
    # Optional: a direct over-the-counter basket has no prescription item.
    prescription_item_id: str = Field(default="", alias="prescriptionItemId")
    medicine_id: str = Field(alias="medicineId")
    medicine_name: str = Field(default="", alias="medicineName")
    quantity: int = Field(gt=0, alias="quantity")


class InventoryLineIn(CamelModel):
    medicine_id: str = Field(alias="medicineId")
    unit_price: float = Field(ge=0, alias="unitPrice")
    available_quantity: int = Field(ge=0, alias="availableQuantity")


class PharmacyIn(CamelModel):
    pharmacy_id: str = Field(alias="pharmacyId")
    name: str = Field(default="", alias="name")
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    delivery_fee: float = Field(default=0.0, ge=0, alias="deliveryFee")
    estimated_delivery_minutes: int = Field(default=0, ge=0, alias="estimatedDeliveryMinutes")
    confirmed: bool = Field(default=False, alias="confirmed")
    open_now: bool = Field(default=True, alias="openNow")
    inventory: list[InventoryLineIn] = Field(default_factory=list, alias="inventory")


class WeightsIn(CamelModel):
    """Optional overrides. Omitted fields fall back to the priority preset."""

    split_penalty: float | None = Field(default=None, ge=0, alias="splitPenalty")
    time_penalty_per_minute: float | None = Field(default=None, ge=0, alias="timePenaltyPerMinute")
    transport_per_km: float | None = Field(default=None, ge=0, alias="transportPerKm")
    uncertainty_per_unit: float | None = Field(default=None, ge=0, alias="uncertaintyPerUnit")


class SolveRequest(CamelModel):
    priority: Priority = Field(default="balanced", alias="priority")
    max_delivery_minutes: int = Field(default=1440, gt=0, alias="maxDeliveryMinutes")
    delivery_address: DeliveryAddress = Field(alias="deliveryAddress")
    items: list[ItemIn] = Field(min_length=1, alias="items")
    pharmacies: list[PharmacyIn] = Field(default_factory=list, alias="pharmacies")
    weights: WeightsIn | None = Field(default=None, alias="weights")
    time_limit_seconds: float | None = Field(default=None, gt=0, le=120, alias="timeLimitSeconds")


# --------------------------------------------------------------------------
# Response
# --------------------------------------------------------------------------


class AllocationItem(CamelModel):
    medicine_id: str = Field(alias="medicineId")
    medicine_name: str = Field(default="", alias="medicineName")
    quantity: int = Field(alias="quantity")
    unit_price: float = Field(alias="unitPrice")


class Allocation(CamelModel):
    pharmacy_id: str = Field(alias="pharmacyId")
    pharmacy_name: str = Field(default="", alias="pharmacyName")
    lat: float = Field(alias="lat")
    lon: float = Field(alias="lon")
    distance_km: float = Field(default=0.0, alias="distanceKm")
    medicine_subtotal: float = Field(alias="medicineSubtotal")
    delivery_fee: float = Field(alias="deliveryFee")
    estimated_delivery_minutes: int = Field(alias="estimatedDeliveryMinutes")
    confirmed: bool = Field(default=True, alias="confirmed")
    items: list[AllocationItem] = Field(default_factory=list, alias="items")


class Unfulfilled(CamelModel):
    medicine_id: str = Field(alias="medicineId")
    medicine_name: str = Field(default="", alias="medicineName")
    missing_quantity: int = Field(alias="missingQuantity")


class Plan(CamelModel):
    strategy: Strategy = Field(alias="strategy")
    medicine_cost: float = Field(alias="medicineCost")
    delivery_cost: float = Field(alias="deliveryCost")
    transportation_cost: float = Field(alias="transportationCost")
    split_penalty: float = Field(alias="splitPenalty")
    time_penalty: float = Field(alias="timePenalty")
    uncertainty_penalty: float = Field(default=0.0, alias="uncertaintyPenalty")
    total_cost: float = Field(alias="totalCost")
    pharmacies_used: int = Field(alias="pharmaciesUsed")
    estimated_delivery_minutes: int = Field(alias="estimatedDeliveryMinutes")
    uncertain_units: int = Field(default=0, alias="uncertainUnits")
    allocations: list[Allocation] = Field(default_factory=list, alias="allocations")
    unfulfilled: list[Unfulfilled] = Field(default_factory=list, alias="unfulfilled")
    explanation: str = Field(default="", alias="explanation")


class Missing(CamelModel):
    medicine_id: str = Field(alias="medicineId")
    medicine_name: str = Field(default="", alias="medicineName")
    required: int = Field(alias="required")
    available: int = Field(alias="available")


class ExcludedPharmacy(CamelModel):
    pharmacy_id: str = Field(alias="pharmacyId")
    name: str = Field(default="", alias="name")
    reason: str = Field(alias="reason")


class Diagnostics(CamelModel):
    eligible_pharmacies: int = Field(default=0, alias="eligiblePharmacies")
    excluded: list[ExcludedPharmacy] = Field(default_factory=list, alias="excluded")
    solver_status: dict[str, str] = Field(default_factory=dict, alias="solverStatus")
    proven_optimal: bool = Field(default=True, alias="provenOptimal")
    solve_time_ms: int = Field(default=0, alias="solveTimeMs")
    weights: dict[str, float] = Field(default_factory=dict, alias="weights")


class SolveResponse(CamelModel):
    status: Literal["optimal", "infeasible"] = Field(alias="status")
    plans: list[Plan] = Field(default_factory=list, alias="plans")
    missing: list[Missing] = Field(default_factory=list, alias="missing")
    reason: str = Field(default="", alias="reason")
    next_steps: list[str] = Field(default_factory=list, alias="nextSteps")
    diagnostics: Diagnostics = Field(default_factory=Diagnostics, alias="diagnostics")
