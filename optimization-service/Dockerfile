# روشيتي (Roshyti) optimization service
FROM python:3.10-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TESSDATA_PREFIX=/app/tessdata \
    PORT=8000

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-ara tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY tessdata ./tessdata

# Run as a non-root user.
RUN useradd --create-home --uid 10001 appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

# No curl in the slim image; use the interpreter that is already there.
# Ten minutes, not thirty seconds: the solver is the heaviest instance and a
# 30 s self-ping keeps it warm around the clock.
HEALTHCHECK --interval=10m --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import os,urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:%s/health' % os.environ.get('PORT','8000'), timeout=3).status == 200 else 1)"

# $PORT keeps this image usable both in compose (8000) and on Vercel, where the
# project PORT variable (8080) is the port Vercel routes to. One worker: a Vercel
# container gets a single vCPU and each worker holds its own OR-Tools copy.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --workers ${UVICORN_WORKERS:-1}"]
