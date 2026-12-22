"""Exercise local OCR with synthetic pixels, not real patient records."""
from io import BytesIO
import json
from pathlib import Path
import random
import shutil
import subprocess

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFilter, ImageFont, PngImagePlugin, features
import pytest

from app import ocr, ocr_api
from app.main import app

FONT = Path('/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf')
VOCABULARY = [
    {'id': 'para', 'name': 'Paracetamol', 'aliases': ['باراسيتامول']},
    {'id': 7, 'name': 'Amoxicillin', 'aliases': ['أموكسيسيلين']},
    {'id': 'other', 'name': 'Ibuprofen', 'aliases': ['إيبوبروفين']},
]


def printed_page(font_path=FONT):
    image = Image.new('L', (1050, 720), 250)
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype(str(font_path), 56)
    for index, line in enumerate(('روشتة طبية', 'باراسيتامول ٥٠٠ مجم', 'أموكسيسيلين ٢٥٠ مجم')):
        draw.text((920, 95 + index * 155), line, font=font, fill=15, anchor='ra', direction='rtl', language='ar')
    return image


def scribbled_page():
    image = Image.new('L', (1050, 720), 251)
    draw = ImageDraw.Draw(image)
    rng = random.Random(20)
    for y in (170, 325, 480):
        for x in (155, 400, 650):
            points = [(x + i * 11, y + rng.randrange(-29, 30)) for i in range(16)]
            draw.line(points, fill=25, width=6, joint='curve')
    return image


def serialize(image, format='PNG', **kwargs):
    buffer = BytesIO()
    image.save(buffer, format=format, **kwargs)
    return buffer.getvalue()


@pytest.fixture(scope='module')
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope='module')
def printed(monkeypatch_module):
    monkeypatch_module.setenv('TESSDATA_PREFIX', str(ocr.MODELS))
    if not shutil.which('tesseract'):
        pytest.skip('Real OCR integration needs the Tesseract system executable')
    if not FONT.exists() or not features.check('raqm'):
        pytest.skip('Printed Arabic fixture needs Noto Naskh Arabic and Pillow with libraqm')
    return printed_page()


@pytest.fixture(scope='module')
def monkeypatch_module():
    with pytest.MonkeyPatch.context() as patch:
        yield patch


def post(client, data, vocab=VOCABULARY, filename='test.png', mime='image/png'):
    return client.post('/ocr', files={'file': (filename, data, mime)},
                       data={} if vocab is None else {'vocabulary': json.dumps(vocab, ensure_ascii=False)})


def assert_trace(body):
    for candidate in body['candidates']:
        texts = [body['tokens'][i]['text'] for i in candidate['tokenIndices']]
        assert candidate['text'] == ' '.join(texts)
        assert candidate['normalized'] == ocr.normalize_text(candidate['text'])
        assert 0 <= candidate['confidence'] <= 1 and 0 <= candidate['score'] <= 1


def test_printed_arabic_finds_two_names(client, printed):
    response = post(client, serialize(printed))
    assert response.status_code == 200, response.text
    assert response.headers['cache-control'] == 'no-store'
    body = response.json()
    assert body['language'] == 'ara+eng'
    assert body['quality']['resolutionPx'] == {'width': 1050, 'height': 720}
    assert body['quality']['isUsable'] is True
    assert body['requiresPharmacistConfirmation'] is True
    assert [(c['catalogueId'], c['normalized']) for c in body['candidates']] == [
        ('para', 'باراسيتامول'), (7, 'اموكسيسيلين'),
    ]
    assert 'باراسيتامول' in body['text']
    assert 'أموكسيسيلين' in body['text']
    assert_trace(body)


@pytest.mark.parametrize(('transform', 'code'), [
    (lambda img: img.point(lambda x: round(x * 0.10 + 105)), 'low_contrast'),
    (lambda img: img.filter(ImageFilter.GaussianBlur(3)), 'blurry'),
    (lambda img: img.resize((525, 360)), 'too_small'),
])
def test_quality_rejects_without_calling_ocr(client, printed, monkeypatch, transform, code):
    def should_not_run(*args):
        pytest.fail('OCR ran after the quality gate rejected the image')
    monkeypatch.setattr(ocr, 'recognize', should_not_run)
    response = post(client, serialize(transform(printed)))
    assert response.status_code == 200, response.text
    body = response.json()
    assert code in body['quality']['problems']
    assert body['quality']['isUsable'] is False
    assert body['candidates'] == body['tokens'] == [] and body['text'] == ''
    assert body['warnings'] == ['manual_entry_recommended']
    assert body['requiresPharmacistConfirmation'] is True


def test_duplicate_hash_ignores_png_metadata_but_not_changed_pixels(client, printed, monkeypatch):
    monkeypatch.setattr(ocr, 'recognize', lambda img: ('', []))
    metadata = PngImagePlugin.PngInfo()
    metadata.add_text('Synthetic fixture note', 'Different bytes, same pixels.')
    original = serialize(printed)
    reencoded = serialize(printed.convert('RGB'), pnginfo=metadata)
    modified = printed.copy()
    modified.putpixel((50, 50), 10)
    assert original != reencoded
    hashes = [post(client, blob).json()['duplicateHash'] for blob in (original, original, reencoded, serialize(modified))]
    assert len(hashes[0]) == 64
    assert hashes[0] == hashes[1] == hashes[2] != hashes[3]


