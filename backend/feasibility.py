import re
from schemas import FeasibilityConcern, FeasibilityReport


TECHNICAL = re.compile(
    r"\b(payment|payments|authentication|real[- ]time|"
    r"machine learning|AI|API|integration|integrations|"
    r"encryption|biometric|migration|video streaming)\b",
    re.I,
)
DEPENDENCY = re.compile(
    r"\b(third[- ]party|API|approval|credentials|"
    r"external service|payment gateway|client content)\b",
    re.I,
)


def build_feasibility(requirements, updates=None):
    concerns = []

    def add(category, message, recommendation, r=None):
        concerns.append(FeasibilityConcern(
            category=category,
            message=message,
            recommendation=recommendation,
            requirement_id=r.id if r else None,
            evidence=r.evidence.quote if r and r.evidence else None,
        ))

    def confirmed(r):
        return (r.status == "Confirmed" and r.evidence
                and not r.review_required)

    features = [r for r in requirements
                if any(k in r.category.lower()
                       for k in ("feature", "deliverable"))]
    requested = [r for r in features if r.status != "Missing"]
    unresolved = [r for r in requirements if not confirmed(r)]

    # Scope and missing information
    if not requested:
        add("Scope", "No specific deliverables identified.",
            "Confirm the expected deliverables before estimating work.")

    for r in unresolved:
        category = r.category.lower()
        if "deadline" in category or "date" in category:
            kind = "Timeline"
        elif "budget" in category or "responsib" in category:
            kind = "Resources"
        else:
            kind = "Unresolved requirement"
        add(kind, f"Needs clarification: {r.description}",
            "Resolve this decision with the client before committing.", r)

    # Deadline and resource checks
    deadlines = [r for r in requirements if confirmed(r)
                 and any(k in r.category.lower()
                         for k in ("deadline", "date", "timeline"))]
    if not deadlines:
        add("Timeline", "No verified deadline is available.",
            "Ask for a target date and whether it is negotiable.")
    else:
        for r in deadlines:
            add("Timeline", f"Review the requested schedule: {r.description}",
                "Compare the deadline with team availability and effort.", r)

    if not any(confirmed(r) and "budget" in r.category.lower()
               for r in requirements):
        add("Resources", "No verified budget is available.",
            "Confirm the budget and resource limits.")

    if not any(confirmed(r) and "responsib" in r.category.lower()
               for r in requirements):
        add("Resources", "Responsibilities are not fully established.",
            "Identify who provides content, access and approvals.")

    # Potential technical challenges and dependencies
    for r in requirements:
        if not confirmed(r):
            continue
        if TECHNICAL.search(r.description):
            add("Technical complexity",
                f"Potential technical work to review: {r.description}",
                "Check the required skills, implementation and testing.", r)
        if DEPENDENCY.search(r.description):
            add("Dependency",
                f"Potential dependency to review: {r.description}",
                "Confirm access, ownership and availability.", r)

    conflicts = [u for u in (updates or []) if u.status == "Conflict"]
    for u in conflicts:
        concerns.append(FeasibilityConcern(
            category="Conflict",
            message=f"Conflicting client reply: {u.reason}",
            recommendation="Resolve the conflict before accepting scope.",
            requirement_id=u.requirement_id,
        ))

    return FeasibilityReport(
        status=("Needs clarification" if unresolved or conflicts
                else "Needs capacity review"),
        requested_features=len(requested),
        confirmed_features=sum(1 for r in features if confirmed(r)),
        unresolved_requirements=len(unresolved),
        concerns=concerns,
        disclaimer=("This is a requirements-based risk review, not an "
                    "effort estimate. Actual feasibility depends on team "
                    "capacity, experience, budget and available time."),
    )