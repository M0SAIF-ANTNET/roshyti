"""Local, catalogue-grounded OCR. Results are search suggestions, not medical orders."""
from __future__ import annotations

from collections import defaultdict
from difflib import SequenceMatcher
import hashlib
from io import BytesIO
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory
import unicodedata
from typing import Annotated, Literal

import numpy as np
from PIL import Image, ImageOps
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from .ocr_pdf import INVALID_PAGE_SIZE, MAX_SIDE, MAX_UPLOAD

try:
    from rapidfuzz import fuzz, process
except ImportError:  # The exact-match path is independent of the optional scorer.
    fuzz = process = None

LANGUAGE = 'ara+eng'
MAX_PIXELS = 20_000_000
MAX_TOKENS = 300
OCR_TIMEOUT_SECONDS = 12
MODELS = Path(__file__).resolve().parents[1] / 'tessdata'
MIN_SHORT_EDGE = 480
MIN_LONG_EDGE = 640
MIN_CONTRAST = 42
MIN_BLUR_SCORE = 10
EXACT_OCR_CONFIDENCE = 0.65
FUZZY_OCR_CONFIDENCE = 0.80
FUZZY_SCORE = 90
FUZZY_MARGIN = 4
MAX_NAME_WORDS = 4
BIDI_CONTROLS = str.maketrans('', '', '\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069')
ARABIC_VARIANTS = str.maketrans('أإآٱىیک', 'ااااييك', '\u0640')
WORD = re.compile(r'[^\W_]+', re.UNICODE)
CleanString = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class InputProblem(Exception):
    def __init__(self, code: str, status: int = 422):
        self.code = code
        self.status = status


class OCRUnavailable(Exception):
    pass


class VocabularyEntry(BaseModel):
    model_config = ConfigDict(extra='forbid')
    id: Annotated[CleanString | int, Field(union_mode='left_to_right')]
    name: CleanString
    aliases: list[CleanString] = Field(default_factory=list, max_length=8)


class Resolution(BaseModel):
    width: int
    height: int


class ImageQuality(BaseModel):
    isDocument: bool
    blurScore: float
    resolutionPx: Resolution
    contrastScore: float
    isUsable: bool
    problems: list[Literal['too_small', 'blurry', 'low_contrast', 'no_document_content']]


class Token(BaseModel):
    text: str
    confidence: float
    line: tuple[int, int, int]


class Candidate(BaseModel):
    text: str
    normalized: str
    confidence: float
    score: float
    catalogueId: str | int
    tokenIndices: list[int]


class OCRResult(BaseModel):
    text: str = ''
    language: Literal['ara+eng'] = LANGUAGE
    quality: ImageQuality
    duplicateHash: str
    tokens: list[Token] = Field(default_factory=list)
    candidates: list[Candidate] = Field(default_factory=list)
    requiresPharmacistConfirmation: Literal[True] = True
    warnings: list[Literal['manual_entry_recommended', 'ocr_timeout']] = Field(default_factory=list)


def normalize_text(text: str) -> str:
    text = unicodedata.normalize('NFKC', text.casefold()).translate(BIDI_CONTROLS).translate(ARABIC_VARIANTS)
    text = ''.join(
        str(unicodedata.decimal(c)) if c.isdecimal() else c
        for c in text if not unicodedata.category(c).startswith('M')
    )
    return ' '.join(WORD.findall(text))


def decode_page(data: bytes) -> tuple[Image.Image, tuple[int, int]]:
    if data.startswith(b'%PDF-'):
        try:
            output = subprocess.run(
                [sys.executable, '-m', 'app.ocr_pdf'], input=data, stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL, timeout=8, check=False,
            )
        except subprocess.TimeoutExpired:
            raise InputProblem('pdf_render_timeout') from None
        except OSError:
            raise OCRUnavailable() from None
        if output.returncode == INVALID_PAGE_SIZE:
            raise InputProblem('invalid_pdf_page_size')
        if output.returncode != 0:
            raise InputProblem('invalid_or_locked_pdf')
        try:
            with Image.open(BytesIO(output.stdout), formats=['PNG']) as rendered:
                return rendered.convert('L'), rendered.size
        except (OSError, ValueError):
            raise InputProblem('invalid_or_locked_pdf') from None

    if not data.startswith((b'\xff\xd8\xff', b'\x89PNG\r\n\x1a\n')):
        raise InputProblem('unsupported_file_type', 415)
    try:
        with Image.open(BytesIO(data), formats=['JPEG', 'PNG']) as source:
            if getattr(source, 'is_animated', False):
                raise InputProblem('animated_image_not_supported', 415)
            if source.width * source.height > MAX_PIXELS:
                raise InputProblem('image_too_large', 413)
            with ImageOps.exif_transpose(source) as image:
                if 'A' in image.getbands() or 'transparency' in image.info:
                    rgba = image.convert('RGBA')
                    base = Image.new('L', image.size, 255)
                    base.paste(rgba.convert('L'), mask=rgba.getchannel('A'))
                else:
                    base = image.convert('L')
                resolution = base.size
                base.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
                return base, resolution
    except Image.DecompressionBombError:
        raise InputProblem('image_too_large', 413) from None
    except (OSError, ValueError, SyntaxError):
        raise InputProblem('invalid_image') from None


