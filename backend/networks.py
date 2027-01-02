"""Read-only adapters for official public APIs. Never fetch an arbitrary user URL."""
from datetime import datetime, timezone
from functools import lru_cache
from html.parser import HTMLParser
from os import getenv
import re
from threading import Lock
from time import monotonic
from urllib.parse import urlsplit

import requests
from fastapi import APIRouter, HTTPException, Query, Response

if __package__:
    from .audience_ai import build_insights
else:
    from audience_ai import build_insights

router = APIRouter()
BSKY = "https://public.api.bsky.app/xrpc/app.bsky."
MASTO = "https://mastodon.social/api/v1/"
TWITCH = "https://api.twitch.tv/helix/"


def fetch(url, *, token=None, params=None, form=None, headers=None, private=False):
    headers = {"Accept": "application/json", "User-Agent": "SocialDash/3", **(headers or {})}
    if token:
        headers["Authorization"] = "Bearer " + token
    try:
        res = requests.request("POST" if form is not None else "GET", url, params=params,
                               data=form, headers=headers, timeout=(12, 16), allow_redirects=False)
        if res.status_code == 429:
            raise HTTPException(429, "Platform rate limit reached. Try again later.")
        if private and res.status_code >= 400:
            raise HTTPException(403, "Meta denied access. Check Page permissions or reconnect Meta.")
        if res.status_code in (400, 404):
            raise HTTPException(404, "Profile unavailable. Check the public handle.")
        if not 200 <= res.status_code < 300:
            raise HTTPException(502, "This platform is unavailable or requires authorization.")
        result = res.json()
        if not isinstance(result, (dict, list)):
            raise ValueError
        return result
    except (ValueError, requests.RequestException):
        raise HTTPException(502, "Could not reach the platform. Please retry.") from None


def optional(fn):
    try:
        return fn()
    except HTTPException:
        return None


def safe_url(value):
    try:
        u = urlsplit(value or "")
        if u.scheme == "https" and u.hostname and not u.username:
            return value
    except (ValueError, TypeError):
        pass
    return None


class Plain(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in {"p", "br", "li"}:
            self.parts.append(" ")

    def handle_data(self, data):
        self.parts.append(data)


def plain(value):
    parser = Plain()
    parser.feed(value or "")
    return " ".join("".join(parser.parts).split())


def count(value):
    return value if type(value) is int and value >= 0 else None


def post(text, link, date, *, image=None, reference=None, **stats):
    return {"text": (text or "Media post")[:800], "url": safe_url(link), "date": date, "image": safe_url(image), "reference": reference,
            "metrics": {k: count(v) for k, v in stats.items()}}


def dashboard(platform, title, handle, avatar, url, metrics, posts, note=""):
    topics = []
    if platform not in {"kick", "twitch"} and posts and len(posts) > 1:
        try:
            report = build_insights([{"text": p["text"]} for p in posts if p["text"] != "Media post"])
            topics = [{"label": t["label"], "count": t["count"]} for t in report["topics"][:4]]
        except (ValueError, ImportError, RuntimeError):
            pass
    return {"platform": platform, "name": title or handle, "handle": handle, "url": safe_url(url),
            "avatar": safe_url(avatar), "metrics": {k: count(v) for k, v in metrics.items()},
            "posts": posts or [], "topics": topics, "note": note,
            "checked": datetime.now(timezone.utc).isoformat()}


def normalize(platform, handle):
    name = handle.strip().removeprefix("@").lower()
    if platform == "bluesky":
        if "." not in name and len(name) >= 3:
            name += ".bsky.social"
        valid = "." in name and all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", s)
                                    for s in name.split("."))
    elif platform == "mastodon":
        name = name.removesuffix("@mastodon.social")
        valid = re.fullmatch(r"[a-z0-9_]{1,64}(?:@[a-z0-9.-]{1,160})?", name)
    elif platform == "kick":
        valid = re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,24}", name)
    elif platform == "twitch":
        valid = re.fullmatch(r"[a-z0-9_]{1,25}", name)
    else:
        raise HTTPException(404, "Unknown public network.")
    if not valid:
        raise HTTPException(422, "Enter a valid handle, without a profile URL.")
    return name


