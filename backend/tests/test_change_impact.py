from change_impact import build_change_impacts
from schemas import Requirement, ClarificationUpdate


REQUIREMENTS = [
    Requirement(id="r1", category="Constraint",
                description="Photo visibility", status="Unclear"),
    Requirement(id="r2", category="Feature",
                description="Public photo gallery", status="Confirmed"),
    Requirement(id="r3", category="Feature",
                description="Student user accounts", status="Missing"),
    Requirement(id="r4", category="Deadline",
                description="Launch on 15 January", status="Confirmed"),
]


def test_access_change():
    update = ClarificationUpdate(
        requirement_id="r1",
        answer="Only logged-in students may view photos",
        status="Updated", reason="Verified client reply",
    )
    result = build_change_impacts(REQUIREMENTS, [update])
    assert len(result) == 1
    ids = {r.id for r in result[0].affected_requirements}
    assert ids == {"r2", "r3"}
    assert "Access and permissions" in result[0].topics
    assert REQUIREMENTS[1].status == "Confirmed"


def test_conflict_is_not_applied():
    update = ClarificationUpdate(
        requirement_id="r2", answer="Public viewing is not allowed",
        status="Conflict", reason="Conflicting access rule",
    )
    result = build_change_impacts(REQUIREMENTS, [update])
    assert result[0].change_status == "Conflict"
    assert REQUIREMENTS[1].description == "Public photo gallery"


def test_unrelated_reply():
    update = ClarificationUpdate(
        answer="Thank you", status="Unresolved", reason="No answer",
    )
    assert build_change_impacts(
        REQUIREMENTS, [update], "Thank you"
    ) == []