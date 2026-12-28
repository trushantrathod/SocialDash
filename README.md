# SocialDash

**A YouTube analytics dashboard for tracking channel growth, exploring audience feedback, and estimating sponsorship value.**

[Live demo](https://socialdash-app.netlify.app/) · [How the data works](#how-the-data-works) · [Local setup](#local-setup) · [API](#api)

SocialDash brings public YouTube statistics and recent comments into one workspace. Enter a channel ID to see how the channel is growing, what viewers are discussing, and how an upcoming sponsorship might be priced.

## Explore the dashboard

| View | What you can do |
| --- | --- |
| Channel overview | Check public subscribers, total views, and video count. Follow changes on a history chart. |
| Milestones | Set a subscriber target and track progress toward it. |
| Audience AI | Explore recent uploads, filter comments by sentiment, and identify recurring words in the latest video's comments. |
| Monetization | Adjust the rate per 1,000 views to see how it changes the estimated value of a sponsored video. |

**Try it out.** Open the [demo](https://socialdash-app.netlify.app/), create an account, select YouTube, and paste a 24-character channel ID starting with `UC`. The ID is different from an `@handle` or a channel URL. Open **Audience AI** to load comment analysis.

## How the data works

### Channel updates

The [React dashboard](frontend/src/App.jsx) requests channel data from [FastAPI](backend/main.py) on a one-minute schedule while active. The backend reads public statistics from the YouTube Data API v3 and caches channel requests in 15-second windows. YouTube controls when its public counts change.

SocialDash saves a snapshot when the public subscriber count changes. The history endpoint returns up to 15 recent snapshots in chronological order. A new channel may have only one point until its public count changes. Hidden subscriber counts are skipped.

### Audience analysis

Opening Audience AI triggers a separate request using the channel's uploads playlist ID. The backend uses TextBlob polarity to group comments by tone and counts frequent words. It caches analysis in ten-minute windows. Comments can be disabled or unavailable, and short comments, sarcasm, or mixed languages can affect the labels.

### Sponsorship estimates

The calculator uses average views per video and a user-selected rate per 1,000 views. For example, **50,000 average views × $20 per 1,000 views = $1,000** per sponsored video. This is a planning estimate. Actual revenue and private YouTube Studio metrics are outside the scope of the public API data used here.

## Technology

| Layer | Tools and responsibilities |
| --- | --- |
| Frontend | React, Vite, Chart.js, and react-chartjs-2 for the dashboard and charts |
| Backend | Python and FastAPI for channel lookup, caching, history, and comment analysis |
| Authentication | Firebase Authentication for registration, sign-in, and password resets |
| Storage | Cloud Firestore for the user's selected channel and subscriber history |
| Data sources | YouTube Data API v3 for public statistics, uploads, and comments. SocialCounts and Mixerno supply estimates to a separate live-count endpoint. |

### Firestore structure

| Document path | Stored data |
| --- | --- |
| `users/{uid}/profile/youtube` | The signed-in user's YouTube workspace configuration |
| `youtube_stats/{channelId}/history/{snapshotId}` | A public subscriber count and its timestamp |

The browser reads and writes the user's profile through the Firebase web SDK. FastAPI uses the Admin SDK for history. If the backend has no Firebase credentials, channel lookup can still work, but the history endpoint returns an empty list.

## Local setup

Use Python 3.11, Node.js 22.12+ with npm, a Firebase project, and a Google Cloud API key with YouTube Data API v3 enabled.

```bash
git clone https://github.com/trushantrathod/SocialDash.git
cd SocialDash
```

### 1. Configure Firebase

Register a Firebase web app, enable Email/Password authentication, and create a Firestore database. Restrict profile access to the corresponding signed-in user. For a fresh project, the following rules cover the YouTube profile path. The Admin SDK manages history on the server.

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/profile/youtube {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

### 2. Configure the API

Create `backend/.env`. Set the credentials path to a service account JSON file stored outside the repository. On Windows, forward slashes work in paths such as `C:/keys/socialdash.json`.

```dotenv
YOUTUBE_API_KEY=
CORS_ORIGINS=http://localhost:5173
GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/socialdash.json
```

For a hosted backend, you can supply the service account as single-line JSON in `FIREBASE_SERVICE_ACCOUNT_JSON` instead of a file path. Keep the YouTube key and Admin credentials on the server and out of Git.

### 3. Configure the frontend

Create `frontend/.env` and copy the web app values from your Firebase project settings. The API URL should end at the port because the client appends `/api` itself.

```dotenv
VITE_API_URL=http://127.0.0.1:8000
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
```

### 4. Start both services

Open two terminals at the repository root.

**Terminal 1 — FastAPI**

```bash
cd backend
python -m venv .venv
# Windows PowerShell
./.venv/Scripts/Activate.ps1
# macOS or Linux users should run source .venv/bin/activate instead
python -m pip install -r requirements.txt
python main.py
```

Open [the health endpoint](http://127.0.0.1:8000/health). Check that `youtube_key_configured` and `firebase` are both true for a setup with history enabled. A configured key still needs access to the YouTube API.

**Terminal 2 — React**

```bash
cd frontend
npm install
npm run dev
```

Open [SocialDash locally](http://localhost:5173). Sign in and connect a channel. Reload the page to confirm that Firestore restores the workspace.

## API

| Method | Path | Result |
| --- | --- | --- |
| GET | `/health` | API status and configuration flags |
| GET | `/api/youtube/{channel_id}` | Channel details, statistics, and the `uploads_id` used for analysis |
| GET | `/api/history/{channel_id}` | Up to 15 saved subscriber counts with timestamps |
| GET | `/api/nlp/{uploads_id}` | Uploads, comment sentiment, and frequently used words |
| GET | `/api/live/{channel_id}` | A separate subscriber estimate with source information |

## Author

**[Trushant Rathod](https://github.com/trushantrathod)** · Computer Engineering, University of Mumbai
