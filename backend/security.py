from collections import deque
from time import monotonic
from fastapi import Request
from fastapi.responses import JSONResponse

history = {}
MAX_REQUESTS = 10
WINDOW = 60
AI_ENDPOINTS = {
    "/analyze", "/clarify",
    "/scope-check", "/dependencies"
}


async def limit_requests(request: Request, call_next):
    if request.method == "POST" and request.url.path in AI_ENDPOINTS:
        now = monotonic()
        for ip, times in list(history.items()):
            while times and now - times[0] >= WINDOW:
                times.popleft()
            if not times:
                del history[ip]

        ip = request.client.host if request.client else "unknown"
        times = history.setdefault(ip, deque())
        if len(times) >= MAX_REQUESTS:
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please try again shortly."},
                headers={"Retry-After": "60"}
            )
        times.append(now)

    return await call_next(request)