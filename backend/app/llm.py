import json
import logging
import math
import re
from collections.abc import AsyncIterator
from typing import TypeVar

import openai
from openai import AsyncOpenAI
from pydantic import BaseModel

from . import prompts
from .config import Settings
from .errors import ServiceError, busy, not_configured, unavailable
from .law.library import Library, library
from .law.retrieve import Found, gather, unchecked
from .numerals import faithful
from .schemas import AskRequest, IntakeRequest, IntakeResponse, Plan

log = logging.getLogger("clearstand.llm")
T = TypeVar("T", bound=BaseModel)

# The provider counts tokens per minute across all visitors, so only recent
# conversation is sent, newest first, up to this many characters.
HISTORY_CHARS = 4000


def translate(exc: Exception) -> ServiceError:
    """Turn a provider error into one that is safe to show. Only the type is
    logged: provider messages can repeat what the user wrote."""
    log.error("provider error: %s", type(exc).__name__)
    if isinstance(exc, openai.RateLimitError):
        try:
            seconds = math.ceil(float(exc.response.headers.get("retry-after", "30")))
        except ValueError:
            seconds = 30
        return busy(seconds)
    if isinstance(exc, (openai.AuthenticationError, openai.PermissionDeniedError)):
        return not_configured()
    return unavailable()


def recent(req: AskRequest) -> list[dict]:
    history, used = [], 0
    for turn in reversed(req.history):
        used += len(turn.content)
        if used > HISTORY_CHARS:
            break
        # Tags restart at S1 for every answer, so old ones would point at the wrong law.
        history.append({"role": turn.role, "content": re.sub(r"\s?[\[【]S\d[^\]】]*[\]】]", "", turn.content)})
    history.reverse()
    return history


def said(req: AskRequest) -> str:
    """Everything the user has written in this conversation."""
    return "\n".join([req.question, *(f.value for f in req.facts), *(t.content for t in req.history if t.role == "user")])


def law_block(found: Found) -> str:
    lines = [
        f"{c['old_act']} {c['old_n']} is now "
        + (", ".join(f"{c['new_short']} {t['ref']}" for t in c["targets"]) if not c["dropped"] else f"gone. {c['note'] or 'The new law has no matching section.'}")
        for c in found.converted
    ]
    for s in found.sources:
        note = f"\nNote: {s.section.note}" if s.section.note else ""
        lines.append(f"[{s.id}] {s.section.act.name}, section {s.section.n}: {s.section.heading}\n{s.excerpt}{note}")
    lines += [prompts.GAPS[t] for t in found.topics if t in prompts.GAPS]
    return "\n\n".join(lines) or "None found. Do not state what any section says."


def retag(text: str, found: Found) -> str:
    """Plain brackets, and only tags that exist. The AI sometimes writes [S35] for section 35."""
    ids = {s.id: s.id for s in found.sources}
    for s in found.sources:
        ids.setdefault(f"S{s.section.n}", s.id)
    text = re.sub(r"\s*[\[【]no tags?[\]】]", "", text, flags=re.I)
    return re.sub(r"[\[【](S\w+)[\]】]", lambda m: f"[{ids[m[1]]}]" if m[1] in ids else "", text.strip())


def build_messages(req: AskRequest, found: Found, plan: Plan | None = None) -> list[dict]:
    history = recent(req)

    question = req.question
    if req.facts:
        facts = "\n".join(f"- {f.label}: {f.value}" for f in req.facts)
        question = f"{question}\n\nFacts I confirmed:\n{facts}"
    if plan and plan.situation:
        # Models mix up the two sides of a dispute more often in Hindi and Tamil, so the facts are restated first.
        question = f"{question}\n\nIn English: {plan.situation}"

    system = f"{prompts.answer_rules(req.language, req.question, bool(plan and plan.accused))}\n\nLAW EXTRACTS\n\n{law_block(found)}"
    if plan and plan.urgency in prompts.URGENT:
        system = f"{system}\n\n{prompts.URGENT[plan.urgency]}"
    return [{"role": "system", "content": system}, *history, {"role": "user", "content": question}]


