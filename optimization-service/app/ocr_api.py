"""Multipart API boundary for prescription OCR."""
from __future__ import annotations

from threading import BoundedSemaphore
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request, Response
from python_multipart.exceptions import MultipartParseError
from pydantic import Field, TypeAdapter, ValidationError
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.formparsers import MultiPartException

from .ocr import MAX_UPLOAD, InputProblem, OCRResult, OCRUnavailable, VocabularyEntry, extract

MAX_REQUEST = MAX_UPLOAD + 1024 * 1024 + 16 * 1024
VOCABULARY = TypeAdapter(Annotated[list[VocabularyEntry], Field(max_length=5_000)])
# Keep OCR and PDF rendering at one active request per Uvicorn process.
SLOT = BoundedSemaphore(1)
router = APIRouter()


@router.post(
    '/ocr', response_model=OCRResult, tags=['ocr'], summary='Extract medicine search suggestions from a prescription',
    openapi_extra={'requestBody': {'required': True, 'content': {'multipart/form-data': {'schema': {
        'type': 'object', 'required': ['file'], 'properties': {
            'file': {'type': 'string', 'format': 'binary', 'description': 'JPEG, PNG or PDF (first page only)'},
            'vocabulary': {'type': 'string', 'description': 'Optional JSON array of catalogue {id, name, aliases} items'},
        },
    }}}}},
    responses={400: {'description': 'Malformed multipart body'}, 413: {'description': 'Upload too large'},
               415: {'description': 'Unsupported content type'}, 422: {'description': 'Invalid upload or vocabulary'},
               503: {'description': 'OCR engine unavailable or busy'}},
)
async def ocr_endpoint(request: Request, response: Response) -> OCRResult:
    if request.headers.get('content-type', '').partition(';')[0].strip().lower() != 'multipart/form-data':
        raise HTTPException(415, 'multipart_form_required')
    if length := request.headers.get('content-length'):
        if not length.isascii() or not length.isdecimal() or len(length) > 10:
            raise HTTPException(400, 'invalid_content_length')
        if int(length) > MAX_REQUEST:
            raise HTTPException(413, 'upload_too_large')
    if not SLOT.acquire(blocking=False):
        raise HTTPException(503, 'ocr_busy', headers={'Retry-After': '3'})

    total = 0

    async def capped_receive():
        nonlocal total
        message = await request.receive()
        total += len(message.get('body', b''))
        if total > MAX_REQUEST:
            # Starlette's multipart parser closes any open spooled files when this is raised.
            raise MultiPartException('upload_too_large')
        return message

    try:
        bounded_request = Request(request.scope, capped_receive)
        try:
            async with bounded_request.form(max_files=1, max_fields=1) as form:
                file = form.get('file')
                if not isinstance(file, UploadFile):
                    raise HTTPException(422, 'image_file_required')
                if set(form) - {'file', 'vocabulary'}:
                    raise HTTPException(422, 'unexpected_form_field')
                if file.size is not None and file.size > MAX_UPLOAD:
                    raise HTTPException(413, 'upload_too_large')
                data = await file.read(MAX_UPLOAD + 1)
                if len(data) > MAX_UPLOAD:
                    raise HTTPException(413, 'upload_too_large')
                raw_vocabulary = form.get('vocabulary')
                try:
                    vocabulary = VOCABULARY.validate_json(raw_vocabulary, strict=True) if raw_vocabulary is not None else []
                except ValidationError:
                    raise HTTPException(422, 'invalid_vocabulary') from None
        except MultipartParseError:
            raise HTTPException(400, 'invalid_multipart_form') from None
        except StarletteHTTPException as exc:
            if exc.status_code == 400:
                # Do not reflect multipart error strings or parser internals.
                if total > MAX_REQUEST:
                    raise HTTPException(413, 'upload_too_large') from None
                raise HTTPException(400, 'invalid_multipart_form') from None
            raise
        result = await run_in_threadpool(extract, data, vocabulary)
        response.headers['Cache-Control'] = 'no-store'
        return result
    except InputProblem as exc:
        raise HTTPException(exc.status, exc.code) from None
    except OCRUnavailable:
        raise HTTPException(503, 'ocr_unavailable') from None
    finally:
        SLOT.release()
