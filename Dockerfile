# One container: built web + FastAPI + solver. Used by Hugging Face Spaces (port 7860).
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# Same-origin API: the web calls /api on the server that serves it.
RUN VITE_API_MODE=http VITE_API_BASE_URL= npm run build

FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    STATIC_DIR=/app/web DATA_DIR=/app/data SEED_DEMO=1 PORT=7860
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=web /web/dist /app/web
# Spaces run the container as uid 1000; the job and inventory store must be writable.
RUN useradd -m -u 1000 app && mkdir -p /app/data && chown -R app /app/data /app/backend
USER app
EXPOSE 7860
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
