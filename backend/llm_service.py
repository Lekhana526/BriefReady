from google import genai
from config import GEMINI_API_KEY, GEMINI_MODEL
from prompts import ANALYSIS_PROMPT
from schemas import AIAnalysis
import json
from prompts import REPLY_PROMPT
from schemas import ReplyAnalysis

def extract_requirements(request: str) -> AIAnalysis:
    if not GEMINI_API_KEY:
        raise ValueError("Gemini API key is missing")

    client = genai.Client(
    api_key=GEMINI_API_KEY,
    http_options={"timeout": 45000}
)
    result = client.interactions.create(
        model=GEMINI_MODEL,
        system_instruction=ANALYSIS_PROMPT,
        input=request,
        store=False,
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": AIAnalysis.model_json_schema()
        }
    )
    return AIAnalysis.model_validate_json(result.output_text)

def assess_reply(previous, reply, mapped_answers=None):
    payload = {
        "original_request": previous.original_request,
        "requirements": [r.model_dump() for r in previous.requirements],
        "questions": [q.model_dump() for q in previous.questions],
        "client_reply": reply,
        "mapped_answers": mapped_answers
    }

    client = genai.Client(
    api_key=GEMINI_API_KEY,
    http_options={"timeout": 45000}
)
    result = client.interactions.create(
        model=GEMINI_MODEL,
        system_instruction=REPLY_PROMPT,
        input=json.dumps(payload, ensure_ascii=False),
        store=False,
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": ReplyAnalysis.model_json_schema()
        }
    )
    return ReplyAnalysis.model_validate_json(result.output_text)

if __name__ == "__main__":
    sample = (
        "Build a lost-and-found portal for our college fest. "
        "Students should upload photos. "
        "Make it secure and ready ASAP."
    )
    analysis = extract_requirements(sample)
    print(analysis.model_dump_json(indent=2))