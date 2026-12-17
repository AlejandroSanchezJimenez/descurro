import re
import httpx
from .base import JobConnector, RawJob


def _strip_html(html: str) -> str:
    text = re.sub(r"<[^>]+>", " ", html)
    return re.sub(r"\s+", " ", text).strip()


class RemotiveConnector(JobConnector):
    name = "remotive"

    async def fetch_jobs(
        self,
        query: str = "",
        location: str = "",
        limit: int = 20,
        **kwargs: str,
    ) -> list[RawJob]:
        url = "https://remotive.com/api/remote-jobs"
        params: dict[str, str | int] = {"limit": min(limit, 50)}
        if query:
            params["search"] = query

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()

        jobs: list[RawJob] = []
        for item in data.get("jobs", [])[:limit]:
            jobs.append(
                RawJob(
                    external_id=str(item.get("id", "")),
                    source=self.name,
                    title=item.get("title", "Sin título"),
                    company=item.get("company_name", "Empresa"),
                    location=item.get("candidate_required_location", "Remoto"),
                    salary=item.get("salary", "") or "",
                    description=_strip_html(item.get("description", ""))[:2200],
                    url=item.get("url", ""),
                    published_at=item.get("publication_date", ""),
                )
            )
        return jobs
