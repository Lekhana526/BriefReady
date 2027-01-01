from fastapi.testclient import TestClient
import main
from schemas import (
    AIAnalysis,
    CandidateRequirement,
    AIScopeCheck,
    ScopeItem,
    AIDependencyMap,
    AIDependencyEdge,
)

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


def _sample_analysis():
    return {
        "original_request": "Build a college lost-and-found portal. Volunteers should approve claims.",
        "project_type": "event_portal",
        "requirements": [
            {
                "id": "r1",
                "category": "deliverables",
                "description": "College lost-and-found portal",
                "status": "Confirmed",
                "evidence": {"quote": "Build a college lost-and-found portal.", "start": 0, "end": 39, "source": "original", "source_text": None},
                "review_required": False,
                "reason": ""
            },
            {
                "id": "r2",
                "category": "features",
                "description": "Approve claims by volunteers",
                "status": "Confirmed",
                "evidence": {"quote": "Volunteers should approve claims.", "start": 40, "end": 73, "source": "original", "source_text": None},
                "review_required": False,
                "reason": ""
            },
        ],
        "brief": "PROJECT BRIEF\n\nConfirmed requirements:\n- deliverables: College lost-and-found portal",
        "checklist": [{"id": "r1", "text": "College lost-and-found portal", "checked": False}],
        "questions": [],
    }


def test_scope_check(monkeypatch):
    fake_scope = AIScopeCheck(
        summary="1 new requirement detected outside the original agreed deliverables.",
        items=[
            ScopeItem(
                title="SMS notification system",
                classification="New requirement",
                matched_requirement_id="r999",  # invalid ID should be cleaned to None
                comparison="Not present in the original agreed deliverables.",
                recommendation="Requires a separate discussion about effort, cost and deadline.",
                quote="add SMS notifications whenever someone claims an item",
            )
        ],
    )
    monkeypatch.setattr(main, "check_scope_change", lambda prev, msg: fake_scope)
    response = client.post(
        "/scope-check",
        json={
            "previous": _sample_analysis(),
            "new_request": "Can we also add SMS notifications whenever someone claims an item?",
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["items"][0]["classification"] == "New requirement"
    assert data["items"][0]["matched_requirement_id"] is None


def test_scope_check_blank():
    response = client.post(
        "/scope-check",
        json={"previous": _sample_analysis(), "new_request": "   "},
    )
    assert response.status_code == 422


def test_dependencies(monkeypatch):
    fake_map = AIDependencyMap(
        summary="Claim approval depends on the core portal.",
        dependencies=[
            AIDependencyEdge(
                requirement_id="r2",
                depends_on_id="r1",
                relationship="Requires core portal",
                reason="Claim approval needs the lost-and-found portal first.",
            ),
            AIDependencyEdge(
                requirement_id="r1",
                depends_on_id="r1",  # self-loop should be filtered out
                relationship="Invalid",
                reason="Self-dependency",
            ),
            AIDependencyEdge(
                requirement_id="r2",
                depends_on_id="r999",  # unknown ID should be filtered out
                relationship="Invalid",
                reason="Unknown target",
            ),
        ],
        build_order=["r1", "r2"],
    )
    monkeypatch.setattr(main, "map_dependencies", lambda analysis: fake_map)
    response = client.post("/dependencies", json={"analysis": _sample_analysis()})
    assert response.status_code == 200
    data = response.json()
    assert len(data["nodes"]) == 2
    assert len(data["edges"]) == 1
    assert data["edges"][0]["id"] == "r2->r1"
    assert data["edges"][0]["requirement_label"] == "Approve claims by volunteers"
    assert data["edges"][0]["depends_on_label"] == "College lost-and-found portal"
    assert data["build_order"] == ["r1", "r2"]
    
def test_extract_txt_file():
    response = client.post(
        "/extract-file",
        files={"file": ("client_request.txt", b"Build a booking site before March.", "text/plain")},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["filename"] == "client_request.txt"
    assert data["text"] == "Build a booking site before March."


def test_extract_docx_file():
    from io import BytesIO
    from docx import Document

    buf = BytesIO()
    doc = Document()
    doc.add_paragraph("Build a college fest portal.")
    doc.add_paragraph("Volunteers approve claims.")
    doc.save(buf)
    buf.seek(0)

    response = client.post(
        "/extract-file",
        files={
            "file": (
                "brief.docx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert response.status_code == 200
    assert "Build a college fest portal." in response.json()["text"]


def test_extract_unsupported_file():
    response = client.post(
        "/extract-file",
        files={"file": ("image.png", b"\x89PNG", "image/png")},
    )
    assert response.status_code == 400

def test_extract_empty_docx():
    from io import BytesIO
    from docx import Document

    buf = BytesIO()
    doc = Document()
    doc.add_paragraph("   ")
    doc.save(buf)
    buf.seek(0)

    response = client.post(
        "/extract-file",
        files={
            "file": (
                "empty.docx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert response.status_code == 400
    assert "No readable text" in response.json()["detail"]


def test_extract_empty_pdf():
    from io import BytesIO
    from pypdf import PdfWriter

    buf = BytesIO()
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.write(buf)
    buf.seek(0)

    response = client.post(
        "/extract-file",
        files={"file": ("blank.pdf", buf.getvalue(), "application/pdf")},
    )
    assert response.status_code == 400
    assert "No readable text" in response.json()["detail"]
