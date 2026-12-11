import json
import logging

from fastapi import Depends, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from .config import Settings
from . import export, papers, voice
from .errors import ServiceError, not_found, unavailable
from .limits import MAX_AUDIO, MAX_IMAGE, BodyLimit, RateLimiter, client_ip
from .llm import LLM
from .schemas import AskRequest, ExplainRequest, ExportRequest, IntakeRequest, IntakeResponse, LawSearch, ReadRequest, TidyRequest, Written

log = logging.getLogger("clearstand")

# The text of the law is the same for everyone, so browsers may keep it for an hour.
PUBLIC = "public, max-age=3600"


def create_app(settings: Settings | None = None, llm: LLM | None = None) -> FastAPI:
    settings = settings or Settings()
    llm = llm or LLM(settings)
    limiter = RateLimiter(settings.per_minute, settings.daily)
    # Reading the law costs nothing, so it has its own generous limit.
    reading = RateLimiter(120, 1_000_000)
    app = FastAPI(title="Clearstand API", version="1.0.0", docs_url=None, redoc_url=None, openapi_url=None)

    app.add_middleware(BodyLimit, larger={"/api/read": MAX_IMAGE, "/api/hear": MAX_AUDIO})
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
        expose_headers=["Retry-After"],
    )

    @app.middleware("http")
    async def private_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("Cache-Control", "no-store")
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.exception_handler(ServiceError)
    async def service_error(_: Request, exc: ServiceError):
        headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
        return JSONResponse(exc.body(), exc.status, headers=headers)

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, exc: RequestValidationError):
        # Name the fields only; the default response echoes back what was typed.
        fields = sorted({".".join(str(p) for p in e["loc"][1:]) for e in exc.errors()})
        return JSONResponse(
            {"error": {"code": "invalid", "message": "Please check your message and try again.", "fields": fields}}, 422
        )

    @app.exception_handler(Exception)
    async def unexpected(_: Request, exc: Exception):
        log.error("unexpected error: %s", type(exc).__name__)
        return JSONResponse(unavailable().body(), 503)

    def limited(request: Request) -> None:
        limiter.check(client_ip(request, settings.trusted_proxies))

    def light(request: Request) -> None:
        reading.check(client_ip(request, settings.trusted_proxies))

    @app.get("/api/health")
    async def health():
        return {"ok": True, "ai_ready": bool(settings.api_key)}

    @app.post("/api/intake", dependencies=[Depends(limited)])
    async def intake(body: IntakeRequest) -> IntakeResponse:
        return await llm.intake(body)

    @app.post("/api/ask", dependencies=[Depends(limited)])
    async def ask(body: AskRequest):
        events = await llm.answer(body)

        async def stream():
            async for event in events:
                yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"

        # X-Accel-Buffering stops proxies from holding the answer back until it is complete.
        return StreamingResponse(stream(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"})

    @app.post("/api/tidy", dependencies=[Depends(limited)])
    async def tidy(body: TidyRequest):
        return {"text": await papers.tidy(llm, body)}

    @app.post("/api/read", dependencies=[Depends(limited)])
    async def read(body: ReadRequest):
        return {"text": await papers.read(llm, body)}

    @app.post("/api/explain", dependencies=[Depends(limited)])
    async def explain(body: ExplainRequest):
        return await papers.explain(llm, body)

    @app.post("/api/hear", dependencies=[Depends(limited)])
    async def hear(request: Request, language: Written = "English"):
        return {"text": await voice.hear(llm, await request.body(), request.headers.get("content-type", ""), language)}

    @app.get("/api/law", dependencies=[Depends(light)])
    async def acts(response: Response):
        response.headers["Cache-Control"] = PUBLIC
        return {"acts": [a.public() for a in llm.law.acts.values()]}

    @app.get("/api/law/{act}", dependencies=[Depends(light)])
    async def act(act: str, response: Response):
        found = llm.law.acts.get(act)
        if not found:
            raise not_found()
        response.headers["Cache-Control"] = PUBLIC
        rows = [{"n": s.n, "heading": s.heading, "chapter": s.chapter} for s in found.sections.values()]
        return {**found.public(), "sections": rows}

    @app.get("/api/law/{act}/{n}", dependencies=[Depends(light)])
    async def section(act: str, n: str, response: Response):
        s = llm.law.get(act, n)
        if not s:
            raise not_found()
        before, after = llm.law.neighbours(s)
        response.headers["Cache-Control"] = PUBLIC
        return {**s.public(), "source": s.act.source, "checked": s.act.checked, "previous": before, "next": after}

    # POST, so that what people search for never ends up in server logs or browser history.
    @app.post("/api/law/search", dependencies=[Depends(light)])
    async def search(body: LawSearch):
        converted, named = llm.law.references(body.query)
        words = [] if converted or named else llm.law.search(body.query, body.act)
        rows = [s for s in [*named, *words] if not body.act or s.act.id == body.act]
        return {
            "converted": converted,
            "sections": [{"act": s.act.id, "act_name": s.act.name, "act_short": s.act.short, "n": s.n, "heading": s.heading, "start": s.paras[0][:220]} for s in rows],
        }

    # Not async: FastAPI then runs it in a worker thread, so a long document does not hold up other visitors.
    @app.post("/api/export", dependencies=[Depends(light)])
    def export_file(body: ExportRequest):
        if body.format == "pdf":
            return Response(export.to_pdf(body), media_type="application/pdf")
        return Response(export.to_docx(body), media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document")

    return app


app = create_app()
