# SocialDash

**Creator analytics and audience insights for YouTube, Twitch, Bluesky, Mastodon and Kick.**

[Live demo](https://socialdash-app.netlify.app/) · [How the AI works](#how-the-ai-works) · [Run locally](#run-locally) · [Deployment guide](SocialDash-API-Setup.md)

SocialDash helps creators decide what to publish next, which part of a stream to revisit and how to price a sponsorship. Enter a public handle to explore a channel, then follow a recommendation back to the comments, posts or viewer counts behind it.

I built SocialDash as a YouTube dashboard and expanded it into a full-stack application with five platform integrations, server-side machine learning and 24 automated backend tests.

**Frontend** · React, Vite, Chart.js, Lucide  
**Backend** · Python, FastAPI, Pydantic, Uvicorn  
**Machine learning** · scikit-learn, TextBlob, NumPy  
**Infrastructure** · Firebase Authentication, Cloud Firestore, Netlify, Render, Docker

## From two comments to a video idea

Imagine a creator receives these comments on a studio tour.

> “Could you show your desk lighting?”  
> “What’s your desk lighting setup?”

**Audience AI** groups the two requests under **Desk lighting** and suggests **Desk lighting for beginners**. The creator can inspect both comments and copy a recording plan that starts with a direct answer, shows the setup and explains a common mistake.

[Try the demo](https://socialdash-app.netlify.app/) and select **How AI works** to explore this example without connecting a channel. For a live public lookup, open **Bluesky**, enter `bsky.app` and choose a post with replies under **Comment analysis**.

## What each dashboard does

| Platform | What creators can do | Example handle |
| --- | --- | --- |
| **YouTube** | Track subscriber history, compare recent uploads, inspect top comments by tone and estimate first-week views. | `@YouTube` |
| **Twitch** | Monitor followers when available, compare video views and find periods of higher live viewership. | `twitchdev` |
| **Bluesky** | Rank original posts by likes, replies or reposts and find recurring questions in public replies. | `bsky.app` |
| **Mastodon** | Compare favourites, boosts and replies on public posts visible to the lookup server. | `@Mastodon@mastodon.social` |
| **Kick** | Follow live viewers, category, elapsed time and the highest count observed during the visit. | `xqc` |

Each dashboard uses its platform’s colours, typography and charts. On YouTube, **Latest upload**, **Comment analysis** and **Audience AI** have separate views that share the same data. Twitch and Kick accept pasted chat samples for feedback analysis. Live chat collection is not enabled.

**Monetization** helps creators prepare a sponsorship quote. The planner supports flat fees or rates per 1,000 estimated views on Twitch, Kick, Bluesky and Mastodon, with editable costs and USD or INR pricing. YouTube uses its own view-based calculator. These are planning estimates, separate from platform payouts.

## How the AI works

All analysis runs on the FastAPI server. Creators need no model downloads or paid AI API key.

| Creator question | Method | What the app returns |
| --- | --- | --- |
| What should I cover next? | [TF-IDF and hierarchical clustering](backend/audience_ai.py) | Groups similar comments, prioritizes repeated requests and builds a plan from templates with source examples. |
| How did people react? | [TextBlob sentiment analysis](backend/audience_ai.py) | Estimates positive, neutral and negative tone. English sarcasm and mixed-language comments can be misclassified. |
| Which posts stood out? | [Metric ranking and cosine similarity](backend/creator.py) | Compares a top post or video with the account’s recent median and surfaces related content when available. |
| Which moment should I clip? | [Decision tree regression](backend/creator.py) | Looks for sustained changes in live viewer counts and marks a time interval to review. Counts alone cannot explain why viewers joined. |
| How many views might a new video get? | [Ridge regression](backend/forecast.py) | Compares a title-based forecast with a historical median and reports which method it used. |

**Ask AI** handles common questions about the current sample using metric lookups and text similarity. It can retrieve a matching comment or identify the most viewed video in the sample. It cannot infer private audience demographics or explain the cause of a performance change.

### Evaluating the YouTube forecast

A title model is useful only if it improves on a creator’s usual view count. SocialDash accepts a CSV of 20–500 completed uploads, sorts them by date and reserves the newest fifth for evaluation. It excludes training videos whose first week would still have been in progress at the cutoff.

The app compares mean absolute error (MAE) on the held-out videos. It uses the title model only when its error is lower and the proposed title shares features with past titles. Otherwise it uses the historical median.

| Reproducible example using the [sample CSV](frontend/src/ai/sample.csv) | Result |
| --- | ---: |
| Training / evaluation videos | 25 / 7 |
| Historical median MAE | 1,903 views |
| Title model MAE | 516 views |
| Estimated first-week views for “React charts in 5 minutes” | 7,954 |

These figures describe one demonstration dataset. Accuracy on a real channel depends on its history. To reproduce the comparison, open **YouTube → Audience AI → Estimate views**, upload the sample CSV and enter the title above.

## Architecture

```mermaid
flowchart TD
    UI[React and Vite] -->|Public lookups and analysis| API[FastAPI]
    UI -->|Sign in| Auth[Firebase Authentication]
    UI -->|Saved YouTube channel| DB[(Cloud Firestore)]
    API -->|Public metrics| Sources[Five platform APIs]
    API -->|Text and viewer samples| ML[scikit-learn and TextBlob]
    API -->|Optional subscriber history| DB
```

- **Provider differences.** [Platform adapters](backend/networks.py) map different API responses into a shared dashboard format. Missing follower counts remain unavailable instead of appearing as zero.
- **Live updates.** The [stream tracker](frontend/src/useStream.js) polls roughly every 10 seconds, pauses when the tab is hidden and keeps up to 180 readings in memory. Stream analysis needs at least nine consecutive live readings to look for a sustained high point.
- **Bounded analysis.** YouTube samples up to 100 relevant top-level comments from the latest upload. The feedback endpoint accepts up to 100 messages. Short-lived caches reduce repeat requests to providers.
- **Data access.** Firebase handles sign-in and saved YouTube channel preferences. Analytics endpoints support public lookups. Provider credentials stay on the server. Pasted feedback and forecast CSVs are processed in memory.

## Run locally

<details>
<summary><strong>Start the API and frontend on Windows</strong></summary>

Use **Python 3.12** and **Node.js 22.12+**. The commands below use PowerShell. Start both terminals in the repository root after cloning.

```powershell
git clone https://github.com/trushantrathod/SocialDash.git
cd SocialDash
```

**Terminal 1 — API**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe backend\main.py
```

**Terminal 2 — frontend**

```powershell
cd frontend
npm ci
$env:VITE_API_URL = "http://127.0.0.1:8000"
npm run dev
```

Open [SocialDash](http://localhost:5173) or the [interactive API documentation](http://127.0.0.1:8000/docs). Without Firebase configuration, the app opens the public platform picker. **Bluesky and Mastodon work without developer keys.**

</details>

<details>
<summary><strong>Configure optional integrations</strong></summary>

For local configuration, create a private `.env` in the repository root. Restart both services after editing it. Keep credentials out of Git.

| Integration | Variables |
| --- | --- |
| Frontend API address | `VITE_API_URL` |
| Allowed frontend origins | `CORS_ORIGINS` |
| YouTube | `YOUTUBE_API_KEY` |
| Twitch | `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` |
| Kick | `KICK_CLIENT_ID`, `KICK_CLIENT_SECRET` |
| Sign-in and saved channel | Firebase web settings prefixed with `VITE_FIREBASE_` |
| Subscriber history | `FIREBASE_SERVICE_ACCOUNT_JSON` on the backend |

See the [setup guide](SocialDash-API-Setup.md) for provider registration, Firestore rules and deployment settings.

</details>

## Test and deploy

<details>
<summary><strong>Run the test suite and production build</strong></summary>

From the repository root, run the backend suite and build the production frontend.

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend\requirements-test.txt
Push-Location backend
..\.venv\Scripts\python.exe -m unittest discover -s tests -v
Pop-Location
npm --prefix frontend run build
```

</details>

The [24 backend tests](backend/tests) cover handle validation, missing credentials, provider failures, disabled comments, feedback limits, forecasting and stream analysis. Provider tests use mocked responses. Check live credentials with a real handle after deployment.

| Service | Directory | Build | Start or publish |
| --- | --- | --- | --- |
| Render | `backend` | `pip install -r requirements.txt` | `python main.py` |
| Netlify | `frontend` | `npm run build` | `dist` |

Set `VITE_API_URL` to the Render service origin and `CORS_ORIGINS` to the Netlify site origin. Only public settings belong in `VITE_` variables. The [Dockerfile](Dockerfile) also supports a single service that serves the frontend and API together.

**Deployment checks** · `GET /health` reports API and Firebase status. `GET /api/platforms` reports configured integrations. These checks do not validate provider credentials.

---

Built by **[Trushant Rathod](https://github.com/trushantrathod)** · [Portfolio](https://trushantrathod.github.io/)
