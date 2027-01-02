"""Meta Login for Business, user-token configuration. Access tokens stay on the server."""
import base64
from datetime import datetime, timezone, timedelta
import hashlib
import json
import os
import re
from urllib.parse import urlencode, urlsplit

from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel, Field

if __package__:
    from .networks import dashboard, fetch, post, optional
else:
    from networks import dashboard, fetch, post, optional


def config():
    return {k: os.getenv("META_" + k, "").strip()
            for k in ("APP_ID", "APP_SECRET", "CONFIG_ID", "REDIRECT_URI", "TOKEN_KEY")}


def ready():
    c = config()
    uri = urlsplit(c["REDIRECT_URI"])
    return (all(c.values()) and len(c["TOKEN_KEY"]) >= 32 and uri.scheme == "https"
            and bool(uri.hostname) and not uri.query and not uri.fragment and uri.path == "/")


def version():
    value = os.getenv("META_GRAPH_VERSION", "v27.0")
    if not re.fullmatch(r"v[0-9]{2}\.0", value):
        raise HTTPException(503, "Invalid Meta Graph version.")
    return value


def box():
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(config()["TOKEN_KEY"].encode()).digest()))


def graph(path, token=None, **params):
    return fetch("https://graph.facebook.com/" + version() + "/" + path, token=token, params=params, private=True)


def pages(token, instagram):
    fields = "id,name" + (",instagram_business_account" if instagram else "")
    result = graph("me/accounts", token, fields=fields, limit=100)
    accounts = []
    for row in result.get("data", []):
        asset = (row.get("instagram_business_account") or {}).get("id") if instagram else row.get("id")
        if asset and str(asset).isdigit():
            accounts.append({"id": str(asset), "name": row.get("name", "Managed Page")})
    return accounts


def read_account(token, platform, account):
    uid = account["id"]
    if platform == "instagram":
        user = graph(uid, token, fields="username,followers_count,follows_count,media_count,profile_picture_url")
        feed = optional(lambda: graph(uid + "/media", token,
                        fields="caption,media_type,permalink,timestamp,like_count,comments_count", limit=12))
        posts = [post(r.get("caption") or r.get("media_type"), r.get("permalink"), r.get("timestamp"),
                      Likes=r.get("like_count"), Comments=r.get("comments_count")) for r in (feed or {}).get("data", [])]
        name = user.get("username") or account["name"]
        return dashboard(platform, name, "@" + name, user.get("profile_picture_url"),
                         "https://www.instagram.com/" + name + "/", {
                             "Followers": user.get("followers_count"), "Following": user.get("follows_count"),
                             "Media": user.get("media_count")}, posts,
                         "Recent professional media. Hidden likes may be unavailable." if feed is not None
                         else "Profile loaded. Check Instagram media permissions.")
    page = graph(uid, token, fields="name,link,picture,followers_count,access_token")
    page_token = page.get("access_token")
    feed = None
    if page_token:
        feed = optional(lambda: graph(uid + "/published_posts", page_token,
                        fields="message,permalink_url,created_time,reactions.limit(0).summary(true),comments.limit(0).summary(true),shares", limit=12))
        if feed is None:
            feed = optional(lambda: graph(uid + "/posts", page_token, fields="message,permalink_url,created_time", limit=12))
    posts = [post(r.get("message"), r.get("permalink_url"), r.get("created_time"),
                  Reactions=r.get("reactions", {}).get("summary", {}).get("total_count"),
                  Comments=r.get("comments", {}).get("summary", {}).get("total_count"),
                  Shares=r.get("shares", {}).get("count")) for r in (feed or {}).get("data", [])]
    total = sum(p["metrics"]["Reactions"] for p in posts) if posts and all(
        p["metrics"]["Reactions"] is not None for p in posts) else None
    return dashboard(platform, page.get("name"), "Managed Page", page.get("picture", {}).get("data", {}).get("url"),
                     page.get("link"), {"Followers": page.get("followers_count"),
                     "Recent posts": len(posts) if feed is not None else None, "Recent reactions": total}, posts,
                     "Reaction totals cover the posts shown. Unavailable fields are marked with a dash."
                     if feed is not None else "Page connected. The granted permissions did not return posts.")


