# BriefReady

**Turn an unclear client request into a structured, evidence-backed project brief before work begins.**

BriefReady is an AI-assisted requirements review tool for freelancers, small development teams, project managers and digital agencies. It separates what the client actually said from what still needs to be decided, then helps the team review feasibility, dependencies and changes to scope.

Built during the **MeetAndHack Hackathon — Round 2 (Final)** by Team **AI Agents**, IIITDM Kancheepuram.

- Live application: https://briefready-1-fm9p.onrender.com/
- API documentation: https://briefready-1-fm9p.onrender.com/docs
- Repository: https://github.com/Lekhana526/BriefReady

The live application is open without signing in. Render may take a short time to start after an idle period.

## Screenshots

These screenshots were captured from the live deployment on 1 January 2027, using a fictional college lost-and-found portal request.

| Analysis results | Editable brief and checklist | Clarification and conflicts |
| --- | --- | --- |
| [![Analysis results: confirmed, unclear and missing](docs/screenshots/analysis.jpg)](docs/screenshots/analysis.jpg) | [![Editable brief and completed checklist item](docs/screenshots/editable-brief.jpg)](docs/screenshots/editable-brief.jpg) | [![Clarification: updated deadline and access conflict](docs/screenshots/clarification.jpg)](docs/screenshots/clarification.jpg) |

Click a screenshot to view it at full size.

## Completed features

### Core workflow

1. Paste a client request, or upload a .txt, .md, .csv, .pdf or .docx file, and review the text before analysis.
2. Extract deliverables, features, constraints, dates and responsibilities using AI.
3. Classify requirements as Confirmed, Unclear or Missing, with exact evidence where available.
4. Flag vague wording and unanswered decisions.
5. Generate an editable project brief and deliverables checklist.
6. Generate prioritised, copyable clarification questions.
7. Project-aware gap detection using templates for event portals, lost-and-found portals, e-commerce and bookings, with a general fallback.
8. Clarification loop supporting numbered choices (for example, 1B and 2C) and custom replies; updates relevant fields and flags conflicts for review.
9. Click-to-highlight evidence navigation using validated source offsets.

### Additional features implemented during the build

10. **Project Feasibility Checker:** Highlights timeline concerns, unclear scope, potential technical complexity, dependencies and missing information. It does not estimate an exact completion time.
11. **Change Impact Analysis:** Suggests related requirements and consequences to review when a client changes a requirement; does not automatically apply changes to other requirements.
12. **Scope Change Detection:** Compares later requests with the current project scope to identify already included, modified or new requirements. Helps users recognise potential scope creep.
13. **Requirement Dependency Mapper:** Displays a visual relationship graph and suggested decision/build order.

The user remains responsible for reviewing and agreeing the final scope with the client.

## Technology stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Frontend | React 18, JavaScript, Tailwind CSS, Vite | Interactive analysis, editing, evidence highlighting and reports |
| Backend | Python, FastAPI, Uvicorn | REST APIs, input validation, orchestration and report generation |
| AI | Google Gemini API, `google-genai` SDK; configured model `gemini-3.5-flash-lite` | Structured requirement extraction, reply assessment, scope comparison and dependency mapping |
| Validation | Pydantic, Python rules and regular expressions | JSON schema, exact quote checks, source offsets and ambiguity flags |
| Testing | pytest, FastAPI TestClient / HTTPX, manual browser checks | Validate rules, APIs, clarification behavior and the live workflow |
| Deployment | Render, GitHub | Single public web service serving the React build and FastAPI backend |
| File extraction | pypdf, python-docx | Read text from PDF and Word uploads |

No user accounts or database are required. The only external AI integration is Gemini. The frontend keeps draft edits and reply history in session memory.

## Architecture

```mermaid
flowchart TD
    A[React frontend: pasted request / reply] --> B[FastAPI endpoints]
    B --> C[Pydantic request validation]
    C --> D[Gemini structured JSON response]
    D --> E[Python evidence and requirement checks]
    E --> F[Project-specific gap rules]
    F --> G[Brief, checklist and questions]
    G --> H[Editable React results]
    H --> I[Clarification or scope comparison]
    I --> B
    E --> J[Rule-based feasibility and change impact]
    D --> K[Suggested scope classifications and dependency graph]
    J --> H
    K --> H
```

The backend verifies that evidence quotes actually occur in the supplied text; it calculates offsets compatible with JavaScript strings, including emoji. A valid quote does not prove that the model interpreted it correctly, so uncertainty, negation and conflicts are flagged for review. Missing decisions are never treated as automatically agreed requirements.

## Run locally

### Prerequisites

- Git
- Python 3.13 (the version used during development)
- Node.js and npm (a supported Node.js release)
- A Google Gemini API key with access to the configured model

### 1. Clone the repository

```bash
git clone https://github.com/Lekhana526/BriefReady.git
cd BriefReady
```

### 2. Start the backend

Windows PowerShell:

```powershell
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

macOS / Linux:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
```

Open `backend/.env` and set the following values. Replace the placeholder with your own API key; never commit this file.

```env
GEMINI_API_KEY=your_own_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
FRONTEND_URL=http://localhost:5173
```

Run the server:

```powershell
# Windows PowerShell
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

```bash
# macOS / Linux (with virtual environment activated)
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Verify the backend at http://127.0.0.1:8000/health and view the interactive API documentation at http://127.0.0.1:8000/docs.

### 3. Start the frontend

Open a second terminal at the repository root:

```bash
cd frontend
npm ci
```

Create `frontend/.env.local` with:

```env
VITE_API_URL=http://127.0.0.1:8000
```

