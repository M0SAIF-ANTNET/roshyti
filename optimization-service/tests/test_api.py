"""HTTP contract tests: the backend depends on these shapes exactly."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from builders import inv, item, payload, ph

client = TestClient(app)


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_strategies_metadata():
    body = client.get("/strategies").json()
    assert set(body["priorities"]) == {"cost", "speed", "balanced"}
    assert body["plans"] == ["min_cost", "min_time", "min_pharmacies"]


def test_openapi_documents_the_contract():
    schema = client.get("/openapi.json").json()
    assert "/solve" in schema["paths"]
    request_schema = schema["components"]["schemas"]["SolveRequest"]["properties"]
    assert "maxDeliveryMinutes" in request_schema
    assert "deliveryAddress" in request_schema


def test_docs_page_loads():
    assert client.get("/docs").status_code == 200


def test_solve_returns_the_documented_camel_case_shape():
    body = client.post(
        "/solve",
        json=payload(
            items=[item("med-a", 1, "Med A")],
            pharmacies=[ph("PH-1", delivery_fee=10, inventory=[inv("med-a", 50.0, 5)])],
        ),
    )
    assert body.status_code == 200
    data = body.json()

    assert data["status"] == "optimal"
    assert [plan["strategy"] for plan in data["plans"]] == ["min_cost", "min_time", "min_pharmacies"]
    plan = data["plans"][0]
    for key in (
        "medicineCost",
        "deliveryCost",
        "transportationCost",
        "splitPenalty",
        "timePenalty",
        "totalCost",
        "pharmaciesUsed",
        "estimatedDeliveryMinutes",
        "allocations",
        "unfulfilled",
        "explanation",
    ):
        assert key in plan
    allocation = plan["allocations"][0]
    assert allocation["pharmacyId"] == "PH-1"
    assert allocation["items"][0] == {
        "medicineId": "med-a",
        "medicineName": "Med A",
        "quantity": 1,
        "unitPrice": 50.0,
    }
    assert data["missing"] == []


def test_solve_infeasible_shape():
    body = client.post(
        "/solve",
        json=payload(items=[item("med-a", 9, "Med A")], pharmacies=[ph("PH-1", inventory=[inv("med-a", 5.0, 1)])]),
    )
    assert body.status_code == 200
    data = body.json()
    assert data["status"] == "infeasible"
    assert data["plans"] == []
    assert data["missing"] == [
        {"medicineId": "med-a", "medicineName": "Med A", "required": 9, "available": 1}
    ]
    assert data["reason"]
    assert data["nextSteps"]


def test_validation_rejects_bad_payloads():
    base = payload(items=[item("med-a", 1, "Med A")], pharmacies=[ph("PH-1", inventory=[inv("med-a", 5.0, 1)])])

    zero_quantity = {**base, "items": [item("med-a", 0, "Med A")]}
    assert client.post("/solve", json=zero_quantity).status_code == 422

    empty_items = {**base, "items": []}
    assert client.post("/solve", json=empty_items).status_code == 422

    bad_lat = {**base, "deliveryAddress": {"lat": 120.0, "lon": 31.0}}
    assert client.post("/solve", json=bad_lat).status_code == 422

    negative_price = {
        **base,
        "pharmacies": [{"pharmacyId": "P", "lat": 30.0, "lon": 31.0, "inventory": [
            {"medicineId": "med-a", "unitPrice": -1, "availableQuantity": 1}
        ]}],
    }
    assert client.post("/solve", json=negative_price).status_code == 422


def test_unknown_extra_fields_are_ignored_not_fatal():
    base = payload(items=[item("med-a", 1, "Med A")], pharmacies=[ph("PH-1", inventory=[inv("med-a", 5.0, 1)])])
    base["requestId"] = "abc-123"
    assert client.post("/solve", json=base).status_code == 200
