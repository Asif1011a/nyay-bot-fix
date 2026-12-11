"""The sections that matter most for each topic, with the plain words people use
for them. These words only help search find a section. They are never shown as law."""

TOPICS: dict[str, dict[str, str]] = {
    "rent": {
        "tpa/105": "what is a lease rent agreement",
        "tpa/106": "notice period to vacate evict tenant eviction notice fifteen days leave the house",
        "tpa/107": "rent agreement registered written eleven months registration",
        "tpa/108": "landlord tenant rights duties repairs security deposit damage wear and tear return possession",
        "tpa/111": "when does tenancy end lease expiry termination evict",
        "tpa/114": "evicted for unpaid rent arrears pay to stop eviction",
        "tpa/116": "tenant staying after lease ends holding over",
    },
    "wages": {
        "wages/5": "minimum wage paid less than minimum salary",
        "wages/15": "how salary must be paid cash bank",
        "wages/17": "salary not paid unpaid salary withheld salary late not paid delayed full and final settlement after resigning dismissed two days last salary",
        "wages/18": "salary cut deduction company deducted money",
        "wages/45": "complaint claim for unpaid salary recover wages authority time limit three years",
        "wages/54": "penalty punishment for employer not paying",
        "wages/59": "who must prove salary was paid",
    },
    "consumer": {
        "cpa/2": "who is a consumer defect deficiency in service meaning",
        "cpa/34": "where to file consumer complaint which district commission court",
        "cpa/35": "how to file consumer complaint online fee",
        "cpa/38": "how consumer complaint is decided time taken lab test procedure",
        "cpa/39": "refund replacement compensation defective phone product what can commission order",
        "cpa/69": "time limit to file consumer complaint two years late",
        "cpa/84": "manufacturer liable defective product injury",
        "cpa/89": "false misleading advertisement punishment",
    },
    "cyber": {
        "it/66C": "otp password stolen identity theft sim swap account hacked",
        "it/66D": "online fraud upi scam fake call fake customer care phishing cheating by phone",
        "it/66E": "private photos shared without consent nude images",
        "it/66": "hacking account hacked",
        "it/67": "obscene messages posted online",
        "it/67A": "sexual video shared online",
        "bns/318": "cheating fraud scam lost money duped 420",
        "bns/319": "pretending to be someone else fake identity impersonation",
        "bns/308": "blackmail extortion sextortion threatening to leak photos",
        "bns/77": "secret photos recording voyeurism private video",
        "bns/78": "stalking following messaging again and again online",
    },
    "domestic_violence": {
        "dv/3": "what counts as domestic violence abuse economic emotional verbal",
        "dv/12": "how to apply for protection against husband file domestic violence case",
        "dv/17": "right to live in the house shared household thrown out of home",
        "dv/18": "protection order stop husband from contact",
        "dv/19": "residence order stay in matrimonial home",
        "dv/20": "money maintenance expenses from husband monetary relief",
        "dv/21": "custody of children",
        "dv/31": "husband broke protection order",
        "bns/85": "498a cruelty husband in-laws harassment dowry demand",
        "bns/86": "meaning of cruelty dowry harassment",
        "bns/80": "dowry death",
        "bnss/144": "maintenance wife children parents monthly money alimony",
    },
    "police": {
        "bnss/173": "fir file police complaint first information report police refused to register complaint zero fir copy free e-fir",
        "bnss/175": "police not investigating magistrate order investigation after refusal",
        "bnss/223": "private complaint to magistrate directly",
        "bnss/35": "arrest without warrant notice to appear 41a",
        "bnss/38": "right to meet lawyer during questioning",
        "bnss/47": "told reason grounds of arrest right to bail",
        "bnss/48": "police must inform family relative of arrest",
        "bnss/58": "twenty-four hours custody produced before magistrate detention limit",
        "bnss/43": "how arrest is made women arrest at night handcuff",
        "bnss/179": "police summon witness women called to police station",
        "bnss/187": "remand custody default bail sixty ninety days charge sheet not filed",
        "bnss/478": "bail bailable offence right to bail",
        "bnss/480": "bail non-bailable offence regular bail",
        "bnss/482": "anticipatory bail before arrest",
        "bnss/528": "quash fir high court inherent powers",
        "bnss/359": "compromise settle criminal case compounding",
    },
    "cheque": {
        "ni/138": "cheque bounce bounced cheque punishment notice thirty days fifteen days",
        "ni/139": "presumption cheque given for debt",
        "ni/142": "cheque bounce complaint time limit one month which court",
        "ni/143A": "interim compensation twenty percent cheque case",
        "ni/147": "settle cheque bounce case compromise",
        "ni/148": "appeal deposit cheque case",
    },
    "rti": {
        "rti/6": "how to file rti application fee reasons",
        "rti/7": "rti time limit thirty days reply forty-eight hours",
        "rti/8": "rti refused exempt information",
        "rti/19": "rti first appeal second appeal no reply",
        "rti/18": "rti complaint to information commission",
        "rti/20": "penalty on officer for not replying rti",
    },
    "evidence": {
        "bsa/63": "whatsapp chat screenshot call recording video electronic evidence certificate 65b",
        "bsa/61": "are digital records accepted in court",
        "bsa/39": "expert opinion handwriting",
    },
    "legal_aid": {
        "lsa/12": "free lawyer who can get free legal aid eligible women",
        "lsa/13": "how to get free lawyer",
        "lsa/19": "lok adalat what is it",
        "lsa/21": "lok adalat award final refund of court fee",
    },
}

# Extra laws worth searching for a topic, beyond the ones its key sections come from.
WIDER = {"cyber": {"bnss"}, "domestic_violence": {"lsa"}, "police": {"bns", "bsa"}, "cheque": {"bns"}}


def aliases() -> dict[str, str]:
    return {ref: words for group in TOPICS.values() for ref, words in group.items()}


def topic_acts(topics: list[str]) -> set[str]:
    out: set[str] = set()
    for t in topics:
        out |= {ref.split("/")[0] for ref in TOPICS.get(t, {})} | WIDER.get(t, set())
    return out