Start Vite:

```bash
npm run dev
```

On Windows PowerShell, use `npm.cmd ci` and `npm.cmd run dev` if PowerShell blocks the npm script. Open the URL Vite prints (normally http://localhost:5173). Keep the backend terminal running.

The explicit API URL is important: without it, the frontend falls back to an older deployment URL. Always set it explicitly for local or production analysis.

**Optional demo mode (no Gemini key):** set `VITE_API_URL=demo` in `frontend/.env.local`, restart Vite, and select **Try Sample**. It uses built-in sample/mock data and only accepts that sample for analysis; it does not analyse arbitrary client requests or prove that the live AI integration works. Restore `VITE_API_URL=http://127.0.0.1:8000` and restart to use the local backend.

### Production build and deployment

The live version is a single Render web service connected to the repository's `main` branch. Keep the service root directory at the repository root.

Build command:

```bash
npm ci --include=dev --prefix frontend && npm run build --prefix frontend && pip install -r backend/requirements.txt
```

Start command:

```bash
cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT
```

Set the Gemini key and model in the Render environment. Set `VITE_API_URL` to the deployed service's own HTTPS URL before building the frontend. FastAPI serves the compiled `frontend/dist` files when present. Rebuild whenever a Vite environment variable changes.

## REST API

| Method | Endpoint | Request / response |
| --- | --- | --- |
| GET | `/health` | Service health |
| POST | `/analyze` | `{"request":"client request"}` → structured analysis, brief, checklist, questions and feasibility |
| POST | `/clarify` | `{"previous": analysis, "reply":"client reply"}` → updated analysis, conflict/update records, change impacts |
| POST | `/scope-check` | `{"previous": analysis, "new_request":"later client message"}` → scope comparison items |
| POST | `/dependencies` | `{"analysis": analysis}` → dependency nodes, edges and build order |
| POST | /extract-file | Uploaded file → extracted text; empty files are rejected |
Here, `analysis` is the complete raw AnalysisResponse returned by `/analyze` or the updated analysis returned by `/clarify`, not a display-formatted project summary.

### Fresh-clone setup verification (1 January 2027)

A new checkout was installed and tested in an independent Linux environment using Python 3.13.5, Node.js 24.24.0 and npm 11.21.3. Backend dependencies installed, `npm ci` succeeded, the Vite production build succeeded, and the local FastAPI server, health check, API documentation, Vite dev server and combined build all returned HTTP 200.

The cloud environment required a writable npm cache and an alternative Python virtual-environment bootstrap; the project dependencies and source were unchanged for the baseline check. The local Gemini workflow was not exercised without a private key. The actual AI workflow was checked separately against the public Render deployment. A repeat from a teammate's fresh Windows clone is recommended before submission.

[Fresh-clone verification and test output](docs/testing/fresh-clone-verification.txt).


## Roadmap

The completed version focuses on the end-to-end requirements review workflow. Our next steps build on the existing implementation rather than adding unrelated features.

| Priority | Next step | Completion criteria |
| --- | --- | --- |
| 1: Accuracy | Improve gap deduplication and separate agreed requirements from undecided context in scope checks | A confirmed decision is not repeated as Missing; optional scope is never reported as already agreed |
| 2: Reliability | Expand regression tests for scope checks and dependency mapping; validate graph cycles and strengthen quota protection if scaling beyond one instance | Targeted regression cases pass; invalid dependency graphs are flagged and rate limits remain effective across workers |
| 3: Review workflow | Retain unresolved conflicts across later replies and distinguish user edits from client-confirmed changes | Pending conflicts remain visible until explicitly reviewed |
| 4: Usability | Add optional brief PDF export and better version history after the reliability work | Users can export or revisit a reviewed brief without losing context |

Longer-term possibilities such as multi-user collaboration or consent-based integrations require privacy and user feedback first. We have not implemented those in the hackathon version.

## Project structure

BriefReady/
├── README.md
├── docs/
│   ├── screenshots/
│   └── testing/
├── backend/
│   ├── main.py
│   ├── schemas.py
│   ├── config.py
│   ├── llm_service.py
│   ├── prompts.py
│   ├── validators.py
│   ├── gap_detection.py
│   ├── brief_generator.py
│   ├── clarification.py
│   ├── feasibility.py
│   ├── change_impact.py
│   ├── file_extractor.py
│   ├── security.py
│   ├── requirements.txt
│   ├── .env.example
│   ├── test_validators.py
│   └── tests/
│       ├── test_api.py
│       ├── test_clarification.py
│       └── test_rate_limits.py
└── frontend/
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── vite.config.js
    ├── README.md
    ├── .env.example
    ├── .gitignore
    └── src/
        ├── App.jsx
        ├── DependencyGraph.jsx
        ├── FeasibilityPanel.jsx
        ├── Icons.jsx
        ├── Source.jsx
        ├── api.js
        ├── index.css
        ├── main.jsx
        └── mock.js

## Team and contributions

**Team AI Agents — IIITDM Kancheepuram**

- **Chinnamalreddy Lekhana:** Research, frontend/UI/UX, editable brief, evidence navigation, clarification and reporting interfaces, deployment.
- **Adru Dedeepya:** Research, backend/API development, LLM integration, requirement and evidence validation, project-aware gaps, reply processing, feasibility and change-impact logic.
- **Both:** Shared research, testing, bug fixes, integration and final documentation.

Significant AI assistance: Google Gemini is the runtime model; ChatGPT was used for development guidance, troubleshooting and documentation assistance. The team implemented, integrated, tested and deployed the project.
