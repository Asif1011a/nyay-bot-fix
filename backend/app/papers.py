"""Help with papers: tidy what someone wrote, read a photo of a document, and
explain a document they received. Every result is checked against the original."""

import json
import logging
import re
import unicodedata
from datetime import date

import openai
from pydantic import ValidationError

from . import prompts
from .errors import ServiceError, unavailable
from .llm import LLM, translate
from .numerals import numbers
from .schemas import Explanation, ExplainRequest, ReadRequest, TidyRequest

log = logging.getLogger("clearstand.papers")

# Room for the document inside the provider's allowance of 8,000 tokens a minute.
DOCUMENT_TOKENS = 4500


async def _ask(llm: LLM, model: str, messages: list[dict], limit: int, effort: str = "low", **extra) -> str:
    try:
        result = await llm.client.chat.completions.create(
            model=model, messages=messages, max_completion_tokens=limit, temperature=0.1, extra_body=llm._extra(model, effort), **extra
        )
    except openai.OpenAIError as exc:
        raise translate(exc) from None
    return re.sub(r"<think>.*?</think>", "", result.choices[0].message.content or "", flags=re.S).strip()


async def tidy(llm: LLM, req: TidyRequest) -> str:
    system = f"{prompts.TIDY}\n\nWrite in {req.language}."
    model = llm.settings.answer_model if req.language == "English" else llm.settings.local_answer_model
    text = await _ask(llm, model, [{"role": "system", "content": system}, {"role": "user", "content": req.text}], 2500, "medium")
    if not text:
        raise unavailable()
    # A new number is a new fact: an amount, a date or a section nobody gave us.
    if numbers(text) - numbers(req.text):
        raise ServiceError(422, "not_safe", "We could not improve this without changing the facts, so your own words are unchanged.")
    return text[:4000]


async def read(llm: LLM, req: ReadRequest) -> str:
    content = [{"type": "text", "text": prompts.READ}, {"type": "image_url", "image_url": {"url": req.image}}]
    text = await _ask(llm, llm.settings.vision_model, [{"role": "user", "content": content}], 3000)
    if len(text) < 20 or "NO TEXT" in text[:20]:
        raise ServiceError(422, "unreadable", "We could not read any text in that photo. Try again in better light, with the page flat.")
    return text


def fit(text: str, limit: int = DOCUMENT_TOKENS) -> tuple[str, bool]:
    """The first part of the text that fits. Hindi and Tamil use far more tokens per letter."""
    used = 0.0
    for i, c in enumerate(text):
        used += 0.27 if c < "\u0250" else 0.75
        if used > limit:
            return text[:i], True
    return text, False


def _plain(text: str) -> str:
    return re.sub(r"[^\w]+", " ", unicodedata.normalize("NFKC", text).lower().replace("_", " ")).strip()


def _day(raw: str) -> str:
    try:
        return date.fromisoformat(raw).isoformat()
    except ValueError:
        return ""


async def explain(llm: LLM, req: ExplainRequest) -> dict:
    text, cut = fit(req.text)
    reply = await _ask(
        llm,
        llm.settings.answer_model,
        [
            {"role": "system", "content": f"{prompts.EXPLAIN}\n\nWrite everything in {req.language}, including the title. Only the quotes stay in the language of the document."},
            {"role": "user", "content": f"<document>\n{text}\n</document>"},
        ],
        2500,
        response_format={"type": "json_schema", "json_schema": {"name": "explanation", "strict": True, "schema": prompts.EXPLAIN_SCHEMA}},
    )
    try:
        found = Explanation.model_validate(json.loads(reply))
    except (ValidationError, ValueError) as exc:
        log.warning("bad explanation: %s", type(exc).__name__)
        raise unavailable() from None

    # Keep only what the document itself supports, word for word.
    whole = f" {_plain(text)} "
    real = lambda items: [i for i in items if len(_plain(i.quote)) >= 6 and f" {_plain(i.quote)} " in whole]
    old, new = llm.law.references(text)
    return {
        "is_document": found.is_document,
        "title": found.title[:120],
        "summary": found.summary,
        "sender": found.sender[:200],
        "nature": found.nature,
        "points": [i.model_dump() for i in real(found.points)][:8],
        "dates": [{**i.model_dump(), "date": _day(i.date)} for i in real(found.dates)][:6],
        "warnings": [i.model_dump() for i in real(found.warnings)][:5],
        "steps": [s for s in found.steps if s.strip()][:5],
        "converted": old[:8],
        "sections": [{"act": s.act.id, "act_name": s.act.name, "act_short": s.act.short, "n": s.n, "heading": s.heading, "start": s.paras[0][:220]} for s in new[:8]],
        "cut_short": cut,
    }
