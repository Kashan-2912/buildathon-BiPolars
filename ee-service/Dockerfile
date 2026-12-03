# Build from the repo root so the shared thresholds.yaml is included:
#   docker build -f ee-service/Dockerfile -t ee-service .
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8080
WORKDIR /srv
COPY ee-service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY ee-service/app ./app
COPY config/thresholds.yaml ./config/thresholds.yaml
CMD exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT}
