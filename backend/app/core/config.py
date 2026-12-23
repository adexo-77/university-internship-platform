"""Application configuration module using pydantic-settings."""

import sys
from pathlib import Path
from typing import Literal

from pydantic import SecretStr, ValidationError, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Determine repository root directory dynamically (backend/app/core -> project root)
PROJECT_ROOT = Path(__file__).resolve().parents[3]
ENV_PATH = PROJECT_ROOT / ".env"

DEMO_ACCOUNT_EMAILS: frozenset[str] = frozenset(
    {
        "mulugeta.assefa@example.com",
        "selamawit.tadesse@example.com",
        "tadesse.bekele@example.com",
        "hana.worku@example.com",
        "abel.tesfaye@example.com",
        "meron.girma@example.com",
        "dawit.lemma@example.com",
        "yohannes.haile@example.com",
        "rahel.desta@example.com",
        "eyob.kassa@example.com",
    }
)


class Settings(BaseSettings):
    """Application settings loaded strictly from environment variables or .env."""

    ENVIRONMENT: str = "development"
    PORT: int = 8001
    DATABASE_URL: str
    TEST_DATABASE_URL: str | None = None
    CORS_ORIGINS: list[str] = ["http://localhost:5173", "http://localhost:3000"]
    COOKIE_SECURE: bool | None = None
    TRUSTED_PROXY: bool = False
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_LOGIN_FAIL_LIMIT: int = 5
    RATE_LIMIT_LOGIN_FAIL_WINDOW: int = 900
    RATE_LIMIT_LOGIN_IP_LIMIT: int = 20
    RATE_LIMIT_LOGIN_IP_WINDOW: int = 900
    RATE_LIMIT_REGISTER_LIMIT: int = 10
    RATE_LIMIT_REGISTER_WINDOW: int = 3600
    RATE_LIMIT_CHANGE_PASSWORD_LIMIT: int = 5
    RATE_LIMIT_CHANGE_PASSWORD_WINDOW: int = 900
    DEMO_PUBLIC_MODE: bool = False

    # AI Foundation (off by default)
    AI_ENABLED: bool = False
    AI_PROVIDER: Literal["openai_compatible", "mock"] = "mock"
    AI_BASE_URL: str | None = None
    AI_API_KEY: SecretStr | None = None
    AI_MODEL: str | None = None
    AI_TIMEOUT_SECONDS: int = 10
    AI_MAX_OUTPUT_TOKENS: int = 1500
    AI_DAILY_LIMIT_PER_USER: int = 10
    AI_DAILY_LIMIT_GLOBAL: int = 200
    AI_CACHE_TTL_SECONDS: int = 3600

    @model_validator(mode="after")
    def validate_production_settings(self) -> "Settings":
        """Default COOKIE_SECURE and validate production constraints."""
        if self.COOKIE_SECURE is None:
            self.COOKIE_SECURE = self.ENVIRONMENT == "production"
        if self.ENVIRONMENT == "production":
            if not self.COOKIE_SECURE:
                raise ValueError(
                    "Production configuration error: COOKIE_SECURE must be True "
                    "when ENVIRONMENT=production."
                )
            for origin in self.CORS_ORIGINS:
                if "localhost" in origin.lower() or "127.0.0.1" in origin:
                    raise ValueError(
                        "Production configuration error: CORS_ORIGINS cannot contain "
                        f"localhost or 127.0.0.1 in production (found '{origin}')."
                    )
        return self

    model_config = SettingsConfigDict(
        env_file=str(ENV_PATH) if ENV_PATH.exists() else None,
        env_file_encoding="utf-8",
        extra="ignore",
    )


def validate_production_configuration(cfg: Settings) -> None:
    """Validate production security requirements at application startup."""
    if cfg.ENVIRONMENT == "production":
        if not cfg.COOKIE_SECURE:
            raise RuntimeError(
                "Production startup failed: COOKIE_SECURE must be True when ENVIRONMENT=production."
            )
        for origin in cfg.CORS_ORIGINS:
            if "localhost" in origin.lower() or "127.0.0.1" in origin:
                raise RuntimeError(
                    "Production startup failed: CORS_ORIGINS cannot contain localhost "
                    f"or 127.0.0.1 in production (found '{origin}')."
                )


def load_settings(env_file_path: Path | str | None = None) -> Settings:
    """Load settings from environment or .env, failing with a clear message if missing."""
    try:
        if env_file_path is not None:
            resolved_path = Path(env_file_path)
            return Settings(_env_file=str(resolved_path) if resolved_path.exists() else None)
        return Settings()
    except ValidationError as exc:
        missing_fields = [
            str(err["loc"][0]) for err in exc.errors() if err.get("type") == "missing"
        ]
        if missing_fields:
            missing_str = ", ".join(missing_fields)
            error_msg = (
                f"\n{'=' * 78}\n"
                f"[FATAL CONFIGURATION ERROR] Missing required setting(s): {missing_str}\n"
                "Please copy '.env.example' to '.env' at the project root and configure settings:\n"
                "  PowerShell: Copy-Item .env.example .env\n"
                "  Bash:       cp .env.example .env\n"
                f"{'=' * 78}\n"
            )
            sys.stderr.write(error_msg)
            raise RuntimeError(
                f"Missing required environment variable(s): {missing_str}. "
                "Please copy '.env.example' to '.env' at the project root."
            ) from exc

        err_msg = exc.errors()[0]["msg"] if exc.errors() else str(exc)
        raise RuntimeError(f"[FATAL CONFIGURATION ERROR] {err_msg}") from exc


settings = load_settings()
