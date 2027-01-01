from io import BytesIO
from pathlib import Path
from pypdf import PdfReader
from docx import Document

MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_TEXT_CHARS = 12000
ALLOWED_EXTENSIONS = {".txt", ".md", ".csv", ".pdf", ".docx"}


def extract_text_from_bytes(filename: str, content: bytes) -> str:
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(
            "Unsupported file type. Please upload a .txt, .pdf, or .docx file."
        )
    if not content:
        raise ValueError("The uploaded file is empty.")
    if len(content) > MAX_FILE_BYTES:
        raise ValueError("File is too large. Maximum supported size is 5 MB.")

    if ext in {".txt", ".md", ".csv"}:
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            text = content.decode("latin-1", errors="replace")
    elif ext == ".pdf":
        reader = PdfReader(BytesIO(content))
        pages = [(page.extract_text() or "").strip() for page in reader.pages]
        text = "\n\n".join(p for p in pages if p)
    elif ext == ".docx":
        doc = Document(BytesIO(content))
        parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                row_text = " | ".join(
                    cell.text.strip() for cell in row.cells if cell.text.strip()
                )
                if row_text:
                    parts.append(row_text)
        text = "\n".join(parts)
    else:
        text = ""

    cleaned = text.strip()
    if not cleaned:
        raise ValueError(
            "No readable text was found in this file. Try pasting the text directly."
        )
    return cleaned[:MAX_TEXT_CHARS]