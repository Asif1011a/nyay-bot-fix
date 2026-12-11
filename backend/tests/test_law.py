import json
import re

import pytest

from app.law.library import ACTS, DATA, library
from app.law.retrieve import EXCERPT_CHARS, excerpt, gather, named_part, unchecked
from app.law.topics import TOPICS
from app.llm import law_block
from tests.test_api import FakeStream, completion, events, make

LAW = library()

# The number of sections each complete Act has.
COUNTS = {"bns": 358, "bnss": 531, "bsa": 170, "cpa": 107, "wages": 69, "dv": 37}

# Phrases taken from the Acts, for the sections people rely on most.
WORDING = {
    "bns/318": "shall be punished with imprisonment of either description for a term which may extend to seven years",
    "bns/85": "subjects such woman to cruelty shall be punished with imprisonment for a term which may extend to three years",
    "bnss/173": "irrespective of the area where the offence is committed, may be given orally or by electronic communication",
    "bnss/58": "twenty-four hours",
    "cpa/34": "where the value of the goods or services paid as consideration does not exceed one crore rupees",
    "cpa/69": "within two years from the date on which the cause of action has arisen",
    "wages/17": "shall be paid within two working days of his removal, dismissal, retrenchment or, as the case may be, his resignation",
    "ni/138": "within thirty days of the receipt of information by him from the bank",
    "ni/142": "within one month of the date on which the cause-of-action arises",
    "tpa/106": "by fifteen days notice",
    "rti/7": "within thirty days of the receipt of the request",
    "rti/19": "within ninety days from the date on which the decision should have been made",
    "dv/12": "within a period of sixty days from the date of its first hearing",
    "it/66D": "cheats by personation, shall be punished with imprisonment of either description for a term which may extend to three years",
    "lsa/12": "a woman or a child",
}

# Well-known pairs, entered by hand and independent of the imported table.
PAIRS = {
    "IPC": {"302": "103(1)", "304A": "106(1)", "304B": "80", "307": "109", "323": "115(2)", "354": "74", "354D": "78", "376": "64", "379": "303(2)",
            "406": "316(2)", "420": "318(4)", "468": "336(3)", "471": "340(2)", "498A": "85", "500": "356(2)", "504": "352", "506": "351(2)", "509": "79",
            "34": "3(5)", "120B": "61(2)", "279": "281", "411": "317(2)", "143": "189(2)"},
    "CrPC": {"41A": "35", "125": "144", "144": "163", "154": "173", "156": "175", "161": "180", "164": "183", "167": "187", "200": "223",
             "320": "359", "437": "480", "438": "482", "439": "483", "482": "528"},
    "IEA": {"25": "23(1)", "27": "23", "32": "26", "45": "39", "65B": "63", "101": "104", "114": "119"},
}


def test_every_act_is_complete_and_in_order():
    assert {k: len(LAW.acts[k].sections) for k in COUNTS} == COUNTS
    for act in COUNTS:
        assert list(LAW.acts[act].sections) == [str(i) for i in range(1, COUNTS[act] + 1)]
        assert LAW.acts[act].complete


def test_every_section_is_clean():
    for s in LAW.all:
        text = " ".join(s.paras)
        assert s.heading and s.heading[0].isupper() and len(s.heading) < 190, s.ref
        assert len(text) > 40 and not re.search(r"[\x00-\x1f�‖―]|GAZETTE|MGIPMR|<span|Subs\. by|Ins\. by|w\.e\.f", text), s.ref
        assert not re.search(r"\w-\s[a-z]{3,}sion", text), s.ref


@pytest.mark.parametrize("ref", WORDING)
def test_wording_of_key_sections(ref):
    assert WORDING[ref] in " ".join(LAW.get(*ref.split("/")).paras)


def test_changed_law_is_current_or_noted():
    assert "two years" in LAW.get("ni", "138").paras[0]  # one year before 2002
    private = next(p for p in LAW.get("rti", "8").paras if p.startswith("(j)"))
    assert private == "(j) information which relates to personal information."  # replaced in 2025
    for ref in ("cpa/34", "rti/8", "bns/106", "lsa/12"):
        assert LAW.get(*ref.split("/")).note, ref
    assert LAW.get("it", "66A") is None  # struck down in 2015


def test_topic_sections_exist():
    assert all(LAW.get(*ref.split("/")) for group in TOPICS.values() for ref in group)


@pytest.mark.parametrize("old, n, new", [(o, n, x) for o, d in PAIRS.items() for n, x in d.items()])
def test_old_sections_lead_to_the_new_law(old, n, new):
    refs = [t["ref"] for t in LAW.convert(old, n)["targets"]]
    assert any(r == new or r.startswith(new + "(") or r.split("(")[0] == new for r in refs), refs


def test_old_to_new_targets_exist_in_the_text():
    table = json.loads((DATA / "old_to_new.json").read_text(encoding="utf-8"))["acts"]
    for t in table.values():
        for refs in t["sections"].values():
            for ref in refs:
                n, sub = re.match(r"(\d+)(\(\w+\))?", ref).groups()
                paras = LAW.get(t["new"], n).paras
                assert not sub or any(p.startswith(sub) for p in paras), ref


