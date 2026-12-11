"""Turns a short recording into text. The recording is passed on and never stored."""

import openai

from .errors import ServiceError
from .llm import LLM, translate

# What browsers record, and the file name the provider needs to recognise it.
KINDS = {"audio/webm": "speech.webm", "audio/mp4": "speech.mp4", "audio/ogg": "speech.ogg"}

# A few likely words, so that the words come back in the right script and spelling.
SPEECH = {
    "English": ("en", "Landlord, deposit, FIR, police station, salary, cheque bounce, consumer complaint, legal notice."),
    "Hindi": ("hi", "मकान मालिक, जमा राशि, एफआईआर, पुलिस थाना, वेतन, चेक बाउंस, उपभोक्ता शिकायत, कानूनी नोटिस।"),
    "Tamil": ("ta", "வீட்டு உரிமையாளர், முன்பணம், எஃப்ஐஆர், காவல் நிலையம், சம்பளம், காசோலை, நுகர்வோர் புகார், சட்ட அறிவிப்பு."),
}


def _heard(segment) -> bool:
    """On silence the model invents phrases such as "Thank you". It marks those as unlikely to be speech."""
    return not (getattr(segment, "no_speech_prob", 0) > 0.6 and getattr(segment, "avg_logprob", 0) < -0.7)


async def hear(llm: LLM, audio: bytes, kind: str, language: str) -> str:
    name = KINDS.get(kind.split(";")[0].strip().lower())
    if not name or len(audio) < 500:
        raise ServiceError(422, "invalid", "That recording could not be used. Please try again.")
    code, hint = SPEECH[language]
    try:
        result = await llm.client.audio.transcriptions.create(
            model=llm.settings.speech_model, file=(name, audio), language=code, prompt=hint, temperature=0, response_format="verbose_json"
        )
    except openai.BadRequestError:
        raise ServiceError(422, "invalid", "That recording could not be used. Please try again.") from None
    except openai.OpenAIError as exc:
        raise translate(exc) from None
    segments = getattr(result, "segments", None)
    text = result.text if segments is None else "".join(s.text for s in segments if _heard(s))
    text = text.strip()[:4000]
    if not text or text == hint:
        raise ServiceError(422, "silent", "We could not hear any words. Move closer and try again.")
    return text
