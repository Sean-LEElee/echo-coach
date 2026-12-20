FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    ECHO_MODE=auto

WORKDIR /app

COPY requirements.txt ./
RUN pip install --disable-pip-version-check -r requirements.txt

COPY app ./app
COPY static ./static

RUN useradd --create-home --uid 10001 coach \
    && mkdir -p /tmp/echo-coach-audio \
    && chown -R coach:coach /app /tmp/echo-coach-audio
USER coach

EXPOSE 8000

# Shell form expands the PORT variable supplied by most container hosts.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