def test_dropped_and_unknown_sections():
    gone = LAW.convert("IPC", "497")
    assert gone["dropped"] and gone["targets"] == [] and "2018" in gone["note"]
    assert LAW.convert("IPC", "124a")["targets"][0]["ref"] == "152"
    assert LAW.convert("IPC", "999") is None and LAW.convert("IPC", "x") is None


@pytest.mark.parametrize(
    "text, old, new",
    [
        ("My FIR says u/s 406, 420 IPC", ["406", "420"], []),
        ("sections 498A and 406 of the IPC", ["498A", "406"], []),
        ("498 A ipc", ["498A"], []),
        ("IPC 302 a man was killed", ["302"], []),
        ("certificate under 65B evidence act", ["65B"], []),
        ("bns 318(4)", [], ["bns/318"]),
        ("IT Act 66C and 66D", [], ["it/66C", "it/66D"]),
        ("I paid 420 rupees in 2019", [], []),
        ("the IPC was replaced in 2024", [], []),
    ],
)
def test_section_numbers_in_text(text, old, new):
    o, n = LAW.references(text)
    assert ([x["old_n"] for x in o], [s.ref for s in n]) == (old, new)


@pytest.mark.parametrize(
    "query, ref",
    [
        ("my boss has not paid my salary for two months", "wages/17"),
        ("police refused to register my complaint", "bnss/173"),
        ("how to file an FIR", "bnss/173"),
        ("anticipatory bail", "bnss/482"),
        ("cheque bounced what now", "ni/138"),
        ("eviction notice period for tenant", "tpa/106"),
        ("refund for defective phone", "cpa/39"),
        ("time limit for consumer complaint", "cpa/69"),
        ("no reply to my RTI", "rti/19"),
        ("free lawyer who is eligible", "lsa/12"),
        ("someone used my OTP and took money", "it/66C"),
        ("fake customer care call upi fraud", "it/66D"),
        ("husband and in-laws demand dowry", "bns/85"),
        ("protection order against husband", "dv/18"),
        ("whatsapp chat as evidence electronic record", "bsa/63"),
        ("stalking", "bns/78"),
        ("maintenance for wife and children", "bnss/144"),
        ("police kept him more than 24 hours", "bnss/58"),
    ],
)
def test_everyday_words_find_the_right_section(query, ref):
    assert ref in [s.ref for s in LAW.search(query)[:4]]


def test_every_section_page_can_start_a_question():
    """The website asks "About section 138 of the Negotiable Instruments Act, 1881: …"."""
    for act in LAW.acts.values():
        s = list(act.sections.values())[-1]
        _, named = LAW.references(f"About section {s.n} of the {act.name}: what does it mean for me")
        assert [x.ref for x in named] == [s.ref]


def test_focus_points_at_the_paragraph_that_matters():
    s = gather(LAW, ["wages"], ["payment of wages after removal, dismissal or resignation"], "x").sources[0]
    assert s.section.ref == "wages/17" and s.section.paras[s.focus].startswith("(ii) retrenched or has resigned")


def test_nonsense_finds_nothing():
    assert LAW.search("qwertyuiop zxcvb") == [] and LAW.search("मेरी जमा राशि") == []


def test_long_sections_are_shortened_for_the_ai_only():
    s = LAW.get("bns", "303")
    short = excerpt(s, "punishment for theft imprisonment fine")
    assert len(short) <= EXCERPT_CHARS * 2 and "Whoever commits theft shall be punished" in short and "[…]" in short


def test_sources_follow_the_plan_and_named_sections():
    found = gather(LAW, ["wages"], ["time limit for payment of wages"], "सैलरी नहीं मिली")
    assert found.sources[0].section.ref == "wages/17" and {s.section.act.id for s in found.sources} == {"wages"}
    found = gather(LAW, ["police"], ["cheating"], "My FIR says 420 IPC")
    assert found.sources[0].section.ref == "bns/318" and found.converted[0]["old_n"] == "420"
    assert len(found.sources) <= 5 and len({s.id for s in found.sources}) == len(found.sources)


def test_section_numbers_we_never_supplied_are_flagged():
    found = gather(LAW, ["cheque"], ["dishonour of cheque"], "cheque bounced")
    ok = "Under section 138 you must send a notice [S1]. Section 142 sets the court."
    assert unchecked(ok, found, "") == []
    assert unchecked("Section 421 and section 138 apply.", found, "") == ["421"] or "421" in " ".join(LAW.get("ni", "143A").paras)
    assert unchecked("Use section 999.", found, "") == ["999"]
    assert unchecked("धारा 998 लागू है।", found, "") == ["998"]
    assert unchecked("Section 999 is what you asked about.", found, "what is section 999") == []


def ask(api, question="cheque bounced", **extra):
    return events(api.post("/api/ask", json={"question": question, **extra}))


