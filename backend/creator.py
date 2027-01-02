"""Bounded, on-demand analysis for social posts, streams and public replies."""

import re
from statistics import median, mean
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, ValidationError

if __package__:
    from . import networks
    from .audience_ai import analyze_sentiment, build_insights, clean, FILLER, REQUEST, shorten
else:
    import networks
    from audience_ai import analyze_sentiment, build_insights, clean, FILLER, REQUEST, shorten

router = APIRouter(prefix="/api/ai")
Count = Annotated[int, Field(ge=0, le=10**13, strict=True)]
METRICS = {
    "twitch": ["Views"],
    "kick": [],
    "bluesky": ["Likes", "Replies", "Reposts"],
    "mastodon": ["Favourites", "Replies", "Boosts"],
}


class Item(BaseModel):
    text: str = Field(max_length=850)
    metrics: dict[str, Count | None] = Field(max_length=4)


class Sample(BaseModel):
    viewers: Count
    time: Count


class Snapshot(BaseModel):
    platform: Literal["twitch", "bluesky", "mastodon", "kick"]
    posts: list[Item] = Field(default_factory=list, max_length=12)
    category: str = Field(default="", max_length=110)
    title: str = Field(default="", max_length=210)
    live: bool | None = None
    points: list[Sample] = Field(default_factory=list, max_length=180)
    question: str = Field(default="", max_length=200)


class Feedback(BaseModel):
    platform: Literal["twitch", "bluesky", "mastodon", "kick"]
    reference: str = Field(default="", max_length=380)
    text: str = Field(default="", max_length=16000)


async def bounded(request, schema):
    buf = bytearray()
    async for block in request.stream():
        if len(buf) + len(block) > 96 * 1024:
            raise HTTPException(413, "Please use a shorter sample.")
        buf.extend(block)
    try:
        return schema.model_validate_json(buf)
    except ValidationError:
        raise HTTPException(
            422, "We couldn’t read this sample. Check the input and try again."
        ) from None


def normalized(text):
    text = re.sub(r"\b\d{1,2}(:\d\d)?\s*(am|pm)\b", " ", text, flags=re.I)
    return " ".join(clean(text).split())


def descriptions(texts):
    """Select a contiguous descriptive phrase, discounting common boilerplate."""
    from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
    from textblob.en import tag

    docs = [normalized(text) for text in texts]
    stop = ENGLISH_STOP_WORDS.union(FILLER, "vod live streaming stream media replay edition".split())
    stop = (stop - {"post", "video"}) | {"cheating", "beta", "update", "video", "episode", "part"}
    out = [("", None)] * len(texts)
    if not any(docs):
        return out
    model = TfidfVectorizer(
        ngram_range=(1, 3),
        max_features=3000,
        sublinear_tf=True,
        token_pattern=r"(?u)\b[^\W\d_][\w+#-]{1,32}\b",
    )
    try:
        matrix = model.fit_transform(docs)
    except ValueError:
        return out
    names = model.get_feature_names_out()
    sim = cosine_similarity(matrix)
    for i in range(len(docs)):
        row = matrix.getrow(i)
        candidates = []
        nouns = {word.lower() for word, pos in tag(texts[i][:250]) if pos.startswith("NN")}
        for idx, weight in zip(row.indices, row.data):
            phrase = str(names[idx])
            words = phrase.split()
            if (
                words[0] in stop
                or words[-1] in stop
                or len(phrase) < 4
                or words[-1] not in nouns
                or (len(words) == 1 and phrase == "post")
                or any(w in ENGLISH_STOP_WORDS for w in words)
            ):

                continue
            # Never stitch unrelated words into an apparent quotation.
            found = re.search(r"(?<!\w)" + re.escape(phrase) + r"(?!\w)", texts[i], re.I)
            if not found:
                continue
            score = (
                (weight**0.45)
                * (1 if len(words) == 1 else 1.9 if len(words) == 2 else 1.65)
                / (1 + found.start() / 36)
            )
            candidates.append((score, found[0]))
        phrase = max(candidates)[1] if candidates else ""
        matches = [j for j in range(len(texts)) if j != i and sim[i, j] >= 0.24]
        other = max(matches, key=lambda j: sim[i, j]) if matches else None
        out[i] = (phrase, other)
    return out


def fmt(value):
    return f"{value:,.1f}".rstrip("0").rstrip(".")