def assess(image: Image.Image, resolution: tuple[int, int]) -> ImageQuality:
    pixels = np.asarray(image, dtype=np.float32)
    dark, light = np.percentile(pixels, (0.5, 99.5))
    contrast = float(light - dark)
    if min(image.size) >= 3:
        mid = pixels[1:-1, 1:-1]
        laplacian = 4 * mid - pixels[:-2, 1:-1] - pixels[2:, 1:-1] - pixels[1:-1, :-2] - pixels[1:-1, 2:]
        blur = float(laplacian.var())
    else:
        blur = 0.0
    # Screen for visible dark marks on a lighter page. Any high-contrast drawing can
    # pass; this field must not be treated as paper detection or verification.
    has_marks = contrast >= 12 and 0.002 <= float((pixels < light - contrast * 0.4).mean()) <= 0.60
    problems = []
    if min(resolution) < MIN_SHORT_EDGE or max(resolution) < MIN_LONG_EDGE:
        problems.append('too_small')
    if blur < MIN_BLUR_SCORE:
        problems.append('blurry')
    if contrast < MIN_CONTRAST:
        problems.append('low_contrast')
    if not has_marks:
        problems.append('no_document_content')
    return ImageQuality(
        isDocument=has_marks,
        blurScore=round(blur, 2),
        resolutionPx=Resolution(width=resolution[0], height=resolution[1]),
        contrastScore=round(contrast, 2),
        isUsable=not problems,
        problems=problems,
    )


def image_hash(image: Image.Image) -> str:
    return hashlib.sha256(b'roshyti-ocr-gray-v1\0' + struct.pack('>II', *image.size) + image.tobytes()).hexdigest()


def recognize(image: Image.Image) -> tuple[str, list[Token]]:
    env = dict(os.environ, TESSDATA_PREFIX=os.environ.get('TESSDATA_PREFIX', str(MODELS)), OMP_THREAD_LIMIT='1')
    png = BytesIO()
    image.save(png, format='PNG', compress_level=1)
    try:
        with TemporaryDirectory(prefix='roshyti-ocr-') as folder:
            output = str(Path(folder) / 'page')
            subprocess.run(
                ['tesseract', 'stdin', output, '-l', LANGUAGE, '--psm', '6', '--dpi', '220',
                 '-c', 'tessedit_create_tsv=1', '-c', 'tessedit_create_txt=1'],
                input=png.getvalue(), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                env=env, timeout=OCR_TIMEOUT_SECONDS, check=True,
            )
            text = Path(output + '.txt').read_text(encoding='utf-8').translate(BIDI_CONTROLS).strip()
            rows = Path(output + '.tsv').read_text(encoding='utf-8').splitlines()[1:]
    except (OSError, subprocess.CalledProcessError):
        # No input text, filenames, or image contents in logs or error responses.
        raise OCRUnavailable() from None

    tokens = []
    for row in rows:
        columns = row.split('\t', 11)
        if len(columns) != 12 or columns[0] != '5':
            continue
        word = columns[11].translate(BIDI_CONTROLS).strip()
        if word:
            tokens.append(Token(text=word, confidence=max(0, min(100, float(columns[10]))) / 100,
                                line=tuple(map(int, columns[2:5]))))
            if len(tokens) == MAX_TOKENS:
                break
    return text, tokens


def _bigrams(value: str) -> set[str]:
    return {value[i:i + 2] for i in range(len(value) - 1)}


