# ClauseLens

**AI that finds the traps in your agreement before you sign.**

Page 1 of a rent agreement can say your deposit is fully refundable. Page 3 can say you lose all of it if you leave early. ClauseLens reads photos of the whole agreement, ties a red thread between clauses that contradict each other, and helps you ask for a fair change.

Built for HACKCEMBER'26 at Parul University with **Gemma 4**.

| A real check of photographed pages | The 3D story on the home page |
| --- | --- |
| ![The iPhone app shows a result for three photographed pages, with a red thread joining clauses that contradict each other](docs/result.gif) | ![Scrolling through a 3D scene: a phone scans an agreement, a lens compares clauses, coins fall and a message is sent](docs/story.gif) |

The agreement in the recording is fictional and was made for testing.

> ClauseLens is not legal advice. Compare every finding with the original agreement.

## What you get

- **Contradictions across pages**, joined by a red thread on your own photos
- **The cost of leaving early**, in rupees, with a slider for the month you might leave
- **Who each term favours**, side by side
- **English, Hindi or Gujarati** explanations
- **A message asking for changes**, ready to copy or open in WhatsApp
- **A practice conversation**, where Gemma plays the landlord, employer or lender and coaches you
- **Tools** that calculate costs, write a redline, draft an email or create a calendar reminder

It works with rental agreements, offer letters and loan documents.

## How it works

```mermaid
flowchart LR
  A["Photos or PDF"] --> B["Gemma 4 26B reads each page<br/>and locates every clause"]
  B --> C["Gemma 4 31B and 26B<br/>review the whole agreement"]
  C --> D["Python checks every quote<br/>against the page text"]
  D --> E["Red thread, costs<br/>and suggested changes"]
```

1. **Read.** `gemma-4-26b-a4b-it` transcribes each page image and returns a box for each clause.
2. **Compare.** `gemma-4-31b-it` and `gemma-4-26b-a4b-it` review all pages together at the same time. The first valid report is used.
3. **Check.** Python removes any quote it cannot find on the cited page. A contradiction needs matching quotes from at least two pages.
4. **Act.** Gemma function calling picks one of four tools. Python does the calculations.

Gemma 4 is the only AI model used. [Read the technical details](docs/how-it-works.md), including retries, limits and timing.

## Run it on Windows

You need Python 3.11+, Node 22.12+ and a [Gemini API key](https://aistudio.google.com/apikey).

```powershell
git clone https://github.com/Praneelpandey/ClauseLens.git
cd ClauseLens
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
npm.cmd run build
```

Create a file named `.env` in the project folder. Git ignores it, and the key stays on the server.

```text
GEMINI_API_KEY=your_key_here
```

Start ClauseLens, then open http://127.0.0.1:8765.

```powershell
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8765
```

**No key?** Select **See an example** to explore a prewritten sample. Anything that asks Gemma needs a key.

## Run the tests

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

The tests use mock model responses, so they need no key or network.

## iPhone app

`ios/` is a small SwiftUI app. It scans pages with Apple's document camera, straightens them, and hands them to ClauseLens. It asks for the address of a running ClauseLens server and holds no API key.

Build and install it from Linux or WSL with [xtool](https://xtool.sh): `cd ios`, then `xtool dev`. The iPhone must be able to reach the server.

## Privacy

- Page images and text are sent to Google's Gemini API for live checks.
- ClauseLens has no database. The server keeps up to 128 recent page transcripts in memory until it restarts.
- Your last result is saved in your own browser.
- Nothing is sent to your landlord until you send it yourself.

## Built with

Gemma 4, Google Gen AI SDK, FastAPI, Pydantic, React, Vite, [three.js](https://threejs.org) and SwiftUI.

## Limits

- Up to 20 pages and 12 MB per check.
- Gemma can misread a page or miss a problem. Matching a quote to the transcript cannot prove that the photo was read correctly.
- Highlights can be slightly off on tilted photos.
