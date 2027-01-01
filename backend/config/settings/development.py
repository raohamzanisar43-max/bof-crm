from .base import *  # noqa: F401,F403
from .base import env

DEBUG = env.bool("DEBUG", default=True)
ALLOWED_HOSTS = ["*"]
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
TRADING_GATEWAY = env("TRADING_GATEWAY", default="trading.services.LocalLedgerGateway")