def _fuzzy_scores(needle: str, pool: list[str]):
    if process is not None:
        yield from ((name, score) for name, score, _ in process.extract_iter(
            needle, pool, scorer=fuzz.ratio, score_cutoff=FUZZY_SCORE,
        ))
    else:
        # Use a slower sequence-similarity fallback. Bound work and
        # skip ambiguous oversized pools rather than guessing from a partial list.
        grams = _bigrams(needle)
        possible = [name for name in pool if grams & _bigrams(name)]
        if len(possible) > 512:
            return
        for name in possible:
            score = 100 * SequenceMatcher(None, needle, name, autojunk=False).ratio()
            if score >= FUZZY_SCORE:
                yield name, score


def match_catalogue(tokens: list[Token], entries: list[VocabularyEntry]) -> list[Candidate]:
    names = defaultdict(set)
    for entry in entries:
        for raw in (entry.name, *entry.aliases):
            name = normalize_text(raw)
            if name and any(c.isalpha() for c in name) and len(name.split()) <= MAX_NAME_WORDS:
                names[name].add(entry.id)
    if not names:
        return []
    pools = defaultdict(list)
    for name in names:
        pools[len(name.split()), len(name)].append(name)
    max_words = max(key[0] for key in pools)
    token_words = [normalize_text(t.text) for t in tokens]
    scored = []
    for start in range(len(tokens)):
        parts = []
        confidence = 1.0
        for end in range(start, min(start + max_words, len(tokens))):
            if tokens[start].line != tokens[end].line or not token_words[end]:
                break
            confidence = min(confidence, tokens[end].confidence)
            if confidence < EXACT_OCR_CONFIDENCE:
                break
            parts.append(token_words[end])
            observed = ' '.join(parts)
            if len(observed) > 120:
                break
            if not any(c.isalpha() for c in observed):
                continue
            possible = {}
            if observed in names:
                possible = {key: 100.0 for key in names[observed]}
            elif confidence >= FUZZY_OCR_CONFIDENCE and len(observed) >= 6:
                words = len(observed.split())
                wiggle = max(1, len(observed) // 5)
                pool = [name for size in range(len(observed) - wiggle, len(observed) + wiggle + 1)
                        for name in pools[words, size]]
                numbers = re.findall(r'\d+', observed)
                for name, score in _fuzzy_scores(observed, pool):
                    if re.findall(r'\d+', name) != numbers:
                        continue
                    for key in names[name]:
                        possible[key] = max(score, possible.get(key, 0))
            ranked = sorted(possible.items(), key=lambda pair: -pair[1])
            if ranked and (len(ranked) == 1 or ranked[0][1] - ranked[1][1] >= FUZZY_MARGIN):
                catalogue_id, score = ranked[0]
                scored.append(Candidate(
                    text=' '.join(t.text for t in tokens[start:end + 1]), normalized=observed,
                    confidence=round(confidence, 3), score=round(score / 100, 3), catalogueId=catalogue_id,
                    tokenIndices=list(range(start, end + 1)),
                ))
    # Pick the strongest non-overlapping span; prefer a full exact name to its exact parts.
    scored.sort(key=lambda c: (-c.score, -len(c.tokenIndices), -c.confidence, c.tokenIndices[0]))
    seen_ids, seen_indices, candidates = set(), set(), []
    for candidate in scored:
        if candidate.catalogueId not in seen_ids and not seen_indices.intersection(candidate.tokenIndices):
            candidates.append(candidate)
            seen_ids.add(candidate.catalogueId)
            seen_indices.update(candidate.tokenIndices)
            if len(candidates) == 30:
                break
    return candidates


def extract(data: bytes, vocabulary: list[VocabularyEntry]) -> OCRResult:
    image, resolution = decode_page(data)
    quality = assess(image, resolution)
    response = OCRResult(quality=quality, duplicateHash=image_hash(image))
    if not quality.isUsable:
        response.warnings.append('manual_entry_recommended')
        return response
    try:
        response.text, response.tokens = recognize(image)
    except subprocess.TimeoutExpired:
        response.warnings.extend(('ocr_timeout', 'manual_entry_recommended'))
        return response
    response.candidates = match_catalogue(response.tokens, vocabulary)
    if not response.candidates:
        response.warnings.append('manual_entry_recommended')
    return response
