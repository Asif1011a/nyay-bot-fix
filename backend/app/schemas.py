from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


def Text(limit: int):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=limit)]


class Strict(BaseModel):
    # Unknown fields are an error. The old API ignored them, which is how
    # names typed into the document form silently went missing.
    model_config = ConfigDict(extra="forbid")


Language = Literal["auto", "English", "Hindi", "Tamil"]


class IntakeRequest(Strict):
    question: Text(4000)
    language: Language = "auto"


class IntakeQuestion(BaseModel):
    label: str
    question: str
    options: list[str]


Urgency = Literal["none", "danger", "domestic_violence", "cyber_fraud", "child"]


class IntakeResponse(BaseModel):
    in_scope: bool
    urgency: Urgency
    questions: list[IntakeQuestion]


class Plan(BaseModel):
    situation: str = ""
    urgency: Literal["none", "danger", "domestic_violence", "cyber_fraud", "child"] = "none"
    accused: bool = False
    topics: list[str]
    search: list[str]


class Fact(Strict):
    label: Text(80)
    value: Text(300)


class Turn(Strict):
    role: Literal["user", "assistant"]
    content: Text(8000)


class AskRequest(Strict):
    question: Text(4000)
    facts: list[Fact] = Field(default=[], max_length=8)
    history: list[Turn] = Field(default=[], max_length=12)
    language: Language = "auto"


class LawSearch(Strict):
    query: Text(200)
    act: Literal["bns", "bnss", "bsa", "cpa", "wages", "tpa", "ni", "dv", "it", "rti", "lsa"] | None = None


# Tabs and other control characters would break the layout; only line breaks are kept.
Plain = Annotated[str, StringConstraints(strip_whitespace=True, max_length=8000, pattern=r"^[^\x00-\x09\x0b-\x1f\x7f]*$")]


class Block(Strict):
    kind: Literal["title", "heading", "para", "right", "item"]
    text: Plain
    mark: Annotated[str, StringConstraints(max_length=5)] = ""


class ExportRequest(Strict):
    format: Literal["pdf", "docx"]
    language: Literal["English", "Hindi", "Tamil"]
    title: Text(120)
    blocks: list[Block] = Field(min_length=1, max_length=200)


Written = Literal["English", "Hindi", "Tamil"]


class TidyRequest(Strict):
    text: Text(4000)
    language: Written


class ReadRequest(Strict):
    # The website turns every photo into a JPEG first.
    image: Annotated[str, StringConstraints(max_length=3_000_000, pattern=r"^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+={0,2}$")]


class ExplainRequest(Strict):
    text: Text(40_000)
    language: Written


class Quoted(BaseModel):
    meaning: str
    quote: str


class DatedQuote(Quoted):
    date: str


class Explanation(BaseModel):
    is_document: bool
    title: str
    summary: str
    sender: str
    nature: Literal["court", "police", "other"]
    points: list[Quoted]
    dates: list[DatedQuote]
    warnings: list[Quoted]
    steps: list[str]
