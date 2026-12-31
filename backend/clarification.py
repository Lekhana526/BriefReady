import re
from schemas import (
    ClarifyRequest, ClarifyResponse, ClarificationUpdate, Evidence
)
from validators import utf16_offset, VAGUE
from brief_generator import build_brief, build_checklist
from llm_service import assess_reply
from feasibility import build_feasibility
from change_impact import build_change_impacts

CODE_PATTERN = r"\s*\d+\s*[A-Z](?:[\s,;]+\d+\s*[A-Z])*\s*[,.]?\s*"


def make_update(q, answer, status, reason):
    return ClarificationUpdate(
        question_id=q.id if q else None,
        requirement_id=q.requirement_id if q else None,
        answer=answer, status=status, reason=reason
    )


def apply_answer(r, q, answer, quote, start, reply):
    r.description = f"{q.question} Answer: {answer}"
    r.status = "Confirmed"
    r.review_required = False
    r.reason = "Verified client reply"
    r.evidence = Evidence(
        quote=quote,
        start=utf16_offset(reply, start),
        end=utf16_offset(reply, start + len(quote)),
        source="reply",
        source_text=reply
    )


def process_clarification(data: ClarifyRequest):
    previous = data.previous
    reply = data.reply
    analysis = previous.model_copy(deep=True)
    updates = []
    resolved = set()
    proposals = {}

    # Handle lettered replies such as 1B, 2C.
    if re.fullmatch(CODE_PATTERN, reply, re.I):
        answers = {}
        for match in re.finditer(r"(\d+)\s*([A-Z])", reply, re.I):
            answers.setdefault(int(match.group(1)), []).append(match)

        for number, matches in answers.items():
            q = next((q for q in previous.questions
                      if q.number == number), None)
            match = matches[0]

            if q is None:
                updates.append(make_update(
                    None, match.group(), "Unresolved",
                    "Unknown question number"
                ))
                continue

            labels = {m.group(2).upper() for m in matches}
            if len(labels) > 1:
                updates.append(make_update(
                    q, ", ".join(sorted(labels)), "Conflict",
                    "Multiple conflicting choices"
                ))
                continue

            choice = next((c for c in q.choices
                           if c.label == match.group(2).upper()), None)
            r = next((r for r in analysis.requirements
                      if r.id == q.requirement_id), None)

            if not choice or not r:
                updates.append(make_update(
                    q, match.group(), "Unresolved",
                    "Invalid choice or requirement"
                ))
            elif r.status == "Confirmed":
                updates.append(make_update(
                    q, choice.text, "Conflict",
                    "Previously confirmed detail"
                ))
            elif re.search(VAGUE + r"|\b(other|another|depends)\b",
                           choice.text, re.I):
                updates.append(make_update(
                    q, choice.text, "Unresolved",
                    "More detail required"
                ))
            else:
                proposals[q.id] = {
                    "question_id": q.id,
                    "answer": choice.text,
                    "quote": match.group(),
                    "start": match.start()
                }

        if proposals:
            mapped = [{k: v for k, v in p.items() if k != "start"}
                      for p in proposals.values()]
            assessments = assess_reply(previous, reply, mapped).assessments
        else:
            assessments = []

        for q in previous.questions:
            if q.id not in proposals:
                continue

            p = proposals[q.id]
            matches = [a for a in assessments if a.question_id == q.id]

            if len(matches) != 1 or matches[0].quote != p["quote"]:
                updates.append(make_update(
                    q, p["answer"], "Unresolved",
                    "Conflict assessment not verified"
                ))
                continue

            a = matches[0]
            if a.decision != "Answered":
                status = "Conflict" if a.decision == "Conflict" else "Unresolved"
                updates.append(make_update(q, p["answer"], status, a.reason))
                continue

            r = next(r for r in analysis.requirements if r.id == q.requirement_id)
            apply_answer(r, q, p["answer"], p["quote"], p["start"], reply)
            updates.append(make_update(q, p["answer"], "Updated", "Verified choice"))
            resolved.add(q.id)

    # Handle custom natural-language replies.
    else:
        review = assess_reply(previous, reply)
        assessments = review.assessments
        confirmed_ids = {
            r.id for r in previous.requirements
            if r.status == "Confirmed"
        }
        conflict_spans = []
        seen = set()

        # Verify conflicts against the actual confirmed requirement IDs.
        for conflict in review.conflicts:
            quote = conflict.quote
            start = reply.find(quote)
            key = (conflict.requirement_id, quote)

            if (conflict.requirement_id not in confirmed_ids
                    or not quote.strip() or start < 0
                    or reply.find(quote, start + 1) != -1
                    or key in seen):
                continue

            seen.add(key)
            conflict_spans.append((start, start + len(quote)))
            updates.append(ClarificationUpdate(
                requirement_id=conflict.requirement_id,
                question_id=None,
                answer=quote,
                status="Conflict",
                reason=conflict.reason
            ))

        for q in previous.questions:
            matches = [a for a in assessments if a.question_id == q.id]
            if not matches:
                continue

            a = matches[0]
            quote = a.quote
            start = reply.find(quote)

            # Do not attach a verified conflict to an unrelated question.
            if start >= 0 and any(
                start < b and start + len(quote) > a_start
                for a_start, b in conflict_spans
            ):
                continue

            r = next((r for r in analysis.requirements
                      if r.id == q.requirement_id), None)

            if len(matches) != 1:
                status, reason = "Conflict", "Multiple interpretations"
            elif (not quote.strip() or start < 0
                  or reply.find(quote, start + 1) != -1):
                status, reason = "Unresolved", "Reply quote not verified"
            elif a.decision == "Conflict" or (r and r.status == "Confirmed"):
                status, reason = "Conflict", a.reason
            elif a.decision != "Answered" or not r or re.search(VAGUE, quote, re.I):
                status, reason = "Unresolved", a.reason
            else:
                status, reason = "Updated", "Verified client reply"
                apply_answer(r, q, quote, quote, start, reply)
                resolved.add(q.id)

            updates.append(make_update(q, quote, status, reason))

    # Regenerate the brief and checklist only when a field is resolved.
    if resolved:
        analysis.questions = [q for q in analysis.questions if q.id not in resolved]
        analysis.brief = build_brief(analysis.requirements)
        checked = {item.id: item.checked for item in previous.checklist}
        analysis.checklist = build_checklist(analysis.requirements)

        for item in analysis.checklist:
            item.checked = checked.get(item.id, False)

    if not updates:
        updates.append(make_update(
            None, reply, "Unresolved",
            "No clear answer to an existing question"
        ))
    analysis.feasibility = build_feasibility(
    analysis.requirements, updates
    )
    return ClarifyResponse(
        analysis=analysis,
        reply=reply,
        previous_brief=previous.brief,
        updates=updates,
        impacts=build_change_impacts(
            previous.requirements, updates, reply
        )
    )