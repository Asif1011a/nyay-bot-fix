from types import SimpleNamespace as NS

import httpx
import openai
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.llm import LLM
from app.main import create_app

AUDIO = b"\x1aE\xdf\xa3" + b"0" * 2000


def piece(text, silence=0.01, sure=-0.2):
    return NS(text=text, no_speech_prob=silence, avg_logprob=sure)


def client_for(reply):
    calls = []

    async def create(**k):
        calls.append(k)
        if isinstance(reply, Exception):
            raise reply
        return reply

    settings = Settings(api_key="test", per_minute=100)
    llm = LLM(settings)
    llm._client = NS(audio=NS(transcriptions=NS(create=create)))
    return TestClient(create_app(settings, llm)), calls


def post(client, audio=AUDIO, kind="audio/webm;codecs=opus", language="Hindi"):
    return client.post(f"/api/hear?language={language}", content=audio, headers={"Content-Type": kind})


@pytest.mark.parametrize("language, code", [("English", "en"), ("Hindi", "hi"), ("Tamil", "ta")])
def test_returns_the_words_in_the_chosen_language(language, code):
    client, calls = client_for(NS(text="", segments=[piece(" मकान मालिक"), piece(" पैसे नहीं दे रहा")]))
    r = post(client, language=language)
    assert r.json() == {"text": "मकान मालिक पैसे नहीं दे रहा"}
    assert calls[0]["language"] == code
    assert calls[0]["file"] == ("speech.webm", AUDIO)
    assert r.headers["cache-control"] == "no-store"


def test_iphone_recordings_work():
    client, calls = client_for(NS(text=" Hello ", segments=None))
    assert post(client, kind="audio/mp4").json() == {"text": "Hello"}
    assert calls[0]["file"][0] == "speech.mp4"


def test_invented_words_on_silence_are_dropped():
    client, _ = client_for(NS(text="Thank you.", segments=[piece("Thank you.", silence=0.9, sure=-1.1)]))
    r = post(client)
    assert (r.status_code, r.json()["error"]["code"]) == (422, "silent")


def test_quiet_but_clear_speech_is_kept():
    client, _ = client_for(NS(text="x", segments=[piece("वेतन नहीं मिला", silence=0.8, sure=-0.2)]))
    assert post(client).json() == {"text": "वेतन नहीं मिला"}


def test_bad_recordings_never_reach_the_provider():
    client, calls = client_for(NS(text="x", segments=None))
    assert post(client, kind="image/png").status_code == 422
    assert post(client, audio=b"tiny").status_code == 422
    assert post(client, language="Klingon").status_code == 422
    assert post(client, audio=b"0" * (3 * 1024 * 1024 + 1)).status_code == 413
    assert calls == []


def test_provider_errors_are_safe_to_show():
    request = httpx.Request("POST", "https://x")
    busy = openai.RateLimitError("secret", response=httpx.Response(429, request=request, headers={"retry-after": "9"}), body=None)
    client, _ = client_for(busy)
    r = post(client)
    assert r.status_code == 429 and r.json()["error"]["retry_after"] == 9 and "secret" not in r.text
