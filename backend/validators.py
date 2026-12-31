import re
from schemas import CandidateRequirement, Requirement, Evidence

VAGUE = r"\b(asap|soon|modern|simple|secure|user-friendly|quickly)\b"
CAUTION = r"\b(not|never|without|only|if|unless|might|maybe|but|however)\b"


def utf16_offset(text: str, index: int) -> int:
    return len(text[:index].encode("utf-16-le")) // 2


def validate_requirements(
    original: str, candidates: list[CandidateRequirement]
) -> list[Requirement]:
    validated = []

    for i, item in enumerate(candidates, start=1):
        status = item.status
        evidence = None
        reasons = [item.reason] if item.reason else []
        flags = []
        quote = item.quote

        if status == "Missing" and not quote.strip():
            pass  # Missing requirements have no evidence.
        elif not quote.strip() or quote not in original:
            flags.append("Evidence quote could not be verified.")
        else:
            start = original.find(quote)
            end = start + len(quote)

            if original.find(quote, start + 1) != -1:
                flags.append("Quote appears multiple times; verify its location.")
            else:
                evidence = Evidence(
                    quote=quote,
                    start=utf16_offset(original, start),
                    end=utf16_offset(original, end)
                )

                # Inspect only the sentence containing the quote.
                left = max(original.rfind(mark, 0, start)
                           for mark in ".!?\n") + 1
                if quote.rstrip().endswith((".", "!", "?")) or quote.endswith("\n"):
                    right = end
                else:
                    boundaries = [original.find(mark, end)
                                  for mark in ".!?\n"]
                    right = min((p for p in boundaries if p != -1),
                                default=len(original))
                context = original[left:right]
                context = original[left:right]

                if re.search(CAUTION, context, re.IGNORECASE):
                    flags.append("Negation, condition or contrast needs review.")
                if re.search(VAGUE, quote, re.IGNORECASE):
                    flags.append("Vague wording needs clarification.")

            if status == "Missing":
                flags.append("The missing item has a source quote; review classification.")

        if item.review_required:
            flags.append("AI identified an uncertain interpretation.")

        if flags and (status != "Missing" or quote.strip()):
            status = "Unclear"

        validated.append(Requirement(
            id=f"r{i}",
            category=item.category,
            description=item.description,
            status=status,
            evidence=evidence,
            review_required=bool(flags),
            reason=" ".join(reasons + flags)
        ))

    return validated