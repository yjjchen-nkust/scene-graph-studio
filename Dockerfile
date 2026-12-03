# One container for the CMMS demonstration portal: the built frontend and the read-only API.
# Served at https://cmms.cillab.me/sgs-training/, where the edge strips the prefix, so the app
# itself sees `/` and `/api/...` while the built pages address `/sgs-training/...`.

FROM node:22-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS frontend
WORKDIR /app
COPY system/package.json system/package-lock.json ./system/
COPY system/packages ./system/packages
COPY system/frontend/package.json ./system/frontend/package.json
RUN cd system && npm ci
COPY system ./system
# The frontend imports from `../data_link`, the track's data directory; the CI fixture stands in for it.
COPY fixtures/data ./data_link
ENV SGS_BASE=/sgs-training/ \
    VITE_API_BASE=/sgs-training
RUN cd system && npm run build:metrics && npm run build:frontend

FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1
WORKDIR /app/system/backend
COPY system/backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY system/backend/app ./app
COPY fixtures/data /app/data
COPY --from=frontend /app/system/frontend/dist /app/static
ENV SGS_DATA_DIR=/app/data \
    SGS_STATIC_DIR=/app/static
RUN useradd --no-create-home --uid 10001 sgs
USER sgs
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
