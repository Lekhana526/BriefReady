from schemas import CandidateRequirement

TEMPLATES = {
    "lost_and_found": [
        ("Photo visibility", ["visibility", "who can view", "who can see"],
         "Who can view uploaded item photos?", ["Everyone", "Students only", "Volunteers only"]),
        ("Ownership verification", ["ownership", "verify claims", "proof of ownership"],
         "How should volunteers verify ownership?", ["Describe a hidden detail", "Show proof of ownership", "Manual review"]),
        ("Listing removal", ["remove listings", "delete listings", "listing removal"],
         "Who can remove a listing?", ["Students", "Volunteers", "Administrators"])
    ],
    "event_portal": [
        ("Event access", ["access rules", "who can access", "registration"],
         "Who should be allowed to access the portal?", []),
        ("Content responsibility", ["content responsibility", "provide content"],
         "Who will provide event information and content?", [])
    ],
    "ecommerce": [
        ("Payment method", ["payment", "checkout"],
         "Which payment methods should be supported?", []),
        ("Order fulfilment", ["delivery", "shipping", "fulfilment"],
         "How will orders be fulfilled?", []),
        ("Return policy", ["returns", "refund", "return policy"],
         "What is the return or refund policy?", [])
    ],
    "booking": [
        ("Availability rules", ["availability", "time slots"],
         "How should available time slots be determined?", []),
        ("Cancellation policy", ["cancel", "reschedule"],
         "Can users cancel or reschedule bookings?", []),
        ("Booking conflicts", ["double booking", "booking conflicts"],
         "How should overlapping bookings be prevented?", [])
    ],
    "other": [
        ("Acceptance criteria", ["acceptance criteria", "definition of done", "finished"],
         "What conditions must be met for the project to be complete?", [])
    ]
}


def add_project_gaps(project_type, original, candidates):
    result = list(candidates)
    text = original.lower()

    if "lost-and-found" in text or "lost and found" in text:
        project_type = "lost_and_found"

    rules = TEMPLATES.get(project_type, TEMPLATES["other"])

    for name, keywords, question, choices in rules:
        existing = " ".join(
            [text] + [f"{r.description} {r.quote} {r.question}".lower()
                      for r in result]
        )
        if any(word.lower() in existing for word in [name] + keywords):
            continue  # Already mentioned or identified by Gemini.

        result.append(CandidateRequirement(
            category="Constraint",
            description=name,
            status="Missing",
            quote="",
            reason="Project-specific decision not identified in the request.",
            review_required=False,
            question=question,
            choices=choices
        ))

    return result