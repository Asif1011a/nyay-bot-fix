"""Turn a finished document into a PDF or a Word file. Nothing is kept."""

from functools import lru_cache
from io import BytesIO
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt
from fpdf import FPDF

from .schemas import ExportRequest

FONTS = Path(__file__).parent / "fonts"
SIZE = 11.5
NAMES = ("latin", "latin-ext", "devanagari", "tamil")
WORD_LANG = {"English": "en-IN", "Hindi": "hi-IN", "Tamil": "ta-IN"}


@lru_cache(maxsize=1)
def _fonts() -> list[tuple[str, str, Path]]:
    return [(name, style, FONTS / f"{name}-{weight}.ttf") for name in NAMES for style, weight in (("", 400), ("B", 700))]


class _Page(FPDF):
    def footer(self) -> None:
        if self.pages_count > 1 or self.page_no() > 1:
            self.set_y(-15)
            self.set_font("latin", size=9)
            self.cell(0, 8, str(self.page_no()), align="C")


def _script(text: str) -> str:
    """The font for the first character. Starting a block in a fallback font
    makes fpdf2 print the next block with the wrong letters."""
    c = text.lstrip()[:1]
    if "\u0900" <= c <= "\u097f":
        return "devanagari"
    if "\u0b80" <= c <= "\u0bff":
        return "tamil"
    return "latin-ext" if c == "₹" or "\u0100" <= c <= "\u024f" else "latin"


def to_pdf(doc: ExportRequest) -> bytes:
    pdf = _Page(format="A4")
    for name, style, path in _fonts():
        pdf.add_font(name, style, path)

    def font(text: str, style: str, size: float) -> None:
        # People may type Hindi or Tamil in an English letter, so every script is always available.
        main = _script(text)
        pdf.set_fallback_fonts([n for n in NAMES if n != main], exact_match=True)
        pdf.set_font(main, style, size)

    pdf.set_text_shaping(True)
    pdf.set_margins(25, 22, 25)
    pdf.set_auto_page_break(True, 22)
    pdf.set_title(doc.title)
    pdf.set_creator("Clearstand")
    pdf.add_page()

    line = 6.2 if doc.language == "English" else 7
    for b in doc.blocks:
        bold = "B" if b.kind in ("title", "heading") else ""
        if not b.text:
            continue
        font(b.text, bold, 13.5 if b.kind == "title" else SIZE)
        if b.kind == "heading":
            pdf.ln(2)
            if pdf.get_y() > pdf.h - 45:  # never leave a heading alone at the foot of a page
                pdf.add_page()
        if b.kind == "item":
            left = pdf.l_margin
            if pdf.will_page_break(line):
                pdf.add_page()
            top = pdf.get_y()
            font(b.mark, "", SIZE)
            pdf.cell(9, line, b.mark)
            font(b.text, "", SIZE)
            pdf.set_left_margin(left + 9)
            pdf.set_xy(left + 9, top)
            pdf.multi_cell(0, line, b.text, align="L", new_x="LMARGIN", new_y="NEXT")
            pdf.set_left_margin(left)
            pdf.set_x(left)
        else:
            align = {"title": "C", "right": "R"}.get(b.kind, "L")
            pdf.multi_cell(0, line + (1 if b.kind == "title" else 0), b.text, align=align, new_x="LMARGIN", new_y="NEXT")
        pdf.ln(5 if b.kind == "title" else 1.4 if b.kind == "item" else 3)
    return bytes(pdf.output())


def to_docx(doc: ExportRequest) -> bytes:
    lang = WORD_LANG[doc.language]
    out = Document()
    out.core_properties.title = doc.title
    out.core_properties.author = ""
    out.core_properties.comments = ""
    page = out.sections[0]
    page.page_width, page.page_height = Cm(21), Cm(29.7)
    page.left_margin = page.right_margin = Cm(2.5)
    page.top_margin = page.bottom_margin = Cm(2.2)

    def set_fonts(rpr, size: float) -> None:
        # Word keeps separate settings ("cs") for Hindi and Tamil text.
        fonts = rpr.get_or_add_rFonts()
        for key in ("w:ascii", "w:hAnsi"):
            fonts.set(qn(key), "Cambria")
        fonts.set(qn("w:cs"), "Nirmala UI")  # comes with Windows and covers both
        el = OxmlElement("w:szCs")
        el.set(qn("w:val"), str(round(size * 2)))
        rpr.append(el)

    normal = out.styles["Normal"]
    normal.font.size = Pt(SIZE)
    set_fonts(normal.element.get_or_add_rPr(), SIZE)
    normal.paragraph_format.space_after = Pt(8)
    normal.paragraph_format.line_spacing = 1.2

    for b in doc.blocks:
        p = out.add_paragraph()
        if b.kind == "title":
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_after = Pt(14)
        elif b.kind == "right":
            p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        elif b.kind == "heading":
            p.paragraph_format.keep_with_next = True
            p.paragraph_format.space_before = Pt(6)
        elif b.kind == "item":
            p.paragraph_format.left_indent = Cm(0.9)
            p.paragraph_format.first_line_indent = Cm(-0.9)
            p.paragraph_format.tab_stops.add_tab_stop(Cm(0.9))
            p.paragraph_format.space_after = Pt(4)
        run = p.add_run(f"{b.mark}\t{b.text}" if b.kind == "item" else b.text)
        rpr = run._r.get_or_add_rPr()
        if b.kind in ("title", "heading"):
            run.bold = True
            rpr.append(OxmlElement("w:bCs"))
        if b.kind == "title":
            run.font.size = Pt(13.5)
            big = OxmlElement("w:szCs")
            big.set(qn("w:val"), "27")
            rpr.append(big)
        if any("\u0900" <= c <= "\u0dff" for c in b.text):
            rpr.append(OxmlElement("w:cs"))
        el = OxmlElement("w:lang")
        el.set(qn("w:val"), "en-IN")
        el.set(qn("w:bidi"), lang if lang != "en-IN" else "hi-IN")
        rpr.append(el)
    buffer = BytesIO()
    out.save(buffer)
    return buffer.getvalue()
