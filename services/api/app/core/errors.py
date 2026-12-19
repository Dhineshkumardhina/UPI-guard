import logging

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger("upi_guard.errors")


def _problem_response(
    request: Request,
    status_code: int,
    title: str,
    detail: str,
    errors: list[dict[str, str]] | None = None,
) -> JSONResponse:
    request_id = getattr(request.state, "request_id", "unknown")
    payload: dict[str, object] = {
        "type": f"https://upiguard.in/errors/{status_code}",
        "title": title,
        "status": status_code,
        "detail": detail,
        "request_id": request_id,
    }
    if errors:
        payload["errors"] = errors
    return JSONResponse(
        status_code=status_code,
        content=payload,
        media_type="application/problem+json",
    )


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(HTTPException)
    async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
        resp = _problem_response(
            request=request,
            status_code=exc.status_code,
            title="Request Error",
            detail=str(exc.detail),
        )
        if exc.headers:
            for k, v in exc.headers.items():
                resp.headers[k] = v
        return resp

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
        formatted = [
            {
                "field": ".".join(str(part) for part in err.get("loc", [])),
                "message": str(err.get("msg", "Invalid value")),
            }
            for err in exc.errors()
        ]
        return _problem_response(
            request=request,
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            title="Validation Error",
            detail="One or more request fields failed validation.",
            errors=formatted,
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        request_id = getattr(request.state, "request_id", "unknown")
        logger.exception("Unhandled server exception [request_id=%s]: %s", request_id, type(exc).__name__)
        return _problem_response(
            request=request,
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            title="Internal Server Error",
            detail="An unexpected error occurred. Reference request_id for support.",
        )
