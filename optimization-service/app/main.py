"""FastAPI surface of the روشيتي (Roshyti) optimization service.

Core endpoints used by the backend:

    POST /solve     run the optimizer and return the plans
    POST /ocr       extract medicine search suggestions from a prescription photo
    GET  /health    liveness probe used by Docker Compose

Swagger is served at /docs and the raw schema at /openapi.json.
"""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from . import __version__
from .costing import PRIORITY_PRESETS
from .engine import solve
from .ocr_api import router as ocr_router
from .schemas import SolveRequest, SolveResponse

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("roshyti.optimizer")

DESCRIPTION = """
Prescription fulfilment optimization for روشيتي (Roshyti).

Given a prescription and the candidate pharmacies' inventory, the service solves
an integer program (Google OR-Tools CP-SAT) that minimises

    medicine cost + delivery fees + transport cost + pharmacy split penalty
    + delivery time penalty + unconfirmed-stock penalty

and returns up to three plans: lowest total cost, fastest feasible, and fewest
pharmacies. Every plan fulfils every prescription line in full or the request is
reported as infeasible with the missing medicines and quantities.

No medical advice is produced by this service. It does not substitute medicines
and it never claims stock that the supplied inventory does not support.
"""

app = FastAPI(
    title="Roshyti Optimization Service (روشيتي)",
    description=DESCRIPTION,
    version=__version__,
    docs_url="/docs",
    openapi_url="/openapi.json",
)


app.include_router(ocr_router)


@app.get("/health", tags=["ops"], summary="Liveness probe")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "roshyti-optimization", "version": __version__}


@app.get("/strategies", tags=["ops"], summary="Default objective weights per priority")
def strategies() -> dict[str, object]:
    return {
        "priorities": {name: weights.as_dict() for name, weights in PRIORITY_PRESETS.items()},
        "plans": ["min_cost", "min_time", "min_pharmacies"],
        "objective": (
            "medicine + delivery + transport + splitPenalty*(pharmacies-1) "
            "+ timePenaltyPerMinute*minutes + uncertaintyPerUnit*unconfirmedUnits"
        ),
    }


@app.post(
    "/solve",
    response_model=SolveResponse,
    tags=["optimization"],
    summary="Compute fulfilment plans for a prescription",
    responses={400: {"description": "The request could not be solved"}},
)
def solve_endpoint(payload: SolveRequest) -> SolveResponse:
    try:
        result = solve(payload)
    except Exception:  # pragma: no cover - defensive, reported as 400
        logger.exception("solve failed")
        raise
    logger.info(
        "solve status=%s plans=%d eligible=%d ms=%d",
        result.status,
        len(result.plans),
        result.diagnostics.eligible_pharmacies,
        result.diagnostics.solve_time_ms,
    )
    return result


@app.exception_handler(ValueError)
async def value_error_handler(request: Request, exc: ValueError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": str(exc)})
