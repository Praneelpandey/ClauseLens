# ClauseLens

Review rental agreements, offer letters and loan documents in English, Hindi or Gujarati. ClauseLens shows your own pages, ties a red thread between clauses that contradict each other, and lets you drag to the month you might leave to see what it would cost. It also suggests revisions. **This is not legal advice.** Compare findings with the original agreement before relying on them.

## Run on Windows

Use Python 3.11+ and Node 22.12+. For a fresh checkout, run these setup commands in PowerShell from the project folder. Skip setup if the virtual environment and Node dependencies are already installed.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
```

Build the frontend before starting FastAPI so it can serve the built files.

```powershell
npm.cmd run build
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8765
```

Open http://127.0.0.1:8765 and select **See an example**. The two-page lease and its findings are prewritten. The four manual actions work offline in the sample. **Ask Gemma** always needs network access and a server key, even on the sample.

For live use, set `GEMINI_API_KEY` or `GOOGLE_API_KEY` in the server environment or local `.env` and restart FastAPI. Live review sends page images and transcripts to Google's Gemini API. Asking a question sends the question, pages, findings and any confirmed date. Keep the key on the server.

Run offline tests with `.\.venv\Scripts\python.exe -m unittest discover -s tests -v`. The tests mock model responses.

## How Gemma 4 is used

- **Multimodal input** — The browser converts photos to JPEG with a maximum long side of 2,000 pixels. PDFs upload unchanged. FastAPI renders PDF pages and prepares JPEGs. `gemma-4-26b-a4b-it` transcribes each page and returns a bounding box for every clause. Those boxes place the highlights and the red thread on the page image. If a box is missing or invalid, the text and finding are kept without a highlight. The server sends up to three requests in parallel and preserves page order.
- **Long context** — Both audit models review all numbered transcripts together with a checklist for the agreement type. Either model can flag conflicting terms across pages. The server keeps a contradiction flag only when matching quotes survive on at least two pages.
- **Structured output** — Both models receive the report schema in the prompt and use `response_mime_type: application/json`. The 26B model uses only the prompt schema on every attempt. The 31B model also sends `response_json_schema` initially and drops that field on retry after a 400 or 504. Pydantic validates the report, with one correction attempt for invalid JSON or schema errors. The server drops quotes that fail a normalized substring check on the cited transcript and removes findings left without evidence.
- **Early-exit slider** — The rental review also extracts rent, deposit, lock-in and rent increase. The slider appears only if the rent and lock-in are found, and rent and deposit amounts must appear as numbers in the transcript. The browser does the arithmetic without another Gemma call.
- **Who it favours** — The same review compares up to five terms side by side for the signer and the other party. Rows whose quote is not on the cited page are dropped.
- **Practice conversation** — `gemma-4-26b-a4b-it` plays the landlord, employer or lender in the review language, returns a private coaching tip, and names the findings it agrees to change. The server discards unknown finding IDs. Typing always works. Speaking and listening depend on the browser and its installed voices.
- **Function calling** — `gemma-4-26b-a4b-it` can select one tool in AUTO mode for a question or ask for clarification. Live manual actions request the selected tool in ANY mode and compare validated arguments with the form. Python calculates costs, formats redlines, drafts email or creates an ICS file. Requested Hindi or Gujarati email translations use the same 26B model. Reminders require a matching confirmed date. No email is sent or calendar event scheduled automatically.

## Early-exit example

In the sample, open **Cost calculator** and select **Create**. Leaving after four months at ₹12,000 per month costs ₹48,000 in rent. Assuming the six-month forfeiture clause applies, the deposit adds ₹30,000 for a total of ₹78,000. The sample does not specify remaining rent as payable.

To test a different agreement, set the rent increase to 0%, lock-in to 11 months, stay to 4 months and deposit to ₹30,000. Check both early-exit charges. The seven remaining months add ₹84,000. Extra cost is ₹114,000 and total cost is ₹162,000.

Rent compounds after each increase interval, 12 months by default. Blank months stayed means the full term. Each checked charge applies only before the lock-in ends. A missing forfeited amount leaves the deposit loss, extra cost and total unknown. Refundable deposits, partial forfeitures and other fees are excluded. Check the assumptions against the pages, especially when terms conflict. AUTO extraction can miss or misread amounts.

## Asking for changes

Select **Ask for this change** on a finding to cut its thread and add the suggested wording to an editable message. The message is built in the browser in the review language. **Open in WhatsApp** opens WhatsApp with the text filled in. Nothing is sent until the user picks a contact and sends it.

## 3D scroll story

The home page explains the product with a scroll-driven 3D scene (`src/world.js`, built with [three.js](https://threejs.org), MIT licence). Every model is made in code. It loads separately from the rest of the page, and drawn steps replace it where WebGL is missing or reduced motion is on. **Save as PDF** on a result prints a clean copy.

## iPhone app

`ios/` is a small SwiftUI app. It scans pages with Apple's document camera, which finds the edges and straightens each page, then hands them to the ClauseLens web screens. Downloads open the iOS share sheet. It asks for the address of a running ClauseLens server and holds no API key.

Build and install it from Linux or WSL with [xtool](https://xtool.sh): `cd ios`, then `xtool dev`. The iPhone must be able to reach the server.

## Limits and timing

Upload up to 20 pages and 12 MB total after browser processing. Use unlocked PDFs or browser-readable JPEG, PNG or WebP photos. The server rejects individual input images above 40 megapixels. Transcription can miss text, and matching a quote to a transcript cannot establish that the original was read correctly. Highlights depend on positions Gemma reports and can be slightly off on tilted photos.

`POST /api/audit` returns a `stages` array with stage names, model IDs and elapsed seconds. The UI uses `POST /api/audit-stream` for progress and shows the same timings on live reports. Transcription includes server page preparation. Agreement review includes report validation and quote checks. Browser preparation and upload time are separate.

All calls use minimal thinking. Pages share a 300-second transcription budget. Each page gets up to 12 attempts on 26B for transient errors, with jittered backoff capped at four seconds, then one on 31B. That cycle repeats until the budget runs out. Review has a separate 240-second budget including validation repairs. The server starts `gemma-4-31b-it` and `gemma-4-26b-a4b-it` concurrently with the same review prompt. The first Pydantic-valid report goes through evidence verification, and the review stage shows which model supplied it. Each review model retries for up to 90 attempts within that budget. Tool selection, translation and practice replies each have 120 seconds and up to 40 attempts.

Each server process keeps up to 128 successful page transcripts in memory by image hash. The browser stores the last successful live report, including extracted text and page images when they fit, in localStorage until replaced or site data is cleared. Samples and failed audits leave it unchanged.

For a single-origin deployment, serve FastAPI with the built `dist` directory. A separate static frontend needs to proxy `/api/*` to FastAPI and support streaming for live progress.
