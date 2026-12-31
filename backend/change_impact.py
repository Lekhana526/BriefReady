import re
from schemas import ChangeImpact, AffectedRequirement


RULES = [
    (
        "Access and permissions",
        r"\b(log(?:ged)?[ -]?in|sign[ -]?in|authentication|"
        r"permissions?|roles?|visibility|public|private|"
        r"access[ -]?control|only.{0,60}(?:view|access|see))\b",
        r"\b(photo\w*|image\w*|view\w*|access|public|"
        r"visibility|user\w*|account\w*|authentication|permission\w*)\b",
        [
            "Review whether authentication is needed.",
            "Review public access and existing user permissions.",
            "Add access-control tests for allowed and restricted users.",
        ],
    ),
    (
        "Data and privacy",
        r"\b(personal data|phone numbers?|privacy|consent|"
        r"data retention|delete|deletion|encryption)\b",
        r"\b(data|profile\w*|photo\w*|upload\w*|storage|"
        r"phone\w*|privacy|delete|consent)\b",
        [
            "Review data collection, storage and visibility rules.",
            "Review consent, deletion and security requirements.",
        ],
    ),
    (
        "Payments",
        r"\b(payment\w*|checkout|UPI|refund\w*|price|pricing)\b",
        r"\b(payment\w*|checkout|orders?|refund\w*|booking\w*|"
        r"price|pricing|invoice\w*)\b",
        [
            "Review checkout and transaction workflows.",
            "Review refund handling and payment-related testing.",
        ],
    ),
    (
        "Timeline",
        r"\b(deadline|launch date|timeline|ASAP|tomorrow|"
        r"within\s+\d+\s+(?:hours?|days?|weeks?))\b",
        r"\b(deadline|date|deliverable\w*|feature\w*|"
        r"scope|milestone\w*|budget|responsibilit\w*)\b",
        [
            "Review delivery priorities and milestones.",
            "Check whether the team can meet the revised schedule.",
        ],
    ),
    (
        "Booking and availability",
        r"\b(booking\w*|reservation\w*|availability|"
        r"time slots?|cancel\w*|reschedul\w*)\b",
        r"\b(booking\w*|reservation\w*|availability|calendar|"
        r"time slots?|cancel\w*|payment\w*|notification\w*)\b",
        [
            "Review availability and overlapping booking rules.",
            "Review cancellation, payment and notification workflows.",
        ],
    ),
    (
        "Notifications",
        r"\b(notification\w*|email\w*|SMS|reminder\w*)\b",
        r"\b(notification\w*|email\w*|SMS|reminder\w*|"
        r"contact|booking\w*|order\w*)\b",
        [
            "Review notification triggers and delivery channels.",
            "Check contact details, consent and failure handling.",
        ],
    ),
]


def build_change_impacts(requirements, updates, reply=""):
    reports = []
    seen = set()
    by_id = {r.id: r for r in requirements}

    for u in updates:
        change = u.answer.strip()
        if not change:
            continue

        # Unresolved text must actually occur in the reply.
        if u.status == "Unresolved" and change not in reply:
            continue

        target = by_id.get(u.requirement_id)
        context = change
        if target:
            context += f" {target.category} {target.description}"

        matching = [rule for rule in RULES
                    if re.search(rule[1], context, re.I)]

        # Avoid making impact reports for irrelevant unclear replies.
        if u.status == "Unresolved" and not matching:
            continue

        key = (u.requirement_id, change, u.status)
        if key in seen:
            continue
        seen.add(key)

        affected = {}
        topics = []
        potential = []

        for topic, _, related, suggestions in matching:
            topics.append(topic)
            potential.extend(suggestions)

            for r in requirements:
                if r.id == u.requirement_id:
                    continue
                text = f"{r.category} {r.description}"
                if re.search(related, text, re.I):
                    affected[r.id] = AffectedRequirement(
                        id=r.id,
                        description=r.description,
                        status=r.status,
                    )

        if not topics:
            topics = ["General review"]
            potential = [
                "Review dependencies and acceptance criteria manually."
            ]

        reports.append(ChangeImpact(
            requirement_id=u.requirement_id,
            change=change,
            change_status=u.status,
            topics=topics,
            affected_requirements=list(affected.values()),
            potential_impacts=list(dict.fromkeys(potential)),
            recommendation=(
                "Review these possible consequences with the client. "
                "No related requirement has been changed automatically."
            ),
        ))

    return reports