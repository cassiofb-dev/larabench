import os
import random

from locust import FastHttpUser, constant, task

SCENARIO = os.getenv("SCENARIO", "hello").strip().lower()
CSV_LIMIT = int(os.getenv("CSV_LIMIT", "5000"))
COUNTRIES = ["US", "BR", "GB", "DE", "JP"]


class LarabenchUser(FastHttpUser):
    wait_time = constant(0)
    connection_timeout = 30.0
    network_timeout = 60.0

    @task
    def run_scenario(self) -> None:
        if SCENARIO == "hello":
            with self.client.get("/api/hello", name="/api/hello", catch_response=True) as resp:
                if resp.status_code != 200 or b"Hello, World!" not in resp.content:
                    resp.failure(f"status={resp.status_code}")

        elif SCENARIO == "login":
            with self.client.post(
                "/api/login",
                json={"username": "test", "password": "test"},
                name="/api/login",
                catch_response=True,
            ) as resp:
                if resp.status_code != 200 or b"token" not in resp.content:
                    resp.failure(f"status={resp.status_code}")

        elif SCENARIO == "simple":
            with self.client.get("/api/simple", name="/api/simple", catch_response=True) as resp:
                if resp.status_code != 200 or b"settlements" not in resp.content:
                    resp.failure(f"status={resp.status_code}")

        elif SCENARIO == "paginated":
            page = random.randint(1, 50)
            with self.client.get(
                f"/api/paginated?page={page}&per_page=25",
                name="/api/paginated",
                catch_response=True,
            ) as resp:
                if resp.status_code != 200 or b"has_more" not in resp.content:
                    resp.failure(f"status={resp.status_code}")

        elif SCENARIO == "complex":
            country = random.choice(COUNTRIES)
            with self.client.get(
                f"/api/complex?country={country}&status=settled&days=30",
                name="/api/complex",
                catch_response=True,
            ) as resp:
                if resp.status_code != 200 or b"top_institutions" not in resp.content:
                    resp.failure(f"status={resp.status_code}")

        elif SCENARIO == "csv":
            with self.client.get(
                f"/api/report/csv?limit={CSV_LIMIT}&country=US",
                name="/api/report/csv",
                catch_response=True,
            ) as resp:
                if resp.status_code != 200 or not resp.content.startswith(b"settlement_id,"):
                    resp.failure(f"status={resp.status_code}")

        else:
            raise ValueError(f"Unknown SCENARIO: {SCENARIO}")
