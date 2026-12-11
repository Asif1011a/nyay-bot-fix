# Clearstand

Plain-language legal information for people in India, in English, Hindi and Tamil. Type or say what happened and see what the law says about it, word for word, with clear next steps.

Clearstand gives legal information. It is not a lawyer and does not replace one. Free legal aid in India: **15100**.

## What it does

- **Ask.** Describe a problem, answer a few short questions, and get an answer with the sections of law beside it. Section numbers that cannot be matched to the law are flagged.
- **Cases.** Save an answer as a case with steps, evidence, a timeline and key dates worked out from the law. Download a summary for a lawyer.
- **Documents.** Fill in a legal notice, police complaint, consumer complaint, RTI application or cheque-bounce notice. Download it as PDF or Word in any of the three languages.
- **Explain a document.** Add a photo or PDF of a notice and see what it says, which dates matter and whether it looks like a scam. Each point quotes the document.
- **Law library.** Search 11 Acts, or type an old IPC, CrPC or Evidence Act number to find the section that replaced it.
- **Voice.** Speak instead of typing, and have answers read aloud.

## Run it

You need Python 3.10 or newer, Node.js 22 or newer, and an API key from [Groq](https://console.groq.com/keys).

**1. API** (PowerShell, from the project folder)

```powershell
cd backend
py -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
Copy-Item .env.example .env   # then put your key in .env
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

**2. Website** (in a second window)

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Without a key, the Law library and Documents still work; Ask, Explain and voice input do not.

## Test it

```powershell
cd backend; .venv\Scripts\python -m pytest
cd frontend; npm test; npm run build
```

## Put it online

The API runs on Render and the website on Vercel.

1. **Render.** Choose New > Blueprint and pick this repository. `render.yaml` sets everything up and asks for `LLM_API_KEY` and `ALLOWED_ORIGINS` (the address of your website).
2. **Vercel.** Import this repository and leave the root folder as it is. Add one environment variable, `VITE_API_URL`, with the address Render gave you and no slash at the end. `vercel.json` does the rest.
3. Open `https://<your-api>/api/health`. It should say `"ai_ready": true`.

`DAILY_LIMIT` in the API settings caps AI requests from all visitors together, so it also caps your AI bill. Counts are kept in memory, so run a single copy of the API.

## Layout

| Path | What it holds |
|---|---|
| `backend/app/main.py` | API routes |
| `backend/app/llm.py` | Calls to the AI provider |
| `backend/app/prompts.py` | Instructions given to the AI |
| `backend/app/papers.py` | Reads photos of documents and explains them |
| `backend/app/voice.py` | Turns speech into text |
| `backend/app/export.py` | Makes PDF and Word files |
| `backend/app/law/library.py` | Search, section lookup and old-to-new conversion |
| `backend/app/law/retrieve.py` | Chooses the sections for an answer and flags section numbers the AI was not given |
| `backend/app/law/data` | The text of the law |
| `backend/app/limits.py` | Visitor limits and request size limits |
| `backend/.env.example` | Every setting, explained |
| `frontend/src/pages` | Screens |
| `frontend/src/styles.css` | Colours, type and spacing |
| `frontend/src/locales` | Hindi and Tamil text |
| `frontend/src/lib/documents.ts` | Document templates in three languages |
| `frontend/src/lib/dates.ts` | Time limits and the sections they come from |
| `frontend/src/data/helplines.ts` | Helpline numbers, with the official site each was checked against |

### Changing text

Write English in the code inside `t('...')`, then add the same sentence to `locales/hi.ts` and `locales/ta.ts`. `npm test` fails if a sentence has no translation, or if a number or a gap such as `{date}` goes missing.

## The law it holds

| Act | Held |
|---|---|
| Bharatiya Nyaya Sanhita, Nagarik Suraksha Sanhita and Sakshya Adhiniyam, 2023 | All sections (schedules left out) |
| Consumer Protection Act, 2019; Code on Wages, 2019; Domestic Violence Act, 2005; Legal Services Authorities Act, 1987 | All sections |
| Right to Information Act, Negotiable Instruments Act, Transfer of Property Act, Information Technology Act | The sections people need most |

The text of the Acts is in English. State rent laws and court cases are not included.

## Before a public launch

- Have someone with legal training check the document templates, the time limits and a sample of answers.
- Have native speakers check the Hindi and Tamil. They were written with AI help.
- Compare the Act text with [India Code](https://www.indiacode.nic.in/). Each file in `backend/app/law/data` names its source and the date it was checked, and some sources are not government sites.
- Check the helpline numbers again.

## Privacy

The API stores nothing and never logs questions, answers, recordings or keys. Questions, photos and recordings go to the AI provider set in `.env`. Cases and drafts stay in the visitor's browser.
