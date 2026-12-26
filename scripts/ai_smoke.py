#!/usr/bin/env python3
"""Manual AI smoke test for the configured OpenAI-compatible provider.

Not part of pytest, CI, or docs. Run manually only. Never prints secrets,
headers, the API key, or the full settings object.
"""

import re
import sys
import time
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings  # noqa: E402
from app.services.ai_provider import AIProviderError, get_ai_provider  # noqa: E402

SYSTEM_PROMPT = "You are a concise assistant."
USER_PROMPT = "Reply with one short friendly sentence."
_STATUS_RE = re.compile(r"\((\d{3})\)")


def _missing_names() -> list[str]:
    """Return the names of required AI settings that are unset, never their values."""
    missing: list[str] = []
    if settings.AI_PROVIDER != "openai_compatible":
        missing.append("AI_PROVIDER(openai_compatible)")
    if not settings.AI_BASE_URL:
        missing.append("AI_BASE_URL")
    if settings.AI_API_KEY is None or not settings.AI_API_KEY.get_secret_value().strip():
        missing.append("AI_API_KEY")
    if not settings.AI_MODEL:
        missing.append("AI_MODEL")
    return missing


def main() -> int:
    """Run one guarded completion and print a single safe status line."""
    missing = _missing_names()
    if missing:
        print("FAILED missing: " + ", ".join(missing))
        return 1

    started = time.monotonic()
    try:
        reply = get_ai_provider(settings).complete(
            SYSTEM_PROMPT, USER_PROMPT, settings.AI_MAX_OUTPUT_TOKENS
        )
    except AIProviderError as exc:
        latency_ms = int((time.monotonic() - started) * 1000)
        match = _STATUS_RE.search(str(exc))
        status = match.group(1) if match else "n/a"
        print(f"FAILED {type(exc).__name__} status={status} latency_ms={latency_ms}")
        return 1

    latency_ms = int((time.monotonic() - started) * 1000)
    print(f"OK latency_ms={latency_ms} reply={reply}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
