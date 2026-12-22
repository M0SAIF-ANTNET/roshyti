"""Private subprocess entry point: render one PDF page, with bounded resources."""
from __future__ import annotations

from contextlib import ExitStack
import math
import resource
import sys

MAX_SIDE = 1800
MAX_UPLOAD = 10 * 1024 * 1024
INVALID_PDF = 2
INVALID_PAGE_SIZE = 3


def main() -> int:
    # The service is deployed on Linux. Set the limits before loading native PDFium.
    address_space = 512 * 1024 * 1024
    resource.setrlimit(resource.RLIMIT_AS, (address_space, address_space))
    resource.setrlimit(resource.RLIMIT_CPU, (6, 7))
    from PIL import Image  # Registers the PNG encoder for the rendered bitmap.
    import pypdfium2 as pdfium

    data = sys.stdin.buffer.read(MAX_UPLOAD + 1)
    if not data.startswith(b'%PDF-') or len(data) > MAX_UPLOAD:
        return INVALID_PDF
    try:
        with ExitStack() as resources:
            document = pdfium.PdfDocument(data)
            resources.callback(document.close)
            if not len(document):
                return INVALID_PDF
            page = document[0]
            resources.callback(page.close)
            w, h = page.get_size()
            if not all(math.isfinite(edge) and 1 <= edge <= 14_400 for edge in (w, h)):
                return INVALID_PAGE_SIZE
            scale = min(3, MAX_SIDE / max(w, h))
            bitmap = page.render(scale=scale, draw_annots=True, rev_byteorder=True)
            resources.callback(bitmap.close)
            image: Image.Image = bitmap.to_pil().convert('L')
            # Pixel dimensions can round up by one during rendering.
            image.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
            image.save(sys.stdout.buffer, format='PNG', compress_level=1)
    except (pdfium.PdfiumError, ValueError, OverflowError, OSError, MemoryError):
        return INVALID_PDF
    return 0


if __name__ == '__main__':
    sys.exit(main())
