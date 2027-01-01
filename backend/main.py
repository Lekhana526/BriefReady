import os
from fastapi import FastAPI, HTTPException,UploadFile,File
from fastapi.middleware.cors import CORSMiddleware
from schemas import (
    AnalyzeRequest,
    AnalysisResponse,
    ClarifyRequest,
    ClarifyResponse,
    ScopeCheckRequest,
    ScopeCheckResponse,
    DependencyRequest,
    DependencyNode,
    DependencyEdge,
    DependencyResponse,
    FileExtractResponse,
)
from llm_service import (
    extract_requirements,
    check_scope_change,
    map_dependencies,
)
from validators import validate_requirements
from brief_generator import build_brief, build_checklist, build_questions
from gap_detection import add_project_gaps
from clarification import process_clarification
from security import limit_requests
from feasibility import build_feasibility
from file_extractor import extract_text_from_bytes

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

@app.post("/extract-file", response_model=FileExtractResponse)
async def extract_file(file: UploadFile = File(...)):
    try:
        content = await file.read()
        text = extract_text_from_bytes(file.filename or "upload.txt", content)
        return FileExtractResponse(
            filename=file.filename or "upload.txt",
            text=text,
            char_count=len(text),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except Exception as exc:
        print("File extract error:", type(exc).__name__)
        raise HTTPException(
            status_code=400,
            detail="Could not read this file. Please upload a valid .txt, .pdf, or .docx file."
        ) from None
        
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
            questions=build_questions(validated, candidates),
            feasibility=build_feasibility(validated)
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


@app.post("/scope-check", response_model=ScopeCheckResponse)
def scope_check(data: ScopeCheckRequest):
    try:
        ai_result = check_scope_change(data.previous, data.new_request)
        valid_ids = {r.id for r in data.previous.requirements}
        cleaned_items = []
        for item in ai_result.items:
            matched_id = (
                item.matched_requirement_id
                if item.matched_requirement_id in valid_ids
                else None
            )
            cleaned_items.append(
                item.model_copy(update={"matched_requirement_id": matched_id})
            )
        return ScopeCheckResponse(
            original_brief=data.previous.brief,
            new_request=data.new_request,
            summary=ai_result.summary,
            items=cleaned_items,
        )
    except Exception as exc:
        print("Scope check error:", type(exc).__name__)
        raise HTTPException(
            status_code=502,
            detail="Scope check failed. Please try again."
        ) from None


@app.post("/dependencies", response_model=DependencyResponse)
def dependencies(data: DependencyRequest):
    try:
        ai_map = map_dependencies(data.analysis)
        req_by_id = {r.id: r for r in data.analysis.requirements}

        nodes = [
            DependencyNode(
                id=r.id,
                label=r.description,
                status=r.status,
                category=r.category,
            )
            for r in data.analysis.requirements
        ]

        edges = []
        seen = set()
        for dep in ai_map.dependencies:
            if (
                dep.requirement_id not in req_by_id
                or dep.depends_on_id not in req_by_id
                or dep.requirement_id == dep.depends_on_id
            ):
                continue
            pair = (dep.requirement_id, dep.depends_on_id)
            if pair in seen:
                continue
            seen.add(pair)
            edges.append(
                DependencyEdge(
                    id=f"{dep.requirement_id}->{dep.depends_on_id}",
                    requirement_id=dep.requirement_id,
                    requirement_label=req_by_id[dep.requirement_id].description,
                    depends_on_id=dep.depends_on_id,
                    depends_on_label=req_by_id[dep.depends_on_id].description,
                    relationship=dep.relationship,
                    reason=dep.reason,
                )
            )

        order = [rid for rid in ai_map.build_order if rid in req_by_id]
        for r in data.analysis.requirements:
            if r.id not in order:
                order.append(r.id)

        return DependencyResponse(
            summary=ai_map.summary,
            nodes=nodes,
            edges=edges,
            build_order=order,
        )
    except Exception as exc:
        print("Dependency mapping error:", type(exc).__name__)
        raise HTTPException(
            status_code=502,
            detail="Dependency mapping failed. Please try again."
        ) from None

from pathlib import Path
from fastapi.staticfiles import StaticFiles

frontend_dist = Path(__file__).resolve().parent.parent / "frontend" / "dist"

if frontend_dist.is_dir():
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")