def test_answer_starts_with_the_exact_law_text():
    plan = {"topics": ["cheque"], "search": ["dishonour of cheque"]}
    api, provider = make(FakeStream(["Send a notice [S1]."]), plan=plan)
    got = ask(api)
    first = got[0]["sources"][0]
    assert got[0]["type"] == "sources" and (first["id"], first["act"], first["n"]) == ("S1", "ni", "138")
    assert first["paras"] == LAW.get("ni", "138").paras
    system = provider.calls[-1]["messages"][0]["content"]
    assert "[S1] Negotiable Instruments Act, 1881, section 138" in system
    assert got[-1] == {"type": "done", "cut_short": False, "unchecked": []}


def test_invented_section_is_reported():
    api, _ = make(FakeStream(["Section ", "987 says so."]))
    assert ask(api)[-1]["unchecked"] == ["987"]


def test_old_tags_are_removed_from_history():
    api, provider = make(FakeStream(["ok"]))
    ask(api, history=[{"role": "user", "content": "a"}, {"role": "assistant", "content": "Pay it [S1][S2, S3]【S4】."}])
    assert provider.calls[-1]["messages"][2]["content"] == "Pay it."


@pytest.mark.parametrize("plan", [None, "not json", {"topics": ["made up"], "search": []}, {"topics": [], "search": []}])
def test_a_bad_plan_does_not_stop_the_answer(plan):
    api, _ = make(FakeStream(["ok"]), plan=plan)
    got = ask(api)
    assert got[0]["sources"][0]["act"] == "ni" and got[-1]["type"] == "done"


def test_no_matching_law_is_stated_to_the_ai():
    api, provider = make(FakeStream(["ok"]), plan={"topics": [], "search": []})
    assert ask(api, "xyzzy")[0]["sources"] == []
    assert "None found" in provider.calls[-1]["messages"][0]["content"]


def test_prompt_fits_the_token_allowance():
    """About 8,000 tokens a minute, including 2,500 kept for the answer."""
    plan = {"topics": ["police", "domestic_violence"], "search": ["cruelty by husband", "information cognizable offence", "protection order"]}
    api, provider = make(FakeStream(["ok"]), plan=plan)
    ask(api, "x " * 400, history=[{"role": "user", "content": "y" * 3900}])
    assert sum(len(m["content"]) for m in provider.calls[-1]["messages"]) / 4 < 5500


def test_library_endpoints():
    api, provider = make(completion("{}"))
    acts = api.get("/api/law").json()["acts"]
    assert [a["id"] for a in acts] == list(ACTS) and all(a["source"]["url"].startswith("https://") for a in acts)
    assert len(api.get("/api/law/bns").json()["sections"]) == 358
    s = api.get("/api/law/bns/318").json()
    assert (s["heading"], s["previous"], s["next"]) == ("Cheating", "317", "319") and "IPC 420" in s["replaces"]
    assert api.get("/api/law/it/66d").json()["n"] == "66D"
    assert "max-age" in api.get("/api/law/bns/318").headers["cache-control"]
    for path in ("/api/law/zzz", "/api/law/bns/999", "/api/law/..%2fconfig"):
        assert api.get(path).status_code == 404
    assert provider.calls == []  # the library never needs the AI


def test_library_search():
    api, _ = make()
    search = lambda q, **k: api.post("/api/law/search", json={"query": q, **k}).json()
    assert search("IPC 420")["converted"][0]["targets"] == [{"ref": "318(4)", "n": "318", "act": "bns", "heading": "Cheating"}]
    assert search("salary not paid")["sections"][0]["act"] == "wages"
    assert {s["act"] for s in search("notice", act="tpa")["sections"]} == {"tpa"}
    assert search("zzzzz") == {"converted": [], "sections": []}
    assert api.post("/api/law/search", json={"query": "x" * 201}).status_code == 422
    assert api.post("/api/law/search", json={"query": "x", "act": "../x"}).status_code == 422


def test_the_exact_part_an_old_section_became_is_always_sent():
    """Old 420 is 318(4), up to seven years. Trimming once left only 318(2), up to three, and the AI said three."""
    found = gather(library(), ["police"], ["cheating punishment"], "A case against me under section 420 IPC")
    first = found.sources[0]
    assert first.section.n == "318" and ">> (4) Whoever cheats and thereby dishonestly induces" in first.excerpt
    assert "seven years" in first.excerpt and first.section.paras[first.focus].startswith("(4)")


def test_every_converted_part_of_a_section_can_be_found():
    """A part the old-to-new table names must exist in the new Act's text."""
    lib, missing = library(), []
    for old, rows in lib.old.items():
        for number in rows["sections"]:
            for t in (lib.convert(old, number) or {"targets": []})["targets"]:
                section = lib.get(t["act"], t["n"])
                if section and re.match(r"\d+\(\d+\)", t["ref"]) and named_part(section, t["ref"]) is None:
                    missing.append((old, number, t["ref"]))
    assert not missing, missing[:20]


def test_rent_answers_are_told_what_the_library_lacks():
    assert "state's law may change the answer" in law_block(gather(library(), ["rent"], ["security deposit"], "my deposit"))
    assert "state's law" not in law_block(gather(library(), ["cheque"], ["dishonour of cheque"], "cheque"))
