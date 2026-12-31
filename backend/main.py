import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from schemas import AnalyzeRequest, AnalysisResponse
from llm_service import extract_requirements
from validators import validate_requirements
from brief_generator import build_brief, build_checklist, build_questions
from gap_detection import add_project_gaps
from schemas import ClarifyRequest, ClarifyResponse
from clarification import process_clarification
from security import limit_requests

app = FastAPI(title="BriefReady API")
app.middleware("http")(limit_requests)

origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
if os.getenv("FRONTEND_URL"):
    origins.append(os.getenv("FRONTEND_URL"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"]
)

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.post("/analyze", response_model=AnalysisResponse)
def analyze(data: AnalyzeRequest):
    try:
        raw = extract_requirements(data.request)
        candidates = add_project_gaps(raw.project_type, data.request, raw.requirements)
        validated = validate_requirements(data.request, candidates)
        return AnalysisResponse(
            original_request=data.request,
            project_type=raw.project_type,
            requirements=validated,
            brief=build_brief(validated),
            checklist=build_checklist(validated),
            questions=build_questions(validated, candidates)
        )
    except Exception as exc:
        print("Analysis error:", type(exc).__name__)
        raise HTTPException(
            status_code=502,
            detail="Analysis failed. Please try again."
        ) from None
    
@app.post("/clarify", response_model=ClarifyResponse)
def clarify(data: ClarifyRequest):
    try:
        return process_clarification(data)
    except Exception as exc:
        print("Clarification error:", type(exc).__name__)
        raise HTTPException(
            status_code=502,
            detail="Clarification failed. Please try again."
        ) from None

from pathlib import Path
from fastapi.staticfiles import StaticFiles

frontend_dist = Path(__file__).resolve().parent.parent / "frontend" / "dist"

if frontend_dist.is_dir():
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")