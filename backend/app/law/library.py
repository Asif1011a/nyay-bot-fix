"""The law library: section text, search, and the old-to-new section table.

The text lives in data/*.json. Nothing here calls the AI, so everything the
website shows as law comes straight from those files."""

import json
import math
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from .topics import aliases

DATA = Path(__file__).parent / "data"
ACTS = ("bns", "bnss", "bsa", "cpa", "wages", "tpa", "ni", "dv", "it", "rti", "lsa")

# Names people type for each law, old and new.
OLD_NAMES = {
    "IPC": r"i\.?p\.?c\.?|indian penal code",
    "CrPC": r"cr\.?\s?p\.?c\.?|code of criminal procedure|criminal procedure code",
    "IEA": r"iea|(?:indian )?evidence act",
}
NEW_NAMES = {
    "bnss": r"bnss|(?:bharatiya )?nagarik suraksha(?: sanhita)?",
    "bns": r"bns|(?:bharatiya )?nyaya sanhita",
    "bsa": r"bsa|(?:bharatiya )?sakshya(?: adhiniyam)?",
    "cpa": r"cpa|consumer protection act|consumer act",
    "wages": r"code on wages|wages? code",
    "tpa": r"tpa|transfer of property act|property act",
    "ni": r"n\.?i\.? act|negotiable instruments? act|cheque law",
    "dv": r"d\.?v\.? act|(?:protection of women from )?domestic violence act|pwdva",
    "it": r"i\.?t\.? act|information technology act",
    "rti": r"rti(?: act)?|right to information act",
    "lsa": r"legal services(?: authorities)? act|legal aid act",
}
NUMBER = r"(\d{1,3}(?:-?[a-z]{1,2}(?![a-z])| [a-z](?![a-z]))?)((?:\s?\(\w{1,4}\))*)"
ONE = r"\d{1,3}(?:-?[a-z]{1,2}(?![a-z])| [a-z](?![a-z]))?(?:\s?\(\w{1,4}\))*"
SEVERAL = rf"{ONE}(?:\s*(?:,\s*and|,|/|&|and|r/w)\s*{ONE})*"

# Everyday words mapped to the words the Acts use.
SYNONYMS = {
    "landlord": "lessor", "owner": "lessor", "tenant": "lessee", "renter": "lessee", "tenancy": "lease", "evict": "lease determination notice",
    "salary": "wages", "pay": "wages", "boss": "employer", "company": "employer", "fired": "dismissed removed retrenched", "resign": "resigned",
    "bounce": "dishonour insufficiency", "bounced": "dishonour insufficiency", "check": "cheque",
    "fir": "information cognizable offence", "scam": "cheating personation", "fraud": "cheating dishonestly", "scammed": "cheating",
    "hacked": "computer access", "hacking": "computer access damage", "password": "identity theft password",
    "husband": "cruelty husband relative", "inlaws": "cruelty husband relative", "beating": "hurt", "beat": "hurt", "hit": "hurt",
    "refund": "price paid deficiency consumer", "warranty": "defect goods", "shop": "trader", "seller": "trader",
    "lawyer": "advocate legal services", "stolen": "theft", "robbed": "robbery", "blackmail": "extortion", "threat": "criminal intimidation",
    "harassment": "harassment", "molest": "outrage modesty", "killed": "murder", "killing": "murder", "photos": "image", "nudes": "private area image",
}
STOP = set(
    "a an and any are as at be been but by can could did do does for from get give had has have he her him his how i if in into is it its me my "
    "no not of on or our out shall she should so such that the their them then there these they this to under up us was we were what when where "
    "which who will with would you your section sections act law case".split()
)


def stem(w: str) -> str:
    if len(w) > 4 and w.endswith("ies"):
        w = w[:-3] + "y"
    elif len(w) > 5 and w.endswith("ing"):
        w = w[:-3]
    elif len(w) > 4 and w.endswith("ed"):
        w = w[:-2]
    elif len(w) > 3 and w.endswith("s") and not w.endswith("ss"):
        w = w[:-1]
    return w[:-1] if len(w) > 4 and w.endswith("e") else w


def tokens(text: str) -> list[str]:
    return [stem(w) for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP]


def query_tokens(text: str) -> list[str]:
    words = re.findall(r"[a-z0-9]+", text.lower().replace("in-law", "inlaw"))
    return tokens(" ".join([*words, *(SYNONYMS[w] for w in words if w in SYNONYMS)]))


@dataclass
class Section:
    act: "Act"
    n: str
    heading: str
    chapter: str
    paras: list[str]
    note: str | None = None
    replaces: list[str] = field(default_factory=list)

    @property
    def ref(self) -> str:
        return f"{self.act.id}/{self.n}"

    def public(self) -> dict:
        return {
            "act": self.act.id, "act_name": self.act.name, "act_short": self.act.short, "n": self.n, "heading": self.heading,
            "chapter": self.chapter, "paras": self.paras, "note": self.note, "replaces": self.replaces,
        }


@dataclass
class Act:
    id: str
    name: str
    short: str
    about: str
    number: str
    complete: bool
    source: dict
    checked: str
    sections: dict[str, Section] = field(default_factory=dict)

    def public(self) -> dict:
        return {k: getattr(self, k) for k in ("id", "name", "short", "about", "number", "complete", "source", "checked")} | {"count": len(self.sections)}


class Library:
    def __init__(self, folder: Path = DATA):
        self.acts: dict[str, Act] = {}
        for id_ in ACTS:
            raw = json.loads((folder / f"{id_}.json").read_text(encoding="utf-8"))
            rows = raw.pop("sections")
            act = self.acts[id_] = Act(**raw)
            act.sections = {r["n"]: Section(act=act, **r) for r in rows}

        table = json.loads((folder / "old_to_new.json").read_text(encoding="utf-8"))
        self.old, self.table_source = table["acts"], table["source"]
        for old, t in self.old.items():
            for n, refs in t["sections"].items():
                for ref in refs:
                    s = self.acts[t["new"]].sections[re.match(r"\d+", ref).group()]
                    if f"{old} {n}" not in s.replaces:
                        s.replaces.append(f"{old} {n}")

        self.all = [s for a in self.acts.values() for s in a.sections.values()]
        self._index()

    def _index(self) -> None:
        plain = aliases()
        self.counts = [
            Counter(tokens(f"{s.heading} {plain.get(s.ref, '')} " * 4 + " ".join(s.paras))) for s in self.all
        ]
        self.lengths = [sum(c.values()) for c in self.counts]
        self.average = sum(self.lengths) / len(self.lengths)
        seen: defaultdict[str, int] = defaultdict(int)
        for c in self.counts:
            for w in c:
                seen[w] += 1
        total = len(self.all)
        self.weight = {w: math.log(1 + (total - k + 0.5) / (k + 0.5)) for w, k in seen.items()}

    def scores(self, query: str, acts: set[str] | None = None) -> list[tuple[float, Section]]:
        """BM25, best first."""
        want, out = Counter(query_tokens(query)), []
        for s, count, length in zip(self.all, self.counts, self.lengths):
            if acts and s.act.id not in acts:
                continue
            norm = 1.4 * (0.4 + 0.6 * length / self.average)
            score = sum(self.weight[w] * count[w] * 2.4 / (count[w] + norm) for w in want if w in count)
            if score:
                out.append((score, s))
        return sorted(out, key=lambda x: -x[0])

    def search(self, query: str, act: str | None = None, limit: int = 12) -> list[Section]:
        # Sections that answer everyday questions come before technical ones that share the same words.
        everyday, want = aliases(), set(query_tokens(query))

        def named(s: Section) -> float:
            """How much of the heading the search covers: "theft" should find "Theft" first."""
            words = set(tokens(s.heading))
            return len(words & want) / max(len(words), 1)

        found = [(score * (1.3 if s.ref in everyday else 1) * (1 + 0.6 * named(s)), s) for score, s in self.scores(query, {act} if act else None)]
        if not found:
            return []
        found.sort(key=lambda x: -x[0])
        floor = found[0][0] * 0.3
        return [s for score, s in found[:limit] if score >= floor]

    def get(self, act: str, n: str) -> Section | None:
        a = self.acts.get(act)
        return a.sections.get(n.upper()) if a else None

    def neighbours(self, s: Section) -> tuple[str | None, str | None]:
        order = list(s.act.sections)
        i = order.index(s.n)
        return (order[i - 1] if i else None), (order[i + 1] if i + 1 < len(order) else None)

    def convert(self, old: str, number: str) -> dict | None:
        """Where an old section went. None if the old law had no such section."""
        t = self.old[old]
        m = re.fullmatch(r"(\d{1,3})\s?-?([A-Z]{0,2})((?:\s?\(\w{1,4}\))*)", number.strip(), re.I)
        if not m:
            return None
        n, sub = m[1] + m[2].upper(), re.sub(r"\s", "", m[3])
        refs = list(t["sections"].get(n + sub, []))
        # "376" covers rows listed as 376(1) and 376(2), and "420(1)" falls back to 420.
        if not refs:
            for k, v in t["sections"].items():
                if k.startswith(n + "("):
                    refs += [r for r in v if r not in refs]
        if not refs:
            refs = list(t["sections"].get(n, []))
        dropped = t["dropped"].get(n)
        if not refs and not dropped:
            return None
        new = self.acts[t["new"]]
        targets = [{"ref": r, "n": re.match(r"\d+", r).group(), "act": new.id} for r in refs or dropped["see"]]
        for x in targets:
            x["heading"] = new.sections[x["n"]].heading
        return {
            "old_act": old, "old_name": t["name"], "old_n": n + (sub if n + sub in t["sections"] else ""), "new_name": new.name, "new_short": new.short,
            "targets": targets, "dropped": not refs, "note": (dropped or {}).get("note") or None,
        }

    def references(self, text: str) -> tuple[list[dict], list[Section]]:
        """Sections named in the text: (old ones converted, current ones)."""
        old, new, t = [], [], text.lower()

        def numbers(names: str) -> list[tuple[str, str]]:
            sec = r"(?:\s*(?:,|-)?\s*(?:section|sec\.?|s\.|u/s|under section)?\s*)"
            lists = re.findall(rf"\b(?:{names}){sec}({SEVERAL})(?![\w%])", t)
            lists += re.findall(rf"(?<![\d.])({SEVERAL})\s*(?:of\s+)?(?:the\s+)?(?:{names})(?!\w)", t)
            return [pair for x in lists for pair in re.findall(NUMBER, x)]

        for name, pattern in OLD_NAMES.items():
            for n, sub in numbers(pattern):
                # "498 A" means 498A, but the a in "302 a man" is just a word.
                hit = self.convert(name, n + sub) or self.convert(name, n.split(" ")[0] + sub)
                if hit and hit not in old:
                    old.append(hit)
        for id_, pattern in NEW_NAMES.items():
            for n, _ in numbers(pattern):
                s = self.get(id_, re.sub(r"[\s-]", "", n))
                if s and s not in new:
                    new.append(s)
        bare = re.fullmatch(rf"\s*(?:section|sec\.?|s\.)?\s*{NUMBER}\s*", t)
        if bare and not old and not new:
            old = [h for name in self.old if (h := self.convert(name, bare[1] + bare[2]))]
            n = re.sub(r"[\s-]", "", bare[1])
            new = [s for a in self.acts if (s := self.get(a, n))]
        return old, new


@lru_cache(maxsize=1)
def library() -> Library:
    return Library()