class Exchange(BaseModel):
    state: str = Field(min_length=10, max_length=3000)
    code: str = Field(min_length=1, max_length=8192)


def meta_routes(database):
    router = APIRouter(prefix="/api/meta")

    def identity(response: Response, authorization: str = Header(default="")):
        response.headers["Cache-Control"] = "private, no-store"
        if not ready() or database() is None:
            raise HTTPException(503, "The site owner needs to finish Meta and Firebase Admin setup.")
        if not authorization.startswith("Bearer "):
            raise HTTPException(401, "Sign into SocialDash again.")
        from firebase_admin import auth
        try:
            return auth.verify_id_token(authorization[7:])["uid"]
        except Exception:
            raise HTTPException(401, "Could not verify your SocialDash session.") from None

    def document(uid):
        return database().collection("socialdash_private").document(uid)

    def connected(uid):
        snap = document(uid).get(timeout=6)
        try:
            saved = (snap.to_dict() or {})["connection"]
            payload = json.loads(box().decrypt(saved.encode(), ttl=60 * 24 * 3600))
            if payload["uid"] != uid or payload["kind"] != "connection" or payload["until"] <= datetime.now(timezone.utc).timestamp():
                raise InvalidToken
            return payload["token"]
        except (InvalidToken, ValueError, KeyError, TypeError, AttributeError):
            raise HTTPException(409, "Connect Meta to choose a managed account.") from None

    @router.post("/start")
    def start(uid: str = Depends(identity)):
        c = config()
        state = box().encrypt(json.dumps({"uid": uid, "kind": "login"}).encode()).decode()
        params = {"client_id": c["APP_ID"], "config_id": c["CONFIG_ID"], "response_type": "code",
                  "redirect_uri": c["REDIRECT_URI"], "state": state, "override_default_response_type": "true"}
        return {"url": f"https://www.facebook.com/{version()}/dialog/oauth?" + urlencode(params), "state": state}

    @router.post("/finish")
    def finish(body: Exchange, uid: str = Depends(identity)):
        try:
            payload = json.loads(box().decrypt(body.state.encode(), ttl=600))
            if payload != {"uid": uid, "kind": "login"}:
                raise InvalidToken
        except (InvalidToken, ValueError):
            raise HTTPException(400, "Login expired or session changed. Reconnect Meta.") from None
        c = config()
        result = graph("oauth/access_token", client_id=c["APP_ID"], client_secret=c["APP_SECRET"],
                       redirect_uri=c["REDIRECT_URI"], code=body.code)
        if not result.get("access_token"):
            raise HTTPException(403, "Meta did not authorize this connection.")
        expires = datetime.now(timezone.utc) + timedelta(seconds=min(int(result.get("expires_in") or 3600), 60*86400))
        record = {"uid": uid, "kind": "connection", "token": result["access_token"], "until": expires.timestamp()}
        document(uid).set({"connection": box().encrypt(json.dumps(record).encode()).decode(), "expiresAt": expires}, timeout=6)
        return {"connected": True}

    @router.post("/disconnect")
    def disconnect(uid: str = Depends(identity)):
        document(uid).delete(timeout=6)
        return {"removed": True}

    @router.get("/{platform}")
    def read(platform: str, asset: str = "", uid: str = Depends(identity)):
        if platform not in ("facebook", "instagram"):
            raise HTTPException(404, "Unsupported Meta platform.")
        token = connected(uid)
        accounts = pages(token, platform == "instagram")
        if not asset:
            return {"accounts": accounts}
        chosen = next((row for row in accounts if row["id"] == asset), None)
        if not chosen:
            raise HTTPException(403, "This account was not granted. Reconnect Meta.")
        return read_account(token, platform, chosen)

    return router
