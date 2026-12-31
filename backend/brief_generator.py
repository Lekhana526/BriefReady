from schemas import (
    Requirement, CandidateRequirement,
    ChecklistItem, Question, Choice
)


def build_brief(requirements: list[Requirement]) -> str:
    confirmed = [r for r in requirements if
                 r.status == "Confirmed" and r.evidence
                 and not r.review_required]
    unresolved = [r for r in requirements if r not in confirmed]

    lines = ["PROJECT BRIEF", "", "Confirmed requirements:"]
    for r in confirmed:
        lines.append(f"- {r.category}: {r.description}")
    if not confirmed:
        lines.append("- No confirmed details yet.")

    lines.extend(["", "Outstanding decisions:"])
    for r in unresolved:
        lines.append(f"- {r.description}: To be confirmed")
    if not unresolved:
        lines.append("- None identified by this analysis.")

    return "\n".join(lines)


def build_checklist(requirements: list[Requirement]):
    return [
        ChecklistItem(id=r.id, text=r.description)
        for r in requirements
        if r.status == "Confirmed" and r.evidence
        and not r.review_required
        and any(word in r.category.lower()
                for word in ("feature", "deliverable"))
    ]


def build_questions(requirements, candidates):
    questions = []
    for r, candidate in zip(requirements, candidates):
        if r.status == "Confirmed" and not r.review_required:
            continue

        priority = 1 if any(word in r.category.lower()
                           for word in ("deadline", "budget", "scope", "constraint")) else 2
        choices = [Choice(label=chr(65 + i), text=text)
                   for i, text in enumerate(candidate.choices[:3])]
        questions.append(Question(
            id=f"q-{r.id}",
            requirement_id=r.id,
            question=candidate.question or f"Could you clarify: {r.description}?",
            priority=priority,
            choices=choices
        ))

    questions.sort(key=lambda q: q.priority)
    questions = questions[:6]
    for i, q in enumerate(questions, start=1):
        q.number = i
    return questions