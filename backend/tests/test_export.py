from io import BytesIO

import pytest
from docx import Document
from pypdf import PdfReader

from app.export import to_docx, to_pdf
from app.schemas import ExportRequest
from tests.test_api import make

PARAS = {
    "English": "I paid ₹18,499 on 12 November 2026 to Café Ltd.",
    "Hindi": "सेवा में, मैंने 12 नवंबर 2026 को ₹18,499 का भुगतान किया। क्षेत्र, ज्ञान, प्रार्थना।",
    "Tamil": "பெறுநர், நான் 12 நவம்பர் 2026 அன்று ₹18,499 செலுத்தினேன். ஸ்ரீ கொடுத்தேன்.",
}


def doc(blocks, language="English", format="pdf", title="Legal notice"):
    return ExportRequest(format=format, language=language, title=title, blocks=blocks)


def words(data: bytes) -> str:
    return "".join("".join(p.extract_text() for p in PdfReader(BytesIO(data)).pages).split())


@pytest.mark.parametrize("language", PARAS)
@pytest.mark.parametrize("before", ["12/11/2026", "₹500", "सेवा में", "பெறுநர்", "To the Manager"])
def test_text_prints_the_same_whatever_comes_before_it(language, before):
    """A font mix-up once printed the wrong letters after a date line."""
    para = {"kind": "para", "text": PARAS[language]}
    alone = words(to_pdf(doc([para], language)))
    for kind in ("title", "right", "heading", "item"):
        first = {"kind": kind, "text": before, "mark": "1."}
        both = words(to_pdf(doc([{"kind": "title", "text": "Notice"}, first, para], language)))
        assert both.endswith(alone), (kind, before)


def test_long_documents_run_to_numbered_pages():
    data = to_pdf(doc([{"kind": "item", "mark": f"{i}.", "text": PARAS["Hindi"] * 3} for i in range(60)], "Hindi"))
    pages = PdfReader(BytesIO(data)).pages
    assert len(pages) > 3 and pages[2].extract_text().strip().endswith("3")


@pytest.mark.parametrize("language", PARAS)
def test_word_file_keeps_every_word(language):
    blocks = [{"kind": "title", "text": "Notice"}, {"kind": "para", "text": PARAS[language]}, {"kind": "item", "mark": "1.", "text": "First\nline two"}]
    made = Document(BytesIO(to_docx(doc(blocks, language, "docx"))))
    assert [p.text for p in made.paragraphs] == ["Notice", PARAS[language], "1.\tFirst\nline two"]
    assert made.core_properties.author == ""


def test_odd_characters_do_not_break_a_download():
    text = "Emoji 😀, Chinese 中文, Urdu اردو, \u200bzero-width, a very long word " + "x" * 300
    assert to_pdf(doc([{"kind": "para", "text": text}, {"kind": "para", "text": ""}])).startswith(b"%PDF")
    assert to_docx(doc([{"kind": "para", "text": text}], format="docx")).startswith(b"PK")


def test_export_endpoint():
    api, provider = make()
    body = {"format": "pdf", "language": "Hindi", "title": "सूचना", "blocks": [{"kind": "para", "text": PARAS["Hindi"]}]}
    r = api.post("/api/export", json=body)
    assert r.status_code == 200 and r.content.startswith(b"%PDF") and r.headers["content-type"] == "application/pdf"
    assert r.headers["cache-control"] == "no-store"
    assert api.post("/api/export", json={**body, "format": "docx"}).content.startswith(b"PK")
    for bad in ({"format": "exe"}, {"blocks": []}, {"blocks": [{"kind": "para", "text": "a\x00b"}]}, {"blocks": [{"kind": "img", "text": "x"}]}):
        assert api.post("/api/export", json={**body, **bad}).status_code == 422
    assert provider.calls == []
