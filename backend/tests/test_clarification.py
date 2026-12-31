import clarification
from schemas import (
    AnalysisResponse, Requirement, Question, Choice,
    ClarifyRequest, ReplyAnalysis, ReplyAssessment
)


def test_stable_question_numbers(monkeypatch):
    previous = AnalysisResponse(
        original_request="Build a portal",
        project_type="event_portal",
        requirements=[
            Requirement(id=f"r{i}", category="Constraint",
                        description=f"Field {i}", status="Missing")
            for i in range(1, 4)
        ],
        brief="Original draft", checklist=[],
        questions=[
            Question(id=f"q-r{i}", number=i, requirement_id=f"r{i}",
                     question=f"Question {i}", priority=1,
                     choices=[Choice(label="B", text="Volunteers"),
                              Choice(label="C", text="Students")])
            for i in range(1, 4)
        ]
    )

    def mock_assessment(previous, reply, mapped_answers=None):
        return ReplyAnalysis(assessments=[
            ReplyAssessment(question_id=a["question_id"], quote=a["quote"],
                            decision="Answered", reason="Explicit choice")
            for a in mapped_answers
        ])

    monkeypatch.setattr(clarification, "assess_reply", mock_assessment)

    first = clarification.process_clarification(
        ClarifyRequest(previous=previous, reply="1B"))
    assert first.previous_brief == "Original draft"
    assert [q.number for q in first.analysis.questions] == [2, 3]

    second = clarification.process_clarification(
        ClarifyRequest(previous=first.analysis, reply="2C"))
    assert second.analysis.requirements[1].status == "Confirmed"
    assert second.analysis.requirements[2].status == "Missing"
    
def test_conflict_targets_confirmed_requirement(monkeypatch):
    from schemas import ReplyConflict

    previous = AnalysisResponse(
        original_request="Students should upload photos.",
        project_type="event_portal",
        requirements=[
            Requirement(id="r1", category="Feature",
                        description="Students upload photos",
                        status="Confirmed"),
            Requirement(id="r2", category="Constraint",
                        description="Phone number privacy",
                        status="Unclear")
        ],
        brief="Original brief", checklist=[],
        questions=[Question(id="q-r2", requirement_id="r2",
                            number=1, question="How to protect phone numbers?",
                            priority=1)]
    )
    reply = "Students must not upload photos."
    monkeypatch.setattr(clarification, "assess_reply", lambda *args: ReplyAnalysis(
        assessments=[ReplyAssessment(question_id="q-r2", quote=reply,
                                     decision="Conflict", reason="Contradiction")],
        conflicts=[ReplyConflict(requirement_id="r1", quote=reply,
                                 reason="Contradicts photo upload")]
    ))
    result = clarification.process_clarification(
        ClarifyRequest(previous=previous, reply=reply)
    )
    assert len(result.updates) == 1
    assert result.updates[0].status == "Conflict"
    assert result.updates[0].requirement_id == "r1"
    assert result.analysis.requirements[0].status == "Confirmed"