def content_plan(snap, key, labels):
    ranked = sorted(
        ((p.metrics[key], i) for i, p in enumerate(snap.posts) if p.metrics.get(key) is not None),
        key=lambda r: -r[0],
    )
    if not ranked or not ranked[0][0]:
        return None
    value, index = ranked[0]
    typical = median(v for v, _ in ranked)
    label, other = labels[index]
    stream = snap.platform == "twitch"
    subject = label or ("your top stream" if stream else "your top post")
    unit = "video" if stream else "post"
    why = f"This {unit} has {value:,} {key.lower()}."
    if len(ranked) > 1:
        why += f" The median across {len(ranked)} recent {unit}s is {fmt(typical)}."
    if key == "Replies":
        title = f"Ask a follow-up about {subject}"
        if re.search(r"\b(photo|photos|camera roll|picture)\b", snap.posts[index].text, re.I):
            title = "Turn your photo prompt into a weekly challenge"
        steps = [
            "Start with the part of the original post that could have two answers.",
            "Give two concrete options and ask readers which they would choose.",
            "Reply to the first few answers with one follow-up question.",
        ]
        if "photo prompt" in title:
            steps = [
                "Choose a new photo theme and share your own example first.",
                "Ask readers to reply with one image and a short story about it.",
                "Let readers vote on next week’s theme.",
            ]
    elif key in {"Reposts", "Boosts"}:
        title = f"Make a shareable guide to {subject}"
        steps = [
            "Lead with one useful takeaway from the original post.",
            "Turn it into a three-point checklist that makes sense on its own.",
            "Finish with a source or a link readers can pass along.",
        ]
    elif stream:
        title = f"Turn {subject} into a short highlight"
        steps = [
            "Find a moment where the outcome changes or you answer a question.",
            "Start the clip with the payoff, then show how you got there.",
            "Name the next stream and tell viewers what you’ll try live.",
        ]
    else:
        title = (
            f"Explain “{label}” with a real example" if label else "Add a real example to your top post"
        )
        steps = [
            "Open with a new example or a result people can see.",
            "Explain what you changed since the original post in one sentence.",
            "End with a practical tip readers can try themselves.",
        ]
    return {
        "goal": key,
        "title": title,
        "why": why,
        "steps": steps,
        "source": index,
        "similar": other,
        "value": value,
        "typical": typical,
        "size": len(ranked),
        "measure": f"Compare {key.lower()} with the original after both have been public for the same amount of time.",
    }


def stream_plan(snap):
    topic = snap.category.strip() or descriptions([snap.title])[0][0]
    points = sorted(snap.points, key=lambda p: p.time)
    values = [p.viewers for p in points]
    # Keep inference inside the observed stream. A shallow tree separates sustained
    # levels of concurrent viewers, so one isolated tick cannot define a highlight.
    segment = None
    if len(points) >= 9 and min(values) != max(values):
        from sklearn.tree import DecisionTreeRegressor

        x = [[i] for i in range(len(points))]
        model = DecisionTreeRegressor(max_leaf_nodes=4, min_samples_leaf=3, random_state=0)
        leaves = model.fit(x, values).apply(x)
        runs = [[i for i, label in enumerate(leaves) if label == leaf] for leaf in sorted(set(leaves))]
        best = max(runs, key=lambda run: mean(values[i] for i in run))
        if len(runs) > 1:
            segment = {
                "start": points[best[0]].time,
                "end": points[best[-1]].time,
                "average": round(mean(values[i] for i in best), 1),
            }
    label = f" for {topic}" if topic else ""
    if segment:
        title = "Review the strongest stretch of your stream"
        why = (
            f"That stretch averaged {fmt(segment['average'])} viewers across the sampled readings. "
            f"Your median this visit was {fmt(median(values))}."
        )
        steps = [
            "Check what was happening at the highlighted time in your recording or notes.",
            "Try the same format near the start of your next broadcast.",
            "Save a short clip of the moment and ask chat what to explore next.",
        ]
    else:
        title = "Try an audience vote" + label
        why = (
            "We haven’t recorded a live audience for this visit yet. Try this opening on your next stream."
            if not values
            else f"Your highest observed count is {max(values):,} across {len(values)} live readings. "
            + (
                "Collect at least nine readings to look for a sustained high point."
                if len(values) < 9
                else "There isn’t a distinct high point yet."
            )
        )
        steps = [
            f"Open with two options{label} and let chat pick one.",
            "Spend five minutes trying the winning option. Note when you start.",
            "Ask chat for one improvement before you move on.",
        ]
    return {
        "goal": "Live viewers",
        "title": title,
        "why": why,
        "steps": steps,
        "segment": segment,
        "size": len(values),
        "value": max(values) if values else None,
        "typical": median(values) if values else None,
        "measure": "Compare viewer counts before and after the segment. A change alone can’t tell you what caused it.",
    }


def answer(snap, plans):
    q = snap.question.lower().strip()
    if not q:
        return None
    if re.search(
        r"\b(why|caused|income|earn|revenue|retention|tomorrow|impressions|demographics|age|location)\b",
        q,
    ):
        return {
            "text": "These public counts can’t answer that. Ask about a recent item, typical results or what to try next."
        }
    if re.search(r"\b(next|idea|ideas|recommend|try|improve)\b", q):
        return {"text": plans[0]["title"] + ". " + plans[0]["steps"][0]}
    requested = next(
        (
            k
            for k in ("live viewers", "views", "likes", "favourites", "replies", "boosts", "reposts")
            if k in q
        ),
        None,
    )
    if requested and not any(
        p["goal"].lower() == requested and p.get("value") is not None for p in plans
    ):
        return {"text": "There isn’t enough data for that metric in this sample."}
    for p in plans:
        metric = p["goal"].lower()
        matches = (
            metric in q
            or (metric == "live viewers" and re.search(r"peak|live|viewers", q))
            or (metric == "replies" and "repl" in q)
        )
        if not matches:
            continue
        if p.get("value") is None:
            return {"text": p["why"]}
        if "average" in q:
            values = (
                [pt.viewers for pt in snap.points]
                if metric == "live viewers"
                else [
                    post.metrics[p["goal"]]
                    for post in snap.posts
                    if post.metrics.get(p["goal"]) is not None
                ]
            )
            return {
                "text": f"The average is {fmt(mean(values))} {metric} across {len(values)} observations."
            }
        if re.search(r"typical|median|usual", q):
            return {
                "text": f"The median is {fmt(p['typical'])} {metric} across {p['size']} observations."
            }
        return {
            "text": (
                p["why"]
                if metric != "live viewers"
                else f"The highest sampled count this visit is {p['value']:,} live viewers."
            ),
            "source": p.get("source"),
        }
    if re.search(r"\b(best|most|top|strongest|typical|median)\b", q):
        return {"text": plans[0]["why"], "source": plans[0].get("source")}
    if snap.posts:
        from sklearn.feature_extraction.text import TfidfVectorizer

        try:
            x = TfidfVectorizer(stop_words="english", ngram_range=(1, 2)).fit_transform(
                [p.text for p in snap.posts] + [q]
            )
            scores = (x[:-1] @ x[-1:].T).toarray().ravel()
            if scores.max() > 0:
                return {
                    "text": "This is the closest match among your recent titles or posts.",
                    "source": int(scores.argmax()),
                }
        except ValueError:
            pass
    return {"text": "I couldn’t match that to this sample. Try one of the suggested questions."}


def analyze(snap):
    labels = descriptions([p.text for p in snap.posts])
    plans = [content_plan(snap, k, labels) for k in METRICS[snap.platform]]
    plans = [p for p in plans if p]
    if snap.platform in ("twitch", "kick"):
        plans.append(stream_plan(snap))
    if not plans:
        plans.append(
            {
                "goal": "Replies",
                "title": "Find a topic people want to discuss",
                "why": "There aren’t enough public reactions to rank your posts yet.",
                "steps": [
                    "Choose one thing you learned this week.",
                    "Show a short example and ask what others would do.",
                    "Use a reply as the starting point for your next post.",
                ],
                "measure": "Record replies after one day. Use that as your first comparison.",
            }
        )
    return {"plans": plans, "answer": answer(snap, plans)}


def public_replies(platform, ref):
    if platform == "bluesky" and re.fullmatch(
        r"at://did:(?:plc|web):[A-Za-z0-9.:%_-]+/app\.bsky\.feed\.post/[A-Za-z0-9._~-]+", ref
    ):
        obj = networks.fetch(
            networks.BSKY + "feed.getPostThread", params={"uri": ref, "depth": 1, "parentHeight": 0}
        )
        thread = obj.get("thread", {})
        if not thread.get("post"):
            raise HTTPException(404, "This conversation is unavailable.")
        author = thread["post"].get("author", {}).get("did")
        result = []
        for reply in thread.get("replies") or []:
            p = reply.get("post") or {}
            if not p or p.get("labels") or (author and p.get("author", {}).get("did") == author):
                continue
            result.append((p.get("record") or {}).get("text") or "")
        return result
    if platform == "mastodon" and re.fullmatch(r"[0-9]{1,24}", ref):
        obj = networks.fetch(networks.MASTO + "statuses/" + ref + "/context")
        return [
            networks.plain(r.get("content"))
            for r in obj.get("descendants", [])
            if r.get("visibility") == "public"
            and str(r.get("in_reply_to_id")) == ref
            and not r.get("sensitive")
            and not r.get("spoiler_text")
            and not r.get("reblog")
        ]
    raise HTTPException(422, "Select a public post or paste a sample.")


def feedback(sample):
    if sample.reference and sample.text:
        raise HTTPException(422, "Select one source.")
    lines = (
        public_replies(sample.platform, sample.reference)
        if sample.reference
        else sample.text.splitlines()
    )
    if not sample.reference and len(lines) > 100:
        raise HTTPException(422, "Use up to 100 lines.")
    comments = [{"text": shorten(s, 500)} for s in lines if s.strip()][:100]
    sentiment = analyze_sentiment(comments)
    report = build_insights(comments)
    return {
        "count": len(comments),
        "sentiment": sentiment,
        "topics": report["topics"][:4],
        "requests": report["requests"],
        "unique": report["unique"],
        "questions": [c["text"] for c in comments if REQUEST.search(clean(c["text"]))][:5],
        "examples": {
            tone: [c["text"] for c in comments if c.get("tone") == tone][:5]
            for tone in ["positive", "neutral", "negative"]
        },
    }


@router.post("/coach")
async def coach_route(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return await run_in_threadpool(analyze, await bounded(request, Snapshot))


@router.post("/feedback")
async def feedback_route(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return await run_in_threadpool(feedback, await bounded(request, Feedback))
