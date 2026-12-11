import time
from collections import OrderedDict, deque

from starlette.requests import Request
from starlette.responses import JSONResponse

from .errors import ServiceError, busy

MAX_BODY = 128 * 1024
MAX_IMAGE = 3 * 1024 * 1024  # one photo, already made smaller by the website
MAX_AUDIO = 3 * 1024 * 1024  # far more than the 90 seconds the website records
MAX_CLIENTS = 10_000


class RateLimiter:
    """Per-visitor and whole-service limits, kept in memory. With more than one
    server process each has its own count, so use a shared store then."""

    def __init__(self, per_minute: int, daily: int, clock=time.monotonic):
        self.per_minute, self.daily, self.clock = per_minute, daily, clock
        self.hits: OrderedDict[str, deque[float]] = OrderedDict()
        self.day_start, self.day_count = clock(), 0

    def check(self, client: str) -> None:
        now = self.clock()
        if now - self.day_start >= 86_400:
            self.day_start, self.day_count = now, 0
        if self.day_count >= self.daily:
            raise busy(int(86_400 - (now - self.day_start)))

        hits = self.hits.setdefault(client, deque())
        self.hits.move_to_end(client)
        while hits and now - hits[0] >= 60:
            hits.popleft()
        if len(hits) >= self.per_minute:
            raise busy(int(60 - (now - hits[0])) + 1)

        hits.append(now)
        self.day_count += 1
        while len(self.hits) > MAX_CLIENTS:
            self.hits.popitem(last=False)


def client_ip(request: Request, trusted_proxies: int) -> str:
    """Visitors can put anything in X-Forwarded-For; only the entries our own
    proxies appended, at the right-hand end, can be believed."""
    if trusted_proxies > 0:
        chain = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
        if len(chain) >= trusted_proxies:
            return chain[-trusted_proxies]
    return request.client.host if request.client else "unknown"


class BodyLimit:
    """Reject oversized requests before they are read into memory."""

    def __init__(self, app, limit: int = MAX_BODY, larger: dict[str, int] | None = None):
        self.app, self.default, self.larger = app, limit, larger or {}

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        limit = self.larger.get(scope["path"], self.default)
        too_big = ServiceError(413, "too_large", "That message is too long.")
        length = dict(scope["headers"]).get(b"content-length", b"0")
        if length.isdigit() and int(length) > limit:
            return await JSONResponse(too_big.body(), 413)(scope, receive, send)

        seen = 0

        async def counted():
            nonlocal seen
            message = await receive()
            seen += len(message.get("body", b""))
            if seen > limit:
                raise too_big
            return message

        await self.app(scope, counted, send)
