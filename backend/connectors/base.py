from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class RawJob:
    external_id: str
    source: str
    title: str
    company: str
    location: str
    salary: str
    description: str
    url: str
    published_at: str = ""


class JobConnector(ABC):
    name: str

    @abstractmethod
    async def fetch_jobs(
        self,
        query: str = "",
        location: str = "",
        limit: int = 20,
        **kwargs: str,
    ) -> list[RawJob]:
        """Fetch job listings from the external source."""
