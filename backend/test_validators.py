from schemas import CandidateRequirement
from validators import validate_requirements


def candidate(quote, status="Confirmed"):
    return CandidateRequirement(
        category="Feature",
        description="Photo upload",
        status=status,
        quote=quote,
        reason="",
        review_required=False,
        question="",
        choices=[]
    )


def test_real_quote():
    result = validate_requirements(
        "Upload photos", [candidate("Upload photos")]
    )[0]
    assert result.status == "Confirmed"
    assert result.evidence.quote == "Upload photos"


def test_fake_quote():
    result = validate_requirements(
        "Upload photos", [candidate("Add payment gateway")]
    )[0]
    assert result.status == "Unclear"
    assert result.evidence is None


def test_negation():
    result = validate_requirements(
        "Do not add photo upload", [candidate("photo upload")]
    )[0]
    assert result.status == "Unclear"
    assert result.review_required


def test_repeated_quote():
    result = validate_requirements(
        "Upload photos. Upload photos.", [candidate("Upload photos")]
    )[0]
    assert result.review_required
    assert result.evidence is None


def test_emoji_offset():
    result = validate_requirements(
        "🎪 Upload photos", [candidate("Upload photos")]
    )[0]
    assert result.evidence.start == 3


def test_missing():
    result = validate_requirements(
        "Upload photos", [candidate("", "Missing")]
    )[0]
    assert result.status == "Missing"
    assert result.evidence is None
    
def test_next_sentence_negation():
    result = validate_requirements(
        "Volunteers must approve claims. Do not publish phone numbers.",
        [candidate("Volunteers must approve claims.")]
    )[0]
    assert result.status == "Confirmed"
    assert not result.review_required
    