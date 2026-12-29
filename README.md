# ClauseLens

A mobile-first React and FastAPI agreement reviewer for HACKCEMBER. Start with **Open sample review** for a two-page lease in English, Hindi or Gujarati. The sample uses clearly labelled fixture data. Uploaded agreements always use the hosted Gemma models.

## Run on Windows

From this directory, with Node 22.12+ and Python 3.11+ installed:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
npm.cmd run build
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8765
```

Open http://127.0.0.1:8765. Add your key to the local .env file and restart the server for live uploads. The key stays on the backend. The server keeps document contents in request memory. Selected pages are sent to Google for live review.

## Review flow

FastAPI rasterises PDFs and normalises photos. Gemma 4 26B transcribes each page. Gemma 4 31B receives all transcribed pages in one audit request with the agreement-specific fair-practice checklist. The API requests schema-constrained JSON and retries with the schema in the prompt if the provider rejects that configuration. Pydantic validates the result and the backend checks cited quotes against the transcript. Review indicators are heuristics, not legal findings.

In live mode, action buttons request native Gemma tool calls. Only the selected action and user-confirmed parameters are accepted. Demo actions use the same local implementations without a model call. The cost calculator assumes annual compounded escalation, starting after month 12. Calendar reminders use the user-confirmed date.

## Deployment

Deploy the FastAPI service with the built dist directory for a single origin. For a separate Vercel static frontend, use the Vite preset and configure a rewrite for /api/* to your deployed FastAPI origin. Keep API credentials on that service.

