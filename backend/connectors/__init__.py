from .adzuna import AdzunaConnector
from .arbeitnow import ArbeitnowConnector
from .base import JobConnector, RawJob
from .remotive import RemotiveConnector

CONNECTORS: dict[str, JobConnector] = {
    "adzuna": AdzunaConnector(),
    "remotive": RemotiveConnector(),
    "arbeitnow": ArbeitnowConnector(),
}

__all__ = ["CONNECTORS", "JobConnector", "RawJob"]
