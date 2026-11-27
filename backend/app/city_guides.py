"""Unified Phase 3C practical travel guides for all 34 destinations."""
from __future__ import annotations

from .city_guides_asia import ASIA_GUIDES
from .city_guides_global import GLOBAL_GUIDES

CITY_GUIDES: dict[str, dict] = {**ASIA_GUIDES, **GLOBAL_GUIDES}
