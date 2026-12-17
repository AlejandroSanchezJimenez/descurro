import re
import httpx
from .base import JobConnector, RawJob


def _strip_html(html: str) -> str:
    text = re.sub(r"<[^>]+>", " ", html)
    return re.sub(r"\s+", " ", text).strip()


class ArbeitnowConnector(JobConnector):
    name = "arbeitnow"

    async def fetch_jobs(
        self,
        query: str = "",
        location: str = "",
        limit: int = 20,
        **kwargs: str,
    ) -> list[RawJob]:
        url = "https://www.arbeitnow.com/api/job-board-api"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            data = resp.json()

        terms = [t.strip().lower() for t in query.split() if t.strip()]
        loc_term = location.strip().lower()

        jobs: list[RawJob] = []
        for item in data.get("data", []):
            title = item.get("title", "")
            desc = _strip_html(item.get("description", ""))
            loc = item.get("location", "Europa / Remoto")
            if item.get("remote"):
                loc = f"{loc} (Remoto)" if loc else "Remoto"

            haystack = f"{title} {desc} {' '.join(item.get('tags', []))}".lower()
            if terms and not any(t in haystack for t in terms):
                continue
            if loc_term and loc_term not in loc.lower() and "remoto" not in loc_term:
                continue

            jobs.append(
                RawJob(
                    external_id=str(item.get("slug", item.get("url", ""))),
                    source=self.name,
                    title=title,
                    company=item.get("company_name", "Empresa"),
                    location=loc,
                    salary="",
                    description=desc[:2200],
                    url=item.get("url", ""),
                    published_at=str(item.get("created_at", "")),
                )
            )
            if len(jobs) >= limit:
                break
        return jobs
