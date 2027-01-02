"""Grounded dashboard questions. All ranking and answer logic runs on the API."""
import re
from pydantic import BaseModel, Field


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=240)
    uploads: str = Field(pattern=r"^UU[A-Za-z0-9_-]{22}$")


def answer(question, data):
    def out(text, source, quotes=()):
        return {"text": text, "source": source,
                "quotes": [{"text": q["text"][:250], "id": q.get("id")} for q in quotes]}

    missing = out("There’s not enough information in this sample. Try a topic, sentiment or view count.",
                  "Current upload only")
    q = question.lower()
    latest = data.get("latest")
    topics = (data.get("insights") or {}).get("topics", [])
    if re.search(r"\b(why|retention|traffic|income|revenue|yesterday|tomorrow|predict|drop|dropped|growth|impressions|ctr)\b", q):
        return missing
    if re.search(r"most (watched|viewed|popular)|top videos?", q):
        if not data.get("top"):
            return missing
        best = data["top"][0]
        return out(f"{best['title']} leads with {best['views']:,} views.", "Most watched")
    if re.search(r"\b(views?|likes?|how many comments)\b", q):
        if not latest:
            return missing
        return out(" · ".join(f"{latest[k]:,} {k}" for k in ("views", "likes", "comments")
                              if latest.get(k) is not None), latest["title"])
    mood = re.search(r"\b(sentiment|negative|positive|neutral|tone|complaints?)\b", q)
    if mood:
        if not data.get("sentiment"):
            return missing
        key = "negative" if mood[0].startswith("complaint") else mood[0]
        return out(", ".join(f"{v} {k}" for k, v in data["sentiment"]["counts"].items()),
                   f"Estimated tone · {data['total_analyzed']} sampled comments", data["topComments"].get(key, []))
    if re.search(r"\b(next|ideas?|requests?|asking|want|suggestions?)\b", q):
        top = max(topics, key=lambda t: t["requests"], default=None)
        if not top or not top["requests"]:
            return out("No repeated topic had a clear request.", "Comments on your latest upload")
        return out(f"Try “{top['idea']}”. {top['requests']} of {top['count']} comments in this topic look like questions or requests.",
                   "Suggestion based on recurring feedback", top["examples"][:2])
    if re.search(r"\b(topics?|themes?|discussed|recurring)\b", q):
        return out(" · ".join(f"{t['label']} ({t['count']})" for t in topics) or "No repeated themes.",
                   "Distinct text comments")
    examples = [e for t in topics for e in t["examples"]]
    if examples:
        from sklearn.feature_extraction.text import TfidfVectorizer
        try:
            m = TfidfVectorizer(stop_words="english").fit_transform([e["text"] for e in examples] + [q])
            scores = (m[:-1] @ m[-1:].T).toarray().ravel()
            matches = [examples[i] for i in scores.argsort()[::-1][:3] if scores[i] > 0]
            if matches:
                return out("These excerpts match your question.", "Matching viewer comments", matches)
        except ValueError:
            pass
    return missing
