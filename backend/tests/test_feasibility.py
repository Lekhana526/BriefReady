from feasibility import build_feasibility
from schemas import Requirement, Evidence, ClarificationUpdate


def test_missing_information():
    report = build_feasibility([])
    assert report.requested_features == 0
    assert any(c.category == "Timeline" for c in report.concerns)
    assert any(c.category == "Resources" for c in report.concerns)


def test_technical_complexity():
    quote = "Support online payments"
    r = Requirement(
        id="r1", category="Feature", description=quote,
        status="Confirmed",
        evidence=Evidence(quote=quote, start=0, end=len(quote)),
    )
    report = build_feasibility([r])
    assert report.confirmed_features == 1
    assert any(c.category == "Technical complexity"
               and c.evidence == quote for c in report.concerns)


def test_deadline_resolution():
    r = Requirement(
        id="r2", category="Deadline", description="Launch date",
        status="Missing",
    )
    before = build_feasibility([r])
    assert before.unresolved_requirements == 1

    quote = "Launch on 15 January 2027"
    r.status = "Confirmed"
    r.description = quote
    r.evidence = Evidence(quote=quote, start=0, end=len(quote))
    after = build_feasibility([r])
    assert after.unresolved_requirements == 0
    assert not any("No verified deadline" in c.message
                   for c in after.concerns)


def test_reply_conflict():
    update = ClarificationUpdate(
        requirement_id="r1", answer="No payments",
        status="Conflict", reason="Conflicts with payment feature",
    )
    report = build_feasibility([], [update])
    assert report.status == "Needs clarification"
    assert any(c.category == "Conflict" for c in report.concerns)