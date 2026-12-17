import httpx
from .base import JobConnector, RawJob


class AdzunaConnector(JobConnector):
    name = "adzuna"

    async def fetch_jobs(
        self,
        query: str = "",
        location: str = "",
        limit: int = 20,
        **kwargs: str,
    ) -> list[RawJob]:
        app_id = kwargs.get("app_id", "").strip()
        app_key = kwargs.get("app_key", "").strip()
        country = kwargs.get("country", "es").strip() or "es"
        max_days_old = kwargs.get("max_days_old", "14").strip() or "14"

        if not app_id or not app_key:
            raise ValueError("Faltan ADZUNA_APP_ID o ADZUNA_APP_KEY.")

        url = f"https://api.adzuna.com/v1/api/jobs/{country}/search/1"
        params: dict[str, str | int] = {
            "app_id": app_id,
            "app_key": app_key,
            "results_per_page": min(limit, 50),
            "max_days_old": max_days_old,
            "content-type": "application/json",
        }
        if query:
            params["what"] = query
        if location:
            params["where"] = location

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()

        jobs: list[RawJob] = []
        for item in data.get("results", []):
            sal_min = item.get("salary_min")
            sal_max = item.get("salary_max")
            salary = ""
            if sal_min and sal_max:
                salary = f"{int(sal_min):,}€ - {int(sal_max):,}€".replace(",", ".")
            elif sal_min:
                salary = f"Desde {int(sal_min):,}€".replace(",", ".")

            jobs.append(
                RawJob(
                    external_id=str(item.get("id", item.get("redirect_url", ""))),
                    source=self.name,
                    title=item.get("title", "Sin título").strip(),
                    company=item.get("company", {}).get("display_name", "Empresa confidencial"),
                    location=item.get("location", {}).get("display_name", location or "España"),
                    salary=salary,
                    description=item.get("description", "").strip(),
                    url=item.get("redirect_url", ""),
                    published_at=item.get("created", ""),
                )
            )
        return jobs
