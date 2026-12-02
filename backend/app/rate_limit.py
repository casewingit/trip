"""In-memory sliding-window RPM rate limiter and per-target cooldown guard."""

from __future__ import annotations

import math
import threading
import time
from collections import deque
from dataclasses import dataclass
from typing import Callable


@dataclass(frozen=True)
class RateLimitDecision:
    allowed: bool
    retry_after: int
    remaining: int
    limit: int


class SlidingWindowRateLimiter:
    """Thread-safe sliding window (default 60s = RPM) rate limiter."""

    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self._clock = clock
        self._lock = threading.Lock()
        self._events: dict[str, deque[float]] = {}

    def allow(self, key: str, limit: int, window_sec: float = 60.0) -> RateLimitDecision:
        if limit <= 0:
            return RateLimitDecision(allowed=False, retry_after=max(1, math.ceil(window_sec)), remaining=0, limit=limit)
        now = self._clock()
        cutoff = now - window_sec
        with self._lock:
            bucket = self._events.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                retry_after = max(1, math.ceil(window_sec - (now - bucket[0])))
                return RateLimitDecision(allowed=False, retry_after=retry_after, remaining=0, limit=limit)
            bucket.append(now)
            remaining = max(0, limit - len(bucket))
            return RateLimitDecision(allowed=True, retry_after=0, remaining=remaining, limit=limit)

    def reset(self) -> None:
        with self._lock:
            self._events.clear()


class CooldownTracker:
    """Tracks minimum interval between upstream refreshes for the same target."""

    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self._clock = clock
        self._lock = threading.Lock()
        self._last_at: dict[str, float] = {}

    def check(self, key: str, cooldown_sec: float) -> tuple[bool, int]:
        if cooldown_sec <= 0:
            return True, 0
        now = self._clock()
        with self._lock:
            last = self._last_at.get(key)
            if last is not None:
                elapsed = now - last
                if elapsed < cooldown_sec:
                    return False, max(1, math.ceil(cooldown_sec - elapsed))
            return True, 0

    def mark(self, key: str) -> None:
        with self._lock:
            self._last_at[key] = self._clock()

    def reset(self) -> None:
        with self._lock:
            self._last_at.clear()
