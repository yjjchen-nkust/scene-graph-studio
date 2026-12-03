from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import Response
from starlette.types import Scope

from app import errors
from app.api import datasets as datasets_api
from app.api import eval as eval_api
from app.api import health
from app.api import models as models_api
from app.api import vlm as vlm_api


class SpaStaticFiles(StaticFiles):
    """Static files with a browser-router fallback: an extensionless path outside `/api` that
    matches no file answers `index.html`, so a reload or shared deep link reaches the client router.
    A missing asset (with an extension) and any `/api` path keep their 404."""

    async def get_response(self, path: str, scope: Scope) -> Response:
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            # Starlette hands the path over with the host's separator.
            parts = path.replace("\\", "/").strip("/").split("/")
            last = parts[-1]
            is_api = parts[0] == "api"
            if exc.status_code == 404 and not is_api and "." not in last:
                return await super().get_response("index.html", scope)
            raise


def create_app() -> FastAPI:
    app = FastAPI(title="Scene Graph Studio", version="0.1.0")
    errors.install(app)
    # Unset locally, where Vite proxies `/api` and the browser sees one origin. A static site on
    # another origin (GitHub Pages) needs its origin listed here, comma-separated, e.g.
    # SGS_CORS_ORIGINS=https://yjjchen-nkust.github.io. Read-only API, so only GET and POST.
    origins = [o.strip() for o in os.environ.get("SGS_CORS_ORIGINS", "").split(",") if o.strip()]
    if origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=origins,
            allow_methods=["GET", "POST"],
            allow_headers=["content-type"],
        )
    app.include_router(health.router, prefix="/api")
    app.include_router(eval_api.router, prefix="/api")
    app.include_router(datasets_api.router, prefix="/api")
    app.include_router(models_api.router, prefix="/api")
    app.include_router(vlm_api.router, prefix="/api")
    # The one-container deployment serves the built frontend from the same origin. Mounted last, so
    # every `/api` route above keeps priority; unset, `/` stays a 404 as before.
    static_dir = os.environ.get("SGS_STATIC_DIR")
    if static_dir:
        app.mount("/", SpaStaticFiles(directory=static_dir, html=True), name="static")
    return app


app = create_app()
