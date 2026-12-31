from typing import Literal
from pydantic import BaseModel, Field, field_validator

class AnalyzeRequest(BaseModel):
    request: str = Field(min_length=1, max_length=12000)

    @field_validator("request")
    @classmethod
    def not_blank(cls, value):
        if not value.strip():
            raise ValueError("Please enter a project request")
        return value

class Evidence(BaseModel):
    quote: str
    start: int
    end: int
    source: Literal["original", "reply"] = "original"
    source_text: str | None = None

class Requirement(BaseModel):
    id: str
    category: str
    description: str
    status: Literal["Confirmed", "Unclear", "Missing"]
    evidence: Evidence | None = None
    review_required: bool = False
    reason: str = ""

class ChecklistItem(BaseModel):
    id: str
    text: str
    checked: bool = False

class Choice(BaseModel):
    label: str
    text: str

class Question(BaseModel):
    id: str
    requirement_id: str
    question: str
    number: int = 0
    priority: Literal[1, 2, 3]
    choices: list[Choice] = Field(default_factory=list)

class AnalysisResponse(BaseModel):
    original_request: str
    project_type: str
    requirements: list[Requirement]
    brief: str
    checklist: list[ChecklistItem]
    questions: list[Question]

class CandidateRequirement(BaseModel):
    category: str
    description: str
    status: Literal["Confirmed", "Unclear", "Missing"]
    quote: str
    reason: str
    review_required: bool
    question: str
    choices: list[str]

class AIAnalysis(BaseModel):
    project_type: Literal[
        "event_portal", "ecommerce", "booking", "other"
    ]
    requirements: list[CandidateRequirement]
class ClarifyRequest(BaseModel):
    previous: AnalysisResponse
    reply: str = Field(min_length=1, max_length=12000)

    @field_validator("reply")
    @classmethod
    def not_blank(cls, value):
        if not value.strip():
            raise ValueError("Please enter a client reply")
        return value

class ClarificationUpdate(BaseModel):
    question_id: str | None = None
    requirement_id: str | None = None
    answer: str
    status: Literal["Updated", "Conflict", "Unresolved"]
    reason: str

class ClarifyResponse(BaseModel):
    analysis: AnalysisResponse
    reply: str
    previous_brief: str
    updates: list[ClarificationUpdate]

class ReplyAssessment(BaseModel):
    question_id: str
    quote: str
    decision: Literal["Answered", "Conflict", "Unclear"]
    reason: str

class ReplyConflict(BaseModel):
    requirement_id: str
    quote: str
    reason: str


class ReplyAnalysis(BaseModel):
    assessments: list[ReplyAssessment]
    conflicts: list[ReplyConflict] = Field(default_factory=list)