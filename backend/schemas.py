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

class FeasibilityConcern(BaseModel):
    category: str
    message: str
    recommendation: str
    requirement_id: str | None = None
    evidence: str | None = None


class FeasibilityReport(BaseModel):
    status: str
    requested_features: int
    confirmed_features: int
    unresolved_requirements: int
    concerns: list[FeasibilityConcern]
    disclaimer: str
    
class AnalysisResponse(BaseModel):
    original_request: str
    project_type: str
    requirements: list[Requirement]
    brief: str
    checklist: list[ChecklistItem]
    questions: list[Question]
    feasibility: FeasibilityReport | None = None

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

class AffectedRequirement(BaseModel):
    id: str
    description: str
    status: str


class ChangeImpact(BaseModel):
    requirement_id: str | None = None
    change: str
    change_status: Literal["Updated", "Conflict", "Unresolved"]
    topics: list[str]
    affected_requirements: list[AffectedRequirement]
    potential_impacts: list[str]
    recommendation: str
    
class ClarifyResponse(BaseModel):
    analysis: AnalysisResponse
    reply: str
    previous_brief: str
    updates: list[ClarificationUpdate]
    impacts: list[ChangeImpact] = Field(default_factory=list)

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


class ScopeCheckRequest(BaseModel):
    previous: AnalysisResponse
    new_request: str = Field(min_length=1, max_length=12000)

    @field_validator("new_request")
    @classmethod
    def new_request_not_blank(cls, value):
        if not value.strip():
            raise ValueError("Please enter the client's new request")
        return value


class ScopeItem(BaseModel):
    title: str
    classification: Literal[
        "Already included", "Modification", "New requirement"
    ]
    matched_requirement_id: str | None = None
    comparison: str
    recommendation: str
    quote: str = ""


class AIScopeCheck(BaseModel):
    summary: str
    items: list[ScopeItem] = Field(default_factory=list)


class ScopeCheckResponse(BaseModel):
    original_brief: str
    new_request: str
    summary: str
    items: list[ScopeItem] = Field(default_factory=list)


class DependencyRequest(BaseModel):
    analysis: AnalysisResponse


class AIDependencyEdge(BaseModel):
    requirement_id: str
    depends_on_id: str
    relationship: str
    reason: str


class AIDependencyMap(BaseModel):
    summary: str
    dependencies: list[AIDependencyEdge] = Field(default_factory=list)
    build_order: list[str] = Field(default_factory=list)


class DependencyNode(BaseModel):
    id: str
    label: str
    status: str
    category: str


class DependencyEdge(BaseModel):
    id: str
    requirement_id: str
    requirement_label: str
    depends_on_id: str
    depends_on_label: str
    relationship: str
    reason: str


class DependencyResponse(BaseModel):
    summary: str
    nodes: list[DependencyNode] = Field(default_factory=list)
    edges: list[DependencyEdge] = Field(default_factory=list)
    build_order: list[str] = Field(default_factory=list)
    
class FileExtractResponse(BaseModel):
    filename: str
    text: str
    char_count: int