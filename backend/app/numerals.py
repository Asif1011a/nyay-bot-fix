"""Compare the numbers in two texts. A changed number is a changed fact."""

import re
import unicodedata

WORDS = "zero one two three four five six seven eight nine ten eleven twelve".split()
LARGER = {"fifteen": "15", "twenty": "20", "thirty": "30", "sixty": "60", "ninety": "90", "hundred": "100"}


def numbers(text: str) -> set[str]:
    """Every number, with Hindi and Tamil digits made plain and separators removed."""
    plain = "".join(str(unicodedata.digit(c)) if c.isdigit() and unicodedata.digit(c, None) is not None else c for c in text)
    return {re.sub(r"[,.]", "", n).lstrip("0") for n in re.findall(r"\d[\d,.]*", plain)} - {""}


def spelled(text: str) -> set[str]:
    """Numbers written as English words, as digits."""
    found = set(re.findall(r"[a-z]+", text.lower()))
    return {str(i) for i, w in enumerate(WORDS) if w in found} | {n for w, n in LARGER.items() if w in found}


def faithful(draft: str, translation: str) -> bool:
    """Whether a translation kept every part, every number and every source tag of the draft."""
    tags = lambda t: set(re.findall(r"\bS\d+\b", t))
    heads = lambda t: len(re.findall(r"^## ", t, flags=re.M))
    steps = lambda t: len(re.findall(r"^\d+\. ", t, flags=re.M))
    before, after = numbers(draft), numbers(translation)
    # Models sometimes slip in a word from a third language, such as Vietnamese.
    foreign = re.search(r"[^\W\d_a-zA-Z\u0900-\u097f\u0b80-\u0bff]", translation)
    return (
        not foreign
        and not translation.lstrip().startswith("#")
        and (heads(draft), steps(draft), tags(draft)) == (heads(translation), steps(translation), tags(translation))
        and before <= after
        and after <= before | spelled(draft)
        # A Hindi or Tamil version this much shorter has lost something.
        and len(translation) > 0.6 * len(draft)
    )