def test_exif_rotated_jpeg_is_reoriented_before_quality_check(client, printed, monkeypatch):
    monkeypatch.setattr(ocr, 'recognize', lambda img: ('', []))
    sideways = printed.transpose(Image.Transpose.ROTATE_90)
    exif = Image.Exif()
    exif[274] = 6  # The stored pixels need a clockwise rotation for display.
    response = post(client, serialize(sideways, 'JPEG', exif=exif), filename='page.jpg', mime='image/jpeg')
    assert response.status_code == 200, response.text
    assert response.json()['quality']['resolutionPx'] == {'width': 1050, 'height': 720}
    assert response.json()['quality']['isUsable'] is True


def test_scribble_that_passes_basic_quality_stays_unmatched(client, printed):
    response = post(client, serialize(scribbled_page()))
    assert response.status_code == 200, response.text
    body = response.json()
    assert body['quality']['isUsable'] is True
    assert body['candidates'] == []
    assert body['warnings'] == ['manual_entry_recommended']


def test_no_vocabulary_returns_raw_ocr_but_no_invented_names(client, printed):
    response = post(client, serialize(printed), vocab=None)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body['tokens'] and body['text']
    assert body['candidates'] == []
    assert body['requiresPharmacistConfirmation'] is True


def test_pdf_reads_only_the_first_page(client, printed):
    blank = Image.new('L', printed.size, 255)
    pdf = serialize(printed, 'PDF', save_all=True, append_images=[blank], resolution=180)
    response = post(client, pdf, filename='pages.pdf', mime='application/pdf')
    assert response.status_code == 200, response.text
    body = response.json()
    assert body['quality']['isUsable'] is True
    assert {c['catalogueId'] for c in body['candidates']} == {'para', 7}
    assert_trace(body)
    reverse = serialize(blank, 'PDF', save_all=True, append_images=[printed], resolution=180)
    response = post(client, reverse, filename='pages.pdf', mime='application/pdf')
    assert response.status_code == 200 and response.json()['quality']['isUsable'] is False
    assert response.json()['candidates'] == []


def test_errors_use_non_sensitive_codes(client, printed):
    assert post(client, b'not an image').json() == {'detail': 'unsupported_file_type'}
    malformed = client.post('/ocr', files={'file': ('test.png', serialize(printed), 'image/png')},
                            data={'vocabulary': 'invalid private input'})
    assert malformed.status_code == 422
    assert malformed.json() == {'detail': 'invalid_vocabulary'}
    assert client.post('/ocr', json={}).status_code == 415
    assert post(client, b'%PDF-bad').json() == {'detail': 'invalid_or_locked_pdf'}


def test_length_cap_does_not_trust_content_length(client, printed, monkeypatch):
    monkeypatch.setattr(ocr_api, 'MAX_REQUEST', 1024)
    image = serialize(printed)
    assert post(client, image).status_code == 413
    assert client.post('/ocr', files={'file': ('test.png', image, 'image/png')},
                       headers={'Content-Length': '100'}).status_code == 413


def test_busy_engine_returns_retryable_503(client, printed):
    assert ocr_api.SLOT.acquire(blocking=False)
    try:
        response = post(client, serialize(printed))
        assert response.status_code == 503 and response.json() == {'detail': 'ocr_busy'}
        assert response.headers['retry-after'] == '3'
    finally:
        ocr_api.SLOT.release()


def test_timeout_never_returns_partial_candidates(client, printed, monkeypatch):
    def time_out(_):
        raise subprocess.TimeoutExpired('tesseract', 12)
    monkeypatch.setattr(ocr, 'recognize', time_out)
    response = post(client, serialize(printed))
    assert response.status_code == 200, response.text
    body = response.json()
    assert body['quality']['isUsable'] is True
    assert body['candidates'] == []
    assert 'ocr_timeout' in body['warnings']


def test_confidence_collisions_and_no_cross_line_matches():
    tokens = [ocr.Token(text=t, confidence=c, line=(1, 1, line))
              for t, c, line in [('Panadol', .64, 1), ('Advil', .99, 2), ('Vitamin', .99, 3), ('Complex', .99, 4)]]
    vocab = [ocr.VocabularyEntry(id=x, name=name) for x, name in
             [('p', 'Panadol'), ('a', 'Advil'), ('wrong', 'Advil'), ('v', 'Vitamin Complex')]]
    assert not ocr.match_catalogue(tokens, vocab)


@pytest.mark.parametrize('use_fallback', [False, True])
def test_fuzzy_matching_requires_token_evidence_and_does_not_change_digits(monkeypatch, use_fallback):
    if use_fallback:
        monkeypatch.setattr(ocr, 'process', None)
    tokens = [ocr.Token(text=t, confidence=c, line=(1, 1, line)) for t, c, line in
              [('ParacetamoI', .92, 1), ('Amoxicillin', .79, 2), ('vitamin', .92, 3), ('tablet', .92, 3), ('12', .92, 3)]]
    vocab = [ocr.VocabularyEntry(id=x, name=name) for x, name in
             [('p', 'Paracetamol'), ('a', 'Amoxicilin'), ('v', 'vitamin tablet 13')]]
    result = ocr.match_catalogue(tokens, vocab)
    assert len(result) == 1
    assert result[0].catalogueId == 'p' and result[0].tokenIndices == [0]
    assert .90 <= result[0].score < 1


def test_fuzzy_match_is_suppressed_when_different_catalogue_ids_score_too_close():
    tokens = [ocr.Token(text='Paracetamolx', confidence=.95, line=(1, 1, 1))]
    vocab = [ocr.VocabularyEntry(id=x, name=name) for x, name in [('p1', 'Paracetamol'), ('p2', 'Paracetamoly')]]
    assert ocr.match_catalogue(tokens, vocab) == []
