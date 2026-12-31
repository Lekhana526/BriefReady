from fastapi.testclient import TestClient
import main
from schemas import AIAnalysis, CandidateRequirement

client = TestClient(main.app)


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


def test_empty_request():
    response = client.post("/analyze", json={"request": "   "})
    assert response.status_code == 422


def test_analysis(monkeypatch):
    fake_ai = AIAnalysis(
        project_type="other",
        requirements=[
            CandidateRequirement(
                category="Feature", description="Upload photos",
                status="Confirmed", quote="Upload photos",
                reason="", review_required=False,
                question="", choices=[]
            ),
            CandidateRequirement(
                category="Feature", description="Payment gateway",
                status="Confirmed", quote="Payment gateway",
                reason="", review_required=False,
                question="", choices=[]
            )
        ]
    )
    monkeypatch.setattr(main, "extract_requirements", lambda _: fake_ai)
    response = client.post("/analyze", json={"request": "Upload photos"})
    assert response.status_code == 200
    data = response.json()
    assert data["requirements"][0]["status"] == "Confirmed"
    assert data["requirements"][1]["status"] == "Unclear"
    assert len(data["checklist"]) == 1
    assert data["checklist"][0]["text"] == "Upload photos"


def test_api_error(monkeypatch):
    def fail(_):
        raise RuntimeError("Simulated provider failure")

    monkeypatch.setattr(main, "extract_requirements", fail)
    response = client.post("/analyze", json={"request": "Build a portal"})
    assert response.status_code == 502
    assert "Simulated provider failure" not in response.text

def test_rate_limit(monkeypatch):
    import security
    security.history.clear()
    monkeypatch.setattr(security, "MAX_REQUESTS", 2)
    try:
        for _ in range(2):
            response = client.post("/analyze", json={"request": "   "})
            assert response.status_code == 422
        response = client.post("/analyze", json={"request": "   "})
        assert response.status_code == 429
    finally:
        security.history.clear()