"""SocialDash API. Run with python main.py or uvicorn main:app."""

import json
import logging
import os
import re
from collections import Counter, OrderedDict
from contextlib import contextmanager
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from threading import Lock
from time import monotonic
from urllib.request import Request, urlopen

import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

if __package__:
    from .audience_ai import build_insights, analyze_sentiment
    from . import networks, creator
    from .ask import Question, answer
    from .forecast import router as forecast_router
else:
    from audience_ai import build_insights, analyze_sentiment
    import networks, creator
    from ask import Question, answer
    from forecast import router as forecast_router

BASE_DIR = Path(__file__).resolve().parent
# Host environment takes precedence over the backend and project .env files.
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")

KEY = os.getenv("YOUTUBE_API_KEY", "").strip()
log = logging.getLogger("uvicorn.error")
app = FastAPI(title="SocialDash", version="3.0")
app.include_router(forecast_router)
app.include_router(networks.router)
app.include_router(creator.router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@lru_cache(maxsize=1)
def database():
    """History is optional. Do not prevent access to YouTube if it fails."""
    try:
        import firebase_admin
        from firebase_admin import credentials, firestore

        try:
            firebase_admin.get_app()
        except ValueError:
            raw = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
            local = BASE_DIR / "serviceAccountKey.json"
            if raw:
                info = json.loads(raw)
                if "private_key" in info:
                    info["private_key"] = info["private_key"].replace("\\n", "\n")
                credential = credentials.Certificate(info)
            elif local.is_file():
                credential = credentials.Certificate(str(local))
            elif os.getenv("GOOGLE_APPLICATION_CREDENTIALS"):
                credential = credentials.ApplicationDefault()
            else:
                log.warning("Firestore credentials absent. History is disabled.")
                return None
            firebase_admin.initialize_app(credential)
        return firestore.client()
    except Exception as exc:
        log.warning("Firestore initialization failed (%s). Check credentials.", type(exc).__name__)
        return None


@contextmanager
def youtube():
    """Use a separate HTTP client for each worker. Never log API keys or URLs."""
    if not KEY:
        raise HTTPException(503, "Set YOUTUBE_API_KEY on the server and restart it.")
    try:
        import httplib2
        from googleapiclient.discovery import build
        from googleapiclient.errors import HttpError
    except ImportError:
        raise HTTPException(503, "Install google-api-python-client on the server.") from None

    try:
        with build(
            "youtube", "v3", developerKey=KEY, http=httplib2.Http(timeout=9),
            cache_discovery=False, static_discovery=True,
        ) as client:
            yield client
    except HttpError as exc:
        code = int(exc.resp.status)
        log.warning("YouTube API returned HTTP %s. Check key, quota and resource access.", code)
        if code == 403:
            raise HTTPException(502, "YouTube denied access. Check API key restrictions and quota.") from None
        if code == 404:
            raise HTTPException(404, "YouTube resource not found.") from None
        raise HTTPException(502, "YouTube could not complete this request.") from None
    except (OSError, httplib2.HttpLib2Error):
        raise HTTPException(504, "Could not reach YouTube. Retry shortly.") from None


def validate_channel(channel_id):
    if not re.fullmatch(r"UC[A-Za-z0-9_-]{22}", channel_id):
        raise HTTPException(400, "Expected a 24-character YouTube channel ID starting with UC.")


def _valid_count(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0


def _fetch_json(url: str, timeout: int = 5):
    req = Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            ),
            "Accept": "application/json",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    with urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def history_collection(db, channel_id):
    return db.collection("youtube_stats").document(channel_id).collection("history")


def snapshots(collection, limit):
    query = collection.order_by("timestamp", direction="DESCENDING").limit(limit)
    return [doc.to_dict() for doc in query.stream(retry=None, timeout=4)]


# Avoid repeated Firestore reads when an unchanged public count is polled.
_last_saved = OrderedDict()
_snapshot_lock = Lock()


def save_snapshot(channel_id, subscribers):
    with _snapshot_lock:
        last = _last_saved.get(channel_id)
        if last and last[0] == subscribers and monotonic() - last[1] < 600:
            return
    db = database()
    if db is None:
        return
    try:
        collection = history_collection(db, channel_id)
        previous = snapshots(collection, 1)
        if not previous or previous[0].get("subscribers") != subscribers:
            collection.add(
                {"subscribers": subscribers, "timestamp": datetime.now(timezone.utc)},
                retry=None, timeout=4,
            )
        with _snapshot_lock:
            _last_saved[channel_id] = (subscribers, monotonic())
            _last_saved.move_to_end(channel_id)
            if len(_last_saved) > 256:
                _last_saved.popitem(last=False)
    except Exception as exc:
        log.warning("Could not save history (%s). Returning channel data.", type(exc).__name__)


@app.get("/health")
def health_check():
    return {"status": "ok", "youtube_key_configured": bool(KEY), "firebase": database() is not None}


@app.get("/api/youtube/{channel_id}")
def get_core_stats(channel_id: str):
    validate_channel(channel_id)
    return channel_stats(channel_id, int(monotonic() // 15))


@lru_cache(maxsize=128)
def channel_stats(channel_id, cache_window):
    with youtube() as yt:
        items = yt.channels().list(
            part="statistics,snippet,contentDetails", id=channel_id
        ).execute().get("items", [])

    if not items:
        # App.jsx recognizes this exact JSON error.
        return {"error": "Channel not found"}

    item = items[0]
    stats = item.get("statistics", {})
    snippet = item.get("snippet", {})
    subs = int(stats.get("subscriberCount") or 0)
    views = int(stats.get("viewCount") or 0)
    count = int(stats.get("videoCount") or 0)
    uploads = item.get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads")

    hidden = bool(stats.get("hiddenSubscriberCount")) or stats.get("subscriberCount") is None
    if not hidden:
        save_snapshot(channel_id, subs)

    return {
        "title": snippet.get("title", "YouTube channel"),
        "subscribers": None if hidden else subs,
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "avatar": snippet.get("thumbnails", {}).get("default", {}).get("url"),
        "views": views,
        "videos": count,
        "country": snippet.get("country", "Unknown"),
        "uploads_id": uploads,
        # Same estimate formulas used in the SocialDash UI.
        "sponsorship_value": round(views / count / 1000 * 20) if count else 0,
        "true_reach": None if hidden else subs + int(subs * 0.35),
    }


@app.get("/api/live/{channel_id}")
def get_live_count(channel_id: str):
    validate_channel(channel_id)
    return live_stats(channel_id, int(monotonic() // 3))


@lru_cache(maxsize=128)
def live_stats(channel_id, cache_window):
    now = datetime.now(timezone.utc).isoformat()

    # 1) Primary: SocialCounts live subscriber estimator
    try:
        data = _fetch_json(
            f"https://api.socialcounts.org/youtube-live-subscriber-count/{channel_id}"
        )
        est = data.get("est_sub")
        api_sub = data.get("API_sub")
        if _valid_count(est):
            return {
                "subscribers": int(est),
                "api_subscribers": int(api_sub) if _valid_count(api_sub) else None,
                "estimated": True,
                "source": "socialcounts",
                "checked_at": now,
            }
    except Exception as exc:
        log.warning("SocialCounts live fetch failed (%s).", type(exc).__name__)

    # 2) Fallback: Mixerno live estimator
    try:
        data = _fetch_json(
            f"https://mixerno.space/api/youtube-channel-counter/user/{channel_id}"
        )
        counts = data.get("counts") or []
        est_item = next(
            (c for c in counts if isinstance(c, dict) and c.get("value") == "subscribers"),
            counts[0] if counts and isinstance(counts[0], dict) else None,
        )
        est = est_item.get("count") if est_item else None
        api_sub = (
            counts[1].get("count")
            if len(counts) > 1 and isinstance(counts[1], dict)
            else None
        )
        if _valid_count(est):
            return {
                "subscribers": int(est),
                "api_subscribers": int(api_sub) if _valid_count(api_sub) else None,
                "estimated": True,
                "source": "mixerno",
                "checked_at": now,
            }
    except Exception as exc:
        log.warning("Mixerno live fetch failed (%s).", type(exc).__name__)

    return {
        "subscribers": None,
        "api_subscribers": None,
        "estimated": False,
        "source": "unavailable",
        "checked_at": now,
    }


@app.get("/api/history/{channel_id}")
def get_history(channel_id: str):
    validate_channel(channel_id)
    db = database()
    if db is None:
        return []
    try:
        rows = snapshots(history_collection(db, channel_id), 15)
        return [
            {"subscribers": int(row["subscribers"]), "timestamp": row["timestamp"].isoformat()}
            for row in reversed(rows)
            if row.get("subscribers") is not None and hasattr(row.get("timestamp"), "isoformat")
        ]
    except Exception as exc:
        log.warning("History read failed (%s).", type(exc).__name__)
        return []


def top_words(comments):
    ignored = set("video videos really about there would could should please watch youtube channel https".split())
    words = Counter()
    for text in comments:
        text = re.sub(r"https?://\S+", " ", text.lower())
        words.update(w for w in re.findall(r"[a-z]{5,}", text) if w not in ignored)
    return [word for word, _ in words.most_common(10)]


def video_card(item):
    info = item["snippet"]
    stats = item.get("statistics", {})
    thumbs = info.get("thumbnails", {})
    image = next(
        (thumbs[k]["url"] for k in ("medium", "high", "standard", "default", "maxres")
         if thumbs.get(k, {}).get("url")),
        "https://i.ytimg.com/vi/" + item["id"] + "/hqdefault.jpg",
    )
    return {
        "id": item["id"], "title": info.get("title", "Untitled video"),
        "date": info.get("publishedAt"), "image": image,
        "views": int(stats.get("viewCount") or 0),
        "likes": int(stats["likeCount"]) if stats.get("likeCount") is not None else None,
        "comments": int(stats["commentCount"]) if stats.get("commentCount") is not None else None,
    }


def optional_items(request, label):
    from googleapiclient.errors import HttpError
    from httplib2 import HttpLib2Error

    try:
        return request.execute().get("items", [])
    except (HttpError, HttpLib2Error, OSError) as exc:
        log.warning("%s unavailable (%s). Continuing with available data.", label, type(exc).__name__)
        return None


@lru_cache(maxsize=128)
def audience(uploads_id, cache_window):
    # Only return the top public examples. Keep the response in bounded, in-memory cache.
    result = {"latest": None, "top": [], "total_analyzed": 0, "sentiment": None, "topKeywords": []}
    result.update(
        commentsStatus="no_upload", checked_at=datetime.now(timezone.utc).isoformat(),
        topComments={key: [] for key in ("all", "positive", "neutral", "negative")},
    )
    with youtube() as yt:
        page = yt.playlistItems().list(
            part="snippet,contentDetails", playlistId=uploads_id, maxResults=10
        ).execute()
        items = page.get("items", [])
        if not items:
            return result

        channel = items[0].get("snippet", {}).get("channelId")
        recent = [i["contentDetails"]["videoId"] for i in items if i.get("contentDetails", {}).get("videoId")]
        if not recent or not channel:
            return result

        search = optional_items(yt.search().list(
            part="snippet", channelId=channel, type="video", order="viewCount", maxResults=8
        ), "Video rankings")
        ranked = [r["id"]["videoId"] for r in (search or []) if r.get("id", {}).get("videoId")]
        ids = list(dict.fromkeys(recent + ranked))
        details = yt.videos().list(part="snippet,statistics", id=",".join(ids)).execute()
        videos = {
            item["id"]: video_card(item) for item in details.get("items", [])
            if item.get("snippet", {}).get("channelId") == channel
            and item["snippet"].get("liveBroadcastContent") != "upcoming"
        }

        latest = max((videos[i] for i in recent if i in videos), key=lambda v: v["date"] or "", default=None)
        result["latest"] = latest
        # Do not label a partial recent-only list as the channel's top videos.
        if ranked or (search == [] and not page.get("nextPageToken")):
            result["top"] = sorted(videos.values(), key=lambda v: v["views"], reverse=True)[:3]
        if not latest:
            return result

        rows = optional_items(yt.commentThreads().list(
            part="snippet", videoId=latest["id"], maxResults=100,
            order="relevance", textFormat="plainText",
        ), "Latest video comments")
        comments = []
        for row in rows or []:
            thread = row.get("snippet", {})
            comment = thread.get("topLevelComment", {})
            info = comment.get("snippet", {})
            text = (info.get("textDisplay") or "").strip()
            if text:
                comments.append({
                    "id": comment.get("id", ""),
                    "text": text,
                    "author": info.get("authorDisplayName") or "YouTube viewer",
                    "likes": int(info.get("likeCount") or 0),
                    "replies": int(thread.get("totalReplyCount") or 0),
                    "publishedAt": info.get("publishedAt") or "",
                })
        sentiment = analyze_sentiment(comments)
        try:
            result["insights"] = build_insights(comments)
        except Exception as exc:
            log.warning("Topic analysis unavailable (%s).", type(exc).__name__)
            result["insights"] = None
        comments.sort(key=lambda c: (c["likes"], c["replies"], c["publishedAt"]), reverse=True)
        for group in result["topComments"]:
            result["topComments"][group] = [
                c for c in comments if group == "all" or c.get("tone") == group
            ][:3]
        result.update(
            total_analyzed=len(comments),
            sentiment=sentiment,
            commentsStatus="unavailable" if rows is None else ("ok" if comments else "empty"),
            topKeywords=top_words(c["text"] for c in comments),
        )
        return result


@app.get("/api/nlp/{uploads_id}")
def run_nlp_pipeline(uploads_id: str):
    if not re.fullmatch(r"[A-Za-z0-9_-]{10,80}", uploads_id):
        raise HTTPException(400, "Invalid uploads playlist ID.")
    return audience(uploads_id, int(monotonic() // 600))


@app.get("/api/resolve/{handle}")
def resolve_youtube(handle: str):
    name = handle.strip().removeprefix("@")
    if not 1 <= len(name) <= 100 or re.search(r"[\s/@?#:]", name):
        raise HTTPException(422, "Enter a YouTube handle or username.")
    return lookup_channel(name, int(monotonic() // 300))


@lru_cache(maxsize=256)
def lookup_channel(name, window):
    with youtube() as yt:
        for field in ("forHandle", "forUsername"):
            items = yt.channels().list(part="id", **{field: name}).execute().get("items", [])
            if items:
                validate_channel(items[0]["id"])
                return {"id": items[0]["id"]}
    raise HTTPException(404, "Channel not found.")



@app.get("/api/platforms")
def platforms():
    return {"youtube": bool(KEY), "instagram": False, "facebook": False, "kick": networks.kick_ready(),
            "twitch": networks.twitch_ready(), "bluesky": True, "mastodon": True}


@app.post("/api/ai/ask")
def ask(body: Question):
    return answer(body.question, run_nlp_pipeline(body.uploads))


# The image can serve the built React site and API from a single web origin.
web = BASE_DIR.parent / "frontend" / "dist"
if (web / "index.html").is_file():
    from fastapi.staticfiles import StaticFiles
    app.mount("/", StaticFiles(directory=web, html=True), name="web")


if __name__ == "__main__":
    # Local default for Vite. Hosted deployments can supply HOST and PORT.
    port = int(os.getenv("PORT", "8000"))
    host = os.getenv("HOST") or ("0.0.0.0" if os.getenv("PORT") else "127.0.0.1")
    uvicorn.run(app, host=host, port=port, access_log=False)