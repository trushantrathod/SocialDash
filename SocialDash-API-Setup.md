# SocialDash · Web setup and API keys

This build has one React site and one FastAPI service. Visitors open a URL. All clustering, text matching, sentiment analysis and forecasting run on the hosted backend. The site needs no desktop launcher, Ollama, browser model, extension or paid AI key.

## Which connections can I use first?

| Workspace | What to provide | What the dashboard shows |
| --- | --- | --- |
| Bluesky | A handle such as bsky.app | Followers, following, total posts and original posts with likes, replies and reposts |
| Mastodon | A handle such as @Mastodon@mastodon.social | Followers, following, status count and recent favourites, replies and boosts |
| YouTube | Existing YouTube Data API v3 key and a handle such as @YouTube | Channel totals, videos, comment analysis and creator tools |
| Twitch | One developer app's Client ID and Client Secret | Channel, live status, viewer count and recent video views. Follower count appears when available |
| Kick | One Kick developer app’s Client ID and Client Secret | Current stream status, viewers, category, elapsed time and highest viewer count observed this visit |

Facebook and Instagram are disabled. The studio does not require a Meta app or business account.

Public access is subject to platform limits. None of these adapters requires a paid data broker. Free developer access does not guarantee free hosting, unlimited requests or permission to query arbitrary accounts.

## Test online without touching the live site

1. Start a separate test branch or a separate private GitHub repository. Upload the extracted project contents with **Dockerfile**, **frontend** and **backend** at the repository root. Keep secrets out of Git. Do not upload the ZIP as a single repository file. If you use a branch, make sure your current deployment does not automatically deploy that branch to production.
2. In [Render](https://dashboard.render.com/), choose **New → Web Service**, connect the test branch and select **Docker**. Keep the root directory empty, use the root Dockerfile, keep the default Docker command and set the health path to **/health**. Use the free instance if offered for your account. Free services can sleep, and the first page load can take longer. See [Render Docker](https://render.com/docs/docker) and [free service limits](https://render.com/docs/free).
3. Start without environment variables for a public preview. The combined image builds the frontend and serves it from the same origin. Open your service's HTTPS URL, select **Bluesky → Try bsky.app** and then **Mastodon → Try @Mastodon@mastodon.social**. These are real lookups. If Firebase is absent, only public mode is available. Connecting your Firebase web app activates account sign-in and the interactive landing page.
4. Add keys in your hosting dashboard one platform at a time. Set **CORS_ORIGINS** to the exact web origin, without a trailing slash. Check **/api/platforms** after restarting the service. True means the required settings were detected. Verify each provider with a real lookup. A key can still be expired or missing permissions.
5. If adding Firebase in Docker, set the public VITE_FIREBASE_* values below before the next image build. Rebuild after changing them. Leave VITE_API_URL empty in the single-service image. All API paths resolve to the page's origin.

## Keep Netlify and Render as separate hosts

The existing hosting layout also works. Test on separate preview services first.

| Setting | Netlify frontend | Render backend |
| --- | --- | --- |
| Root / base | frontend | backend |
| Build | npm ci && npm run build | pip install -r requirements.txt |
| Publish or start | dist | python main.py |
| Environment | VITE_API_URL=https://your-api-host and Firebase web values | CORS_ORIGINS=https://your-frontend-host, provider credentials and optional Firebase Admin |

Use your real HTTPS hostnames. VITE_API_URL has no trailing /api. CORS_ORIGINS can contain several comma-separated origins. Deploy the API before the matching frontend. Rebuild the frontend after VITE_ changes. An old API will lack /api/platforms and the new social routes.

## 1. Bluesky and Mastodon

There is no API registration for these public reads. Use a complete Bluesky handle with its domain or enter a short username for a bsky.social account. Mastodon uses mastodon.social as a fixed lookup server. It can only display accounts and public statuses visible to that server. A remote account may be missing or incomplete. Both connectors filter out replies and reposts, and show up to 12 originals from the fetched page. Metrics are cached in two-minute server windows without additional browser caching. The last successfully opened public handle is remembered on the device per workspace. Select **Switch account → Forget saved handle** to clear it.

- [Bluesky public API](https://bsky.network/docs/category/http-reference/) and [rate limits](https://bsky.network/docs/rate-limits/)
- [Mastodon public data](https://docs.joinmastodon.org/client/public/) and [accounts API](https://docs.joinmastodon.org/methods/accounts/)

## 2. YouTube

1. Reuse the existing server key if available. Otherwise open [Google Cloud Console](https://console.cloud.google.com/), select a project and enable [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com).
2. Open **APIs & Services → Credentials → Create credentials → API key**. Restrict its API access to YouTube Data API v3. This key is used by FastAPI. Browser HTTP-referrer restrictions are unsuitable for server requests.
3. Save it on the backend as **YOUTUBE_API_KEY**. Restart. Open **/health** and check youtube_key_configured.
4. Select YouTube and enter a handle such as **@YouTube**. The backend uses [channels.list](https://developers.google.com/youtube/v3/docs/channels/list) to resolve a handle or legacy username. Existing channel IDs beginning with UC also work. The existing Firebase channel record is retained when configured. Select **Comment analysis** for the latest upload’s comments, **Latest upload** for videos or **Audience AI** for ideas and questions.

Check [YouTube quota](https://developers.google.com/youtube/data/getting-started) and [additional derived metrics terms](https://developers.google.com/youtube/terms/derived-metrics-policy) before offering this to other creators. YouTube conditions some analytics, including sentiment and financial estimates, on acceptance of its policy amendment. Confirm your project's eligibility and data-retention obligations before public launch. Existing history storage has no automatic cleanup in this code. Use the hosting and data controls appropriate for your approved use.

## 3. Twitch

1. Enable two-factor authentication for a Twitch account. Open [Twitch Developer Console](https://dev.twitch.tv/console/apps) and choose **Register Your Application**.
2. Enter a unique name, your HTTPS website as a redirect URL and the appropriate category. Choose a confidential client if prompted. The server uses the client credentials grant for public reads.
3. Open **Manage**. Copy the Client ID. Generate a new secret for this app, taking care to avoid invalidating credentials used by another service.
4. Save **TWITCH_CLIENT_ID** and **TWITCH_CLIENT_SECRET** on the backend. Restart and enter a channel login such as twitchdev. The app obtains its own server token. No streamer password is needed.

[Register an app](https://dev.twitch.tv/docs/authentication/register-app/) · [OAuth grants](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/) · [Follower scope limits](https://dev.twitch.tv/docs/api/reference/channels). A dash indicates a missing value. When an app token cannot read follower data, other panels can still load.

The profile and videos can be reused for up to 30 seconds. A separate follower and stream check runs roughly every ten seconds in a visible, unpaused tab. The server reuses count results for up to five seconds. This tracks the public total, without identifying individual followers.

## 4. Kick

1. Sign in to [Kick](https://kick.com/), enable two-factor authentication, and go to Settings → Developer. Follow the official [Kick app setup](https://docs.kick.com/getting-started/kick-apps-setup) to create an app. Use the real details of your website. This dashboard uses an app token and has no creator sign-in callback for Kick.
2. Copy the two values into your private root .env for local testing or your backend environment for deployment.

~~~dotenv
KICK_CLIENT_ID=
KICK_CLIENT_SECRET=
~~~

3. Restart the backend and revisit All platforms. The Kick card activates when both fields are present. Try **xqc** or another public channel slug. Invalid credentials can still prevent a successful lookup.
4. [Kick Channels](https://docs.kick.com/apis/channels) supplies channel information and the current stream. The dashboard polls at approximately ten-second intervals. It does not infer a follower total, historical peak, or replay statistics. A channel that is offline can show zero viewers. Missing fields are shown as unavailable. Only the allowed public fields are sent to the browser.

## 5. Firebase for the signed-in studio

Reuse your existing Firebase project settings or create an isolated preview project at [Firebase Console](https://console.firebase.google.com/). Enable Email/Password authentication. Add the frontend hostname to Authorized domains and create a Firestore database.

Copy the web app values from Project settings into the frontend build environment. Use the field names in the root .env.example.

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
```

The backend's **FIREBASE_SERVICE_ACCOUNT_JSON** is the entire service account JSON from your project's Service accounts settings, stored as one private environment secret. Use an existing safe service identity if available. Firebase Admin enables saved YouTube history. Never paste a service account, app secret, social token or YouTube key into a VITE_ field. Any VITE_ value is visible to visitors.

### Firestore access

For a new project, this example grants the signed-in user access to only their own YouTube configuration. For an existing project, merge carefully and preserve unrelated rules. Remove any broad rule that already allows access to socialdash_private. Firestore grants access if any matching allow rule succeeds. Firebase Admin uses server credentials.

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/profile/youtube {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    match /socialdash_private/{uid} {
      allow read, write: if false;
    }
  }
}
```

Check the [Firestore rules guide](https://firebase.google.com/docs/firestore/security/get-started).

## Creator features and launch checks

The new creator tools use the existing FastAPI dependencies. Deploy the updated backend alongside the frontend. No new provider credentials are required for the analysis itself.

- **POST /api/ai/coach** accepts up to 12 recent posts or videos and 180 viewer readings. It ranks items by the selected metric, identifies relevant phrases and similar titles, and gives a short plan. A shallow regression tree can flag periods of higher viewership in an uninterrupted live sample. The Ask box supports common metric questions and keyword search.
- **POST /api/ai/feedback** accepts a public Bluesky or Mastodon post reference, or up to 100 lines of pasted text with a total limit of 16,000 characters. The service analyzes up to 100 messages, each trimmed to 500 characters. Public replies can be incomplete. Twitch and Kick use pasted chat. Both new routes cap request bodies at 96 KiB and return results with caching disabled. Avoid logging request bodies at the host.
- To check the new flows, open a Bluesky post with replies, run Comment analysis and use the result to plan an idea. On a stream dashboard, use Try an example to check chat analysis, clear the example, then test a sponsorship quote using your own assumptions. Quotes do not connect to any payout account.

- Video ideas group similar comments from the latest YouTube upload, prioritise possible questions and requests, and build a recording plan you can copy. Only repeated topics are included. The plan uses templates and can miss nuance. The post themes on Bluesky and Mastodon describe the creator’s original posts, not the audience’s opinions.
- The optional estimate needs a CSV of 20–500 uploads with first-week views. Download the format from Estimate views. The service checks a title model against the historical median, choosing the better method on recent uploads. CSV input is processed in memory.
- The platform picker uses provider setup flags. The signed-out landing previews show sample data. Actual dashboards use provider responses. The API can return partial results for private content, restricted counts and disabled comments.
- Public profile and analytics routes are accessible without Firebase authentication. Configure request limits and monitoring at the host before opening to public traffic. Review applicable provider policies. Keep private server values outside the frontend.