def bluesky(name):
    profile = fetch(BSKY + "actor.getProfile", params={"actor": name})
    if not profile.get("did"):
        raise HTTPException(404, "Bluesky profile unavailable.")
    feed = optional(lambda: fetch(BSKY + "feed.getAuthorFeed",
                                  params={"actor": name, "filter": "posts_no_replies", "limit": 20}))
    link = "https://bsky.app/profile/" + profile["handle"]
    posts = []
    for item in (feed or {}).get("feed", []):
        p = item.get("post", {})
        record = p.get("record", {})
        if p.get("author", {}).get("did") != profile["did"] or record.get("reply") or item.get("reason"):
            continue
        embed = p.get("embed") or {}
        media = embed.get("media") or embed
        thumb = ((media.get("images") or [{}])[0].get("thumb") or
                 (media.get("external") or {}).get("thumb") or media.get("thumbnail"))
        posts.append(post(record.get("text"), link + "/post/" + p["uri"].split("/")[-1],
                          record.get("createdAt"), reference=p["uri"], image=None if p.get("labels") else thumb, Likes=p.get("likeCount"),
                          Replies=p.get("replyCount"), Reposts=p.get("repostCount")))
    return dashboard("bluesky", profile.get("displayName"), "@" + profile["handle"], profile.get("avatar"),
                     link, {"Followers": profile.get("followersCount"), "Following": profile.get("followsCount"),
                            "Posts": profile.get("postsCount")}, posts[:12],
                     "Original posts from the latest feed page. Replies and reposts excluded." if feed is not None
                     else "Profile available. Bluesky could not return the feed.")


def mastodon(name):
    p = fetch(MASTO + "accounts/lookup", params={"acct": name})
    if not str(p.get("id", "")).isdigit():
        raise HTTPException(404, "Account unknown to mastodon.social.")
    rows = optional(lambda: fetch(MASTO + f"accounts/{p['id']}/statuses",
                                  params={"exclude_replies": "true", "exclude_reblogs": "true", "limit": 12}))
    posts = [post(s.get("spoiler_text") or plain(s.get("content")), s.get("url"), s.get("created_at"),
                  reference=str(s.get("id") or ""), image=None if s.get("sensitive") or s.get("spoiler_text") else
                  (s.get("media_attachments") or [{}])[0].get("preview_url"),
                  Favourites=s.get("favourites_count"), Boosts=s.get("reblogs_count"), Replies=s.get("replies_count"))
             for s in (rows or []) if s.get("visibility") == "public" and not s.get("reblog") and not s.get("in_reply_to_id")]
    handle = p["acct"] if "@" in p["acct"] else p["acct"] + "@mastodon.social"
    return dashboard("mastodon", p.get("display_name"), "@" + handle, p.get("avatar_static"), p.get("url"),
                     {"Followers": p.get("followers_count"), "Following": p.get("following_count"),
                      "Statuses": p.get("statuses_count")}, posts,
                     "Public originals visible to mastodon.social. Remote data may be incomplete." if rows is not None
                     else "The server did not return public statuses.")


_twitch_lock = Lock()
_twitch_token, _expires = "", 0


def twitch_ready():
    return all(getenv(k, "").strip() for k in ("TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET"))


def app_token():
    global _twitch_token, _expires
    if not twitch_ready():
        raise HTTPException(503, "The site owner needs to configure Twitch developer credentials.")
    with _twitch_lock:
        if monotonic() >= _expires:
            try:
                info = fetch("https://id.twitch.tv/oauth2/token", form={
                    "client_id": getenv("TWITCH_CLIENT_ID"), "client_secret": getenv("TWITCH_CLIENT_SECRET"),
                    "grant_type": "client_credentials"})
                _twitch_token = info["access_token"]
                _expires = monotonic() + max(0, int(info["expires_in"]) - 90)
            except (KeyError, ValueError, HTTPException):
                raise HTTPException(502, "Twitch app authorization failed. Check server credentials.") from None
        return _twitch_token


def twitch_get(path, **params):
    return fetch(TWITCH + path, params=params, headers={"Client-Id": getenv("TWITCH_CLIENT_ID")},
                 token=app_token())


def thumbnail(url):
    return safe_url((url or "").replace("%{width}", "640").replace("%{height}", "360")
                    .replace("{width}", "640").replace("{height}", "360"))


def stream_details(live, title, category, language, start, image):
    return {"live": live, "title": (title or "")[:200], "category": (category or "")[:100],
            "language": (language or "")[:12], "start": start if live else None,
            "image": thumbnail(image) if live else None}


