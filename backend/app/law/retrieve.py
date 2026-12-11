"""Choose which sections the AI may rely on for one answer, and check afterwards
that it did not name a section it was never given."""

import re
from dataclasses import dataclass, field

from .library import Library, Section, query_tokens, tokens
from .topics import TOPICS, topic_acts

MAX_SOURCES = 5
KEY_WEIGHT = 2.0  # for the sections listed under the topic
# The provider's per-minute token allowance is small, so only the relevant
# paragraphs of a long section are sent. The website still shows all of it.
EXCERPT_CHARS = 1700


@dataclass
class Source:
    id: str
    section: Section
    excerpt: str
    focus: int  # the paragraph closest to the question

    def public(self) -> dict:
        return {"id": self.id, "focus": self.focus, **self.section.public()}


@dataclass
class Found:
    sources: list[Source]
    converted: list[dict]
    topics: list[str] = field(default_factory=list)


def is_example(para: str) -> bool:
    """An illustration, such as "(e) A, by pledging as diamonds…"."""
    return bool(re.match(r"\([a-z]{1,2}\) (A|Z)\b", para))


def excerpt(section: Section, query: str, limit: int = EXCERPT_CHARS, closest: int | None = None) -> str:
    paras = list(section.paras)
    if closest is not None and len(paras) > 1:
        paras[closest] = f">> {paras[closest]}"
    if sum(map(len, paras)) <= limit:
        return "\n".join(paras)
    want = set(query_tokens(query))

    def relevance(i: int) -> tuple[int, int]:
        # Illustrations are the least useful part of a long section, however many words they share with the question.
        example = is_example(paras[i])
        return (-100 if i == closest else -len(want & set(tokens(paras[i]))) + 50 * example, i)

    keep, used = {0}, len(paras[0])
    for i in sorted(range(1, len(paras)), key=relevance):
        if used + len(paras[i]) <= limit:
            keep.add(i)
            used += len(paras[i])
    out, last = [], -1
    for i in sorted(keep):
        if i != last + 1:
            out.append("[…]")
        out.append(paras[i])
        last = i
    if last != len(paras) - 1:
        out.append("[…]")
    return "\n".join(out)[: limit * 2]


def focus(section: Section, query: str) -> int:
    want = set(query_tokens(query))
    hits = [len(want & set(tokens(p))) / (len(p) + 200) ** 0.5 * (not is_example(p)) for p in section.paras]
    return hits.index(max(hits))


def named_part(section: Section, ref: str) -> int | None:
    """The paragraph for a reference such as 318(4)."""
    part = re.match(r"\w+(\(\w+\))", ref)
    hits = [i for i, p in enumerate(section.paras) if part and p.startswith(part[1])]
    return hits[0] if hits else None


def gather(lib: Library, topics: list[str], search: list[str], text: str) -> Found:
    converted, named = lib.references(text) if not text.strip().isdigit() else ([], [])
    chosen: list[Section] = []
    exact: dict[str, int | None] = {}  # old 420 became 318(4), so 318(4) is the part that must be shown

    def add(s: Section | None) -> None:
        if s and s not in chosen and len(chosen) < MAX_SOURCES:
            chosen.append(s)

    for c in converted:
        for t in c["targets"][:2]:
            if section := lib.get(t["act"], t["n"]):
                add(section)
                exact.setdefault(section.ref, named_part(section, t["ref"]))
    for s in named:
        add(s)

    query = " ".join(search) or text
    key = {ref for t in topics for ref in TOPICS.get(t, {})}
    ranked = [(score * (KEY_WEIGHT if s.ref in key else 1), s) for score, s in lib.scores(query, topic_acts(topics) or None)]
    ranked.sort(key=lambda x: -x[0])
    for score, s in ranked[:MAX_SOURCES]:
        if score >= ranked[0][0] * (0.2 if s.ref in key else 0.35):
            add(s)
    words = f"{query} {text}"
    sources = []
    for i, s in enumerate(chosen, 1):
        closest = exact.get(s.ref)
        if closest is None:
            closest = focus(s, query)
        sources.append(Source(f"S{i}", s, excerpt(s, words, closest=closest), closest))
    return Found(sources, converted, topics)


NAMED = re.compile(r"(?:\b[Ss]ections?|\bss?\.|धारा(?:ओं)?|பிரிவு(?:கள்)?)\s*((?:\d{1,3}[A-Z]{0,2}(?:\(\w{1,4}\))*(?:\s*(?:,|and|or|&|और|மற்றும்)\s*)?)+)")


def unchecked(answer: str, found: Found, said: str) -> list[str]:
    """Section numbers in the answer that came neither from the sources nor from
    the user. The website warns about these instead of presenting them as checked."""
    known = {s.section.n for s in found.sources} | {c["old_n"] for c in found.converted}
    known |= set(re.findall(r"\d{1,3}[A-Z]{0,2}", " ".join(p for s in found.sources for p in s.section.paras)))
    known |= {n.upper() for n in re.findall(r"\d{1,3}[A-Za-z]{0,2}", said)}
    out = []
    for group in NAMED.findall(answer):
        for n in re.findall(r"(?<!\()\b\d{1,3}[A-Z]{0,2}", group):
            if n not in known and n not in out:
                out.append(n)
    return out