class LLM:
    def __init__(self, settings: Settings, law: Library | None = None):
        self.settings = settings
        self.law = law or library()
        self._client: AsyncOpenAI | None = None

    @property
    def client(self) -> AsyncOpenAI:
        if not self.settings.api_key:
            raise not_configured()
        if self._client is None:
            self._client = AsyncOpenAI(
                api_key=self.settings.api_key, base_url=self.settings.base_url, timeout=45, max_retries=1
            )
        return self._client

    def _extra(self, model: str, effort: str = "low") -> dict:
        # Only these models take these settings; other providers may reject them.
        if "gpt-oss" in model:
            return {"reasoning_effort": effort, "include_reasoning": False}
        return {"reasoning_effort": "none"} if "qwen" in model else {}

    def reader(self, text: str, language: str = "auto") -> str:
        """The small model is quick and good in English, but misreads who did what in Hindi and Tamil."""
        english = prompts.settle("auto", text) == "English" and language in ("auto", "English")
        return self.settings.intake_model if english else self.settings.answer_model

    async def intake(self, req: IntakeRequest) -> IntakeResponse:
        messages = [
            {"role": "system", "content": f"{prompts.INTAKE}\n\n{prompts.language_rule(req.language, req.question)}"},
            {"role": "user", "content": req.question},
        ]
        try:
            parsed = await self._form(
                IntakeResponse, prompts.INTAKE_SCHEMA, "intake", self.settings.answer_model, messages, max_completion_tokens=1500, temperature=0.2
            )
        except (ValueError, openai.OpenAIError) as exc:
            raise translate(exc) from None

        # The website stores answers by label, so a label may appear only once.
        # Lengths match what /api/ask accepts when the facts come back.
        kept = {}
        for q in parsed.questions if parsed.in_scope else []:
            q.label = q.label.strip()[:80]
            q.options = list(dict.fromkeys(o.strip()[:300] for o in q.options if o.strip()))[:4]
            if q.label and len(q.options) >= 2:
                kept.setdefault(q.label, q)
        parsed.questions = list(kept.values())[:3]
        return parsed

    async def _form(self, kind: type[T], schema: dict, name: str, model: str, messages: list[dict], **extra) -> T:
        """A reply in a fixed shape. Models sometimes break the shape or are busy, so the other one gets a second try."""
        models = [model, *({self.settings.answer_model, self.settings.intake_model} - {model})]
        for i, m in enumerate(models):
            try:
                result = await self.client.with_options(max_retries=0).chat.completions.create(
                    model=m,
                    messages=messages,
                    response_format={"type": "json_schema", "json_schema": {"name": name, "strict": True, "schema": schema}},
                    extra_body=self._extra(m),
                    **extra,
                )
                return kind.model_validate(json.loads(result.choices[0].message.content or ""))
            except (ValueError, openai.APIStatusError, openai.APITimeoutError) as exc:
                if i + 1 == len(models) or isinstance(exc, (openai.AuthenticationError, openai.PermissionDeniedError)):
                    raise
                log.warning("%s: %s, trying the other model", name, type(exc).__name__)

    async def plan(self, req: AskRequest) -> Plan:
        """Turn the message, in any language, into search words. Answers can do
        without this, so a failure here falls back to the user's own words."""
        facts = "".join(f"\n{f.label}: {f.value}" for f in req.facts)
        try:
            messages = [{"role": "system", "content": prompts.PLAN}, *recent(req)[-4:], {"role": "user", "content": req.question + facts}]
            model = self.reader(said(req), req.language)
            plan = await self._form(Plan, prompts.PLAN_SCHEMA, "plan", model, messages, max_completion_tokens=800, temperature=0, timeout=12)
        except ServiceError:
            raise
        except Exception as exc:
            log.warning("no search plan: %s", type(exc).__name__)
            return Plan(topics=[], search=[])
        return Plan(situation=plan.situation.strip()[:800], urgency=plan.urgency, accused=plan.accused, topics=plan.topics[:2], search=[s[:120] for s in plan.search[:5]])

    async def answer(self, req: AskRequest) -> AsyncIterator[dict]:
        """Open the stream first, so a provider failure becomes a normal HTTP
        error, then hand back the events."""
        client = self.client
        plan = await self.plan(req)
        found = gather(self.law, plan.topics, plan.search, said(req))
        language = prompts.settle(req.language, req.question)
        strong, local = self.settings.answer_model, self.settings.local_answer_model
        try:
            if language in prompts.YOU:
                messages = build_messages(req.model_copy(update={"language": "English"}), found, plan)
                draft = await self._write([strong, local], messages, temperature=0.3)
                return self._translated(draft.choices[0], language, plan.accused, found, said(req))
            messages = build_messages(req, found, plan)
            stream = await self._write([strong, local], messages, temperature=0.3, stream=True)
        except openai.OpenAIError as exc:
            raise translate(exc) from None
        return self._events(stream, found, said(req))

    async def _write(self, models: list[str], messages: list[dict], **extra):
        """Each model has its own allowance, so when the best one is busy the other is usually free."""
        best, spare = models
        ask = lambda client, model: client.chat.completions.create(
            model=model, messages=messages, max_completion_tokens=2500, extra_body=self._extra(model, "medium"), **extra
        )
        try:
            return await ask(self.client.with_options(max_retries=0), best)
        except openai.RateLimitError:
            log.warning("model busy, using the other one")
            return await ask(self.client, spare)

    async def _translated(self, draft, language: str, accused: bool, found: Found, user_text: str) -> AsyncIterator[dict]:
        """The smaller language model writes good Hindi and Tamil but reasons poorly about law, so it only
        translates. A translation that lost a part, a number or a tag is done again by the other model."""
        english = retag(draft.message.content or "", found)
        # The website uses the English to find the passage of law that belongs beside each part.
        yield {"type": "sources", "sources": [s.public() for s in found.sources], "converted": found.converted, "english": english}
        messages = [{"role": "system", "content": prompts.translate_rules(language, accused)}, {"role": "user", "content": english}]
        strong, local = self.settings.answer_model, self.settings.local_answer_model
        text = ""
        try:
            for models in ([local, strong], [strong, local]) if english else ():
                result = await self._write(models, messages, temperature=0.2)
                reply = re.sub(r"【(S\d+)】", r"[\1]", (result.choices[0].message.content or "").strip())
                if faithful(english, reply):
                    text = reply
                    break
                log.warning("translation was not complete")
        except Exception as exc:  # the response has started, so report it in the stream
            yield {"type": "error", **translate(exc).body()["error"]}
            return
        if not text:
            yield {"type": "error", **unavailable().body()["error"]}
            return
        yield {"type": "delta", "text": text}
        # Checked on the English, because the numbers are the same and the wording is predictable.
        yield {"type": "done", "cut_short": draft.finish_reason == "length", "unchecked": unchecked(english, found, user_text)}

    async def _events(self, stream, found: Found, user_text: str) -> AsyncIterator[dict]:
        finish, sent = None, ""
        yield {"type": "sources", "sources": [s.public() for s in found.sources], "converted": found.converted}
        try:
            async with stream:
                async for chunk in stream:
                    if not chunk.choices:
                        continue
                    choice = chunk.choices[0]
                    finish = choice.finish_reason or finish
                    if choice.delta.content:
                        sent += choice.delta.content
                        yield {"type": "delta", "text": choice.delta.content}
        except Exception as exc:  # the response has started, so report it in the stream
            yield {"type": "error", **translate(exc).body()["error"]}
            return
        if not sent:
            yield {"type": "error", **unavailable().body()["error"]}
            return
        yield {"type": "done", "cut_short": finish == "length", "unchecked": unchecked(sent, found, user_text)}
