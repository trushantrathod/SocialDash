# SocialDash

React, Vite and FastAPI dashboards for YouTube, Twitch, Bluesky, Mastodon and Kick. Facebook and Instagram appear as disabled future platforms. No Meta login routes are registered. Creators enter a public handle. Private credentials stay with the site operator.

## Upgrade from SocialDash Insights

If you have **SocialDash-Insights.zip**, back up any local edits, then extract **SocialDash-Final-Changes.zip** into the folder that contains `frontend` and `backend`. Allow matching files to be replaced. Keep your root `.env` and restart the frontend. The backend, environment settings and dependencies are unchanged.

For any other version, extract **SocialDash-Final.zip** to a fresh folder, copy your existing `.env` into the project root beside `.env.example`, and follow the steps below. Neither ZIP includes credentials. The creator tools use the web service and need no additional AI key.

## Preview the AI features

Select **How AI works** in the landing page menu. With Firebase enabled, sign out and select **Back to website** if the sign-in form is open. In public mode, the same button is on the platform picker. Pick a feature to see the method, what it helps you decide and a short example. The tour uses fixed samples, so it works before connecting a channel. Open a dashboard for analysis of your own content.

## How to use the creator tools

- **Audience AI** suggests one experiment at a time. Pick a goal, check the source and copy the steps. For a post or a video, compare its results with the typical result for that account. For a live stream, leave the tracker running and choose **Update analysis** after at least nine uninterrupted readings. A high point tells you when to check your recording. It cannot identify what made viewers join.
- **Latest upload** opens a separate YouTube page with the latest video and most watched videos. **Comment analysis** shows the YouTube sentiment breakdown and top comments. Both buttons sit below **Audience AI**.
- **Comment analysis** on Bluesky and Mastodon can read public replies to a selected post. On Twitch and Kick, paste a chat sample or try the example. Remove names and personal details and use only messages you have permission to analyze. The service processes the sample in memory. English sentiment is approximate, especially for sarcasm. A repeated topic or audience question can become a new idea.
- **Monetization** lets you plan a sponsorship quote. Use your own rates and costs. On the four new dashboards you can quote in USD or INR, by placement or by estimated views. Follower counts and concurrent viewers do not tell you how many views a sponsor will receive. The calculations are estimates, separate from actual account earnings.

## Local test on Windows

Start both terminals in the project root. Use Python 3.12 and Node.js 22.12 or newer. With an existing Python virtual environment, activate it and use its Python instead of creating another one.

For a local split setup use these values in the private root .env alongside your existing settings. Leave VITE_API_URL blank for a combined production build.

~~~dotenv
VITE_API_URL=http://127.0.0.1:8000
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
~~~

**Terminal 1** runs the web service.

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe backend\main.py
~~~

**Terminal 2** opens the React app.

~~~powershell
cd frontend
npm ci
npm run dev
~~~

Open [localhost:5173](http://localhost:5173). If Vite chooses a different port, use the printed URL and update CORS_ORIGINS accordingly. Your configured Firebase project controls login. Without a Firebase web configuration, public mode opens the platform picker.

## Things to try

| Platform | Example | What to check |
| --- | --- | --- |
| YouTube | @YouTube | Open Audience AI and Video ideas on a channel with public comments. Pick a topic, read its source comment, then copy the plan. |
| Twitch | twitchdev | Check the follower total even when offline. Open Live tracker, pause and resume it, then use the expand button for focus mode. |
| Bluesky | bsky.app | Choose Replies in Audience AI, then select a post in Comment analysis to examine its public replies. |
| Mastodon | @Mastodon@mastodon.social | Compare favourites and boosts. Turn a repeated question in Comment analysis into a post idea. |
| Kick | xqc | After enabling Kick, watch a live stream in the tracker. Update Audience AI and review the highlighted interval if one is found. |

Goals and saved handles for the four new dashboards are local to this browser and profile. Live counts are requested about every ten seconds while the page is visible. Network and provider delays can increase the interval. Live charts keep up to 180 readings in memory. Session peaks and follower changes start when the dashboard opens. A dash means a count was unavailable. Charts never invent missing history.

See [owner setup and hosting](SocialDash-API-Setup.md) for optional keys, Firebase, the combined Docker image, Netlify and Render.

## Code map

| Path | Role |
| --- | --- |
| frontend/src/App.jsx | Sign-in, YouTube channel selection and workspace navigation |
| frontend/src/ai/AIExplainer.jsx and explainer.css | Interactive examples for comment topics, tone, stream highlights and first-week views |
| frontend/src/Social.jsx, AnalyticsSky.jsx and hub.css | Platform cards, animated chart artwork and handle search |
| frontend/src/StudioReport.jsx | Counters, charts, goals, live tracker and content lists |
| frontend/src/networks.css | Platform fonts, colours, responsive layout and reduced motion |
| frontend/src/useStream.js | Visibility-aware polling, session changes and bounded history |
| frontend/src/StudioExtras.jsx and frontend/src/ai | YouTube dashboard, video ideas and optional estimates |
| frontend/src/ai/Coach.jsx, FeedbackLab.jsx and DealPlanner.jsx | Next steps, chat or reply analysis and sponsorship quotes |
| backend/creator.py | Performance comparisons, viewer segments, public reply sampling and feedback analysis |
| backend/networks.py | Public profile adapters, app tokens and Twitch count route |
| backend/main.py | YouTube handle resolution, existing channel data and history |
| backend/ask.py, backend/audience_ai.py and backend/forecast.py | Comment matching, video plans and first-week estimates |

## Verification

In backend install requirements-test.txt and run **python -m unittest discover -s tests -v**. In frontend use **npm ci** and **npm run build**. The automated provider tests use test responses. Verify any new credentials with an actual lookup on your staging host.
