FROM ghcr.io/astral-sh/uv:0.14.0@sha256:63f073253f2826c7776cfd6072c08003422c4ada0ed87c7edc734ad2358f2c7f AS uv

FROM python:3.14.11-slim@sha256:6d1ef73b35eb9aa9e2e268517bc82e2e8ec7a74dbac397b46c70b020331084d0 AS build
COPY --from=uv /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_NO_CACHE=1 UV_PYTHON_DOWNLOADS=never
WORKDIR /app/microservices/bed-service
COPY pyproject.toml uv.lock ./
# Only what uv.lock pins, ready to use: nothing runs setup code here, not even our own package.
RUN uv sync --locked --no-dev --no-install-project --no-build

FROM python:3.14.11-slim@sha256:6d1ef73b35eb9aa9e2e268517bc82e2e8ec7a74dbac397b46c70b020331084d0
# Same folders as the repository. Our code runs from src, without being packaged.
WORKDIR /app/microservices/bed-service
ENV PATH=/app/microservices/bed-service/.venv/bin:$PATH PYTHONPATH=/app/microservices/bed-service/src PYTHONUNBUFFERED=1
COPY --from=build /app/microservices/bed-service/.venv .venv
COPY alembic.ini ./
COPY migrations migrations
COPY src src
# The files belong to root, so the service cannot change its own code.
USER 10001:10001
EXPOSE 8001
# Does not depend on the database: restarting the service would not bring the database back.
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
  CMD ["python", "-c", "from urllib.request import urlopen; urlopen('http://127.0.0.1:8001/health/live', timeout=2)"]
# The same image also runs "alembic upgrade head", as a separate step before the service.
CMD ["uvicorn", "bed_service.main:app", "--host", "0.0.0.0", "--port", "8001"]