def twitch_counts(uid):
    streams = optional(lambda: twitch_get("streams", user_id=uid))
    followers = optional(lambda: twitch_get("channels/followers", broadcaster_id=uid, first=1))
    row = ((streams or {}).get("data") or [{}])[0]
    live = bool(row) if streams is not None else None
    return {
        "metrics": {"Followers": count((followers or {}).get("total")),
                    "Live viewers": count(row.get("viewer_count")) if live else (0 if live is False else None)},
        "stream": stream_details(live, row.get("title"), row.get("game_name"), row.get("language"),
                                 row.get("started_at"), row.get("thumbnail_url")),
        "checked": datetime.now(timezone.utc).isoformat()
    }


def twitch(name):
    users = twitch_get("users", login=name).get("data", [])
    if not users:
        raise HTTPException(404, "Twitch channel not found.")
    p = users[0]
    uid = str(p["id"])
    pulse = twitch_counts(uid)
    videos = optional(lambda: twitch_get("videos", user_id=uid, first=12, sort="time"))
    posts = [post(row.get("title"), row.get("url"), row.get("published_at"),
                  image=thumbnail(row.get("thumbnail_url")), Views=row.get("view_count"))
             for row in (videos or {}).get("data", [])]
    result = dashboard("twitch", p.get("display_name"), "@" + p["login"], p.get("profile_image_url"),
                       "https://www.twitch.tv/" + p["login"],
                       {**pulse["metrics"], "Recent videos": len(posts) if videos is not None else None},
                       posts, "Latest public videos" if videos is not None else "Videos are unavailable right now.")
    return {**result, "broadcaster": uid, "stream": pulse["stream"], "checked": pulse["checked"]}


@lru_cache(maxsize=256)
def short_counts(uid, window):
    result = twitch_counts(uid)
    if all(value is None for value in result["metrics"].values()):
        raise HTTPException(503, "Twitch counts are temporarily unavailable.")
    return result


@router.get("/api/social/twitch/pulse")
def twitch_pulse(response: Response, broadcaster: str = Query(pattern=r"^[0-9]{1,20}$")):
    response.headers["Cache-Control"] = "no-store"
    return short_counts(broadcaster, int(monotonic() // 5))


_kick_lock = Lock()
_kick_token, _kick_expires = "", 0


def kick_ready():
    return all(getenv(k, "").strip() for k in ("KICK_CLIENT_ID", "KICK_CLIENT_SECRET"))


def kick_token():
    global _kick_token, _kick_expires
    if not kick_ready():
        raise HTTPException(503, "Kick is temporarily unavailable.")
    with _kick_lock:
        if monotonic() >= _kick_expires:
            try:
                data = fetch("https://id.kick.com/oauth/token", form={
                    "client_id": getenv("KICK_CLIENT_ID"), "client_secret": getenv("KICK_CLIENT_SECRET"),
                    "grant_type": "client_credentials"})
                _kick_token = data["access_token"]
                _kick_expires = monotonic() + max(0, int(data["expires_in"]) - 90)
            except (KeyError, ValueError, TypeError, HTTPException):
                raise HTTPException(502, "Kick is temporarily unavailable.") from None
        return _kick_token


def kick(name):
    rows = fetch("https://api.kick.com/public/v1/channels", params={"slug": name},
                 token=kick_token()).get("data") or []
    if not rows or rows[0]["slug"].lower() != name:
        raise HTTPException(404, "Kick channel not found.")
    channel = rows[0]
    # Allowlist public stream fields. Never pass the provider's stream object through.
    stream = channel.get("stream") or {}
    live = stream.get("is_live")
    if type(live) is not bool:
        live = None
    category = (channel.get("category") or {}).get("name")
    info = stream_details(live, channel.get("stream_title"), category, stream.get("language"),
                          stream.get("start_time"), None if stream.get("is_mature") else stream.get("thumbnail"))
    result = dashboard("kick", name, "@" + name, None, "https://kick.com/" + name,
                       {"Live viewers": stream.get("viewer_count") if live else (0 if live is False else None)}, [])
    return {**result, "stream": info, "about": (channel.get("channel_description") or "")[:600]}


@lru_cache(maxsize=128)
def profile_for(platform, name, window):
    return {"bluesky": bluesky, "mastodon": mastodon, "twitch": twitch, "kick": kick}[platform](name)


@router.get("/api/social/{platform}")
def public_profile(platform: str, response: Response, handle: str = Query(min_length=1, max_length=240)):
    name = normalize(platform, handle)
    response.headers["Cache-Control"] = "no-store"
    period = {"kick": 10, "twitch": 30}.get(platform, 120)
    try:
        return profile_for(platform, name, int(monotonic() // period))
    except (KeyError, TypeError, AttributeError, IndexError):
        raise HTTPException(502, "Unexpected profile response. Try again later.") from None
