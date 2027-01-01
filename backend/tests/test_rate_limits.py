import pytest
from fastapi.testclient import TestClient

import main
import security

client = TestClient(main.app)


@pytest.fixture(autouse=True)
def isolated_limit(monkeypatch):
    security.history.clear()
    monkeypatch.setattr(security, "MAX_REQUESTS", 2)
    yield
    security.history.clear()


@pytest.mark.parametrize(
    "path", ["/analyze", "/clarify", "/scope-check", "/dependencies"]
)
def test_each_ai_endpoint_is_rate_limited(path):
    for _ in range(2):
        assert client.post(path, json={}).status_code == 422
    response = client.post(path, json={})
    assert response.status_code == 429
    assert response.headers["Retry-After"] == "60"
    assert client.get("/health").status_code == 200


def test_ai_endpoints_share_the_same_request_budget():
    assert client.post("/analyze", json={}).status_code == 422
    assert client.post("/clarify", json={}).status_code == 422
    assert client.post("/scope-check", json={}).status_code == 429
    assert client.post("/dependencies", json={}).status_code == 429