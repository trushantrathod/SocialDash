"""Local, bounded text analysis. Never download models or send text to another service."""
import re
import logging
from collections import Counter

# Keep common creator boilerplate from dominating the topic names.
FILLER = set("""
amazing awesome best bro can channel comment content did do doing excellent explain
fantastic good great guys hello help hey hi like love make making more much need
new next nice people please pls really share show sir subscribe thank thanks
tutorial tutorials upload video videos want watch watching work wow youtube
bhai hai hain ka ki ko kya mein bhi aur se
cover covered post posted today tomorrow yesterday december january february march april
may june july august september october november edt est utc gmt pst pdt pm
lol omg yes nice cool plz man let time gonna just sure thing things
""".split())
REQUEST = re.compile(
    r"\?|\b(please|pls|plz|could you|can you|would you|how (do|can|to)|"
    r"i wish|we need|i need|i want|would love|make a|banao|batao)\b", re.I
)


def clean(text):
    return re.sub(r"https?://\S+|www\.\S+|@\S+", " ", text[:1500].lower()).strip()


def shorten(text, maximum=220):
    text = " ".join(text.split())
    return text if len(text) <= maximum else text[:maximum - 1].rstrip() + "…"


def excerpt(comment):
    return {"id": comment.get("id", ""), "text": shorten(comment["text"]),
            "likes": comment.get("likes", 0), "tone": comment.get("tone")}


def build_insights(comments):
    """Group related comments without forcing outliers into a fixed number of topics."""
    rows, docs, seen = [], [], set()
    for comment in comments[:100]:
        doc = clean(comment["text"])
        fingerprint = " ".join(re.findall(r"\w+", doc))
        if not fingerprint or fingerprint in seen:
            continue
        seen.add(fingerprint)
        docs.append(doc)
        rows.append(comment)

    result = {"unique": len(rows), "topics": [], "grouped": 0,
              "requests": sum(bool(REQUEST.search(doc)) for doc in docs)}
    if len(rows) < 2:
        return result

    from sklearn.cluster import AgglomerativeClustering
    from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer

    vectorizer = TfidfVectorizer(
        ngram_range=(1, 2), sublinear_tf=True, max_features=3500,
        stop_words=sorted(ENGLISH_STOP_WORDS.union(FILLER)),
        token_pattern=r"(?u)\b[^\W\d_][\w+#]{0,39}(?![\w+#])", lowercase=False,
    )
    try:
        matrix = vectorizer.fit_transform(docs)
    except ValueError as error:
        if "empty vocabulary" in str(error):
            return result
        raise
    usable = matrix.getnnz(axis=1).nonzero()[0]
    if len(usable) < 2:
        return result
    x = matrix[usable]
    # A 100 x 100 distance matrix at most, even for long comments.
    distance = (1 - (x @ x.T).toarray()).clip(0, 1)
    distance.flat[::x.shape[0] + 1] = 0
    labels = AgglomerativeClustering(
        n_clusters=None, distance_threshold=0.81, metric="precomputed", linkage="average"
    ).fit_predict(distance)
    terms = vectorizer.get_feature_names_out()
    groups = {}
    for index, label in zip(usable.tolist(), labels.tolist()):
        groups.setdefault(label, []).append(index)

    for indices in groups.values():
        if len(indices) < 2:
            continue
        block = matrix[indices]
        frequency = block.getnnz(axis=0)
        weights = block.sum(axis=0).A1
        common = [int(i) for i in frequency.nonzero()[0] if frequency[i] >= 2]
        if not common:
            continue
        def score(i):
            return weights[i] * (1.38 if " " in terms[i] else 1)
        common.sort(key=score, reverse=True)
        topic = shorten(str(terms[common[0]]), 60)
        # Preserve spelling like Firebase or iPhone when it appears in a comment.
        matches = [re.search(r"\b" + re.escape(topic) + r"(?!\w)", rows[i]["text"], re.I) for i in indices]
        original = next((m[0] for m in matches if m and not m[0].islower()), topic)
        title = original[:1].upper() + original[1:]
        tags = []
        for i in common[1:]:
            word = str(terms[i])
            if not set(word.split()).intersection(" ".join([topic] + tags).split()):
                tags.append(word)
            if len(tags) == 3:
                break
        requests = [i for i in indices if REQUEST.search(docs[i])]
        tones = Counter(rows[i].get("tone") for i in indices)
        ranked = sorted(indices, key=lambda i: (i in requests, rows[i].get("likes", 0)), reverse=True)
        examples = [excerpt(rows[i]) for i in ranked[:3]]
        # These briefs are templates. A statement is never passed off as a viewer request.
        if requests:
            # A short, relevant how/why question can itself be a useful title.
            question = re.search(r"\b(?:how|why|what|when|where|which)\b[^?!\n]{5,95}\?",
                                 examples[0]["text"], re.I)
            if question and topic in question[0].lower() and not re.search(r"@|https?://", question[0]):
                idea = question[0][:1].upper() + question[0][1:]
            else:
                idea = f"{title} for beginners"
            steps = [f"Read the viewer’s comment about {original} and give your short answer first.",
                     "Show one real example. Explain what you did and what happened.",
                     "Point out one mistake to avoid and ask what viewers want to try next."]
        elif tones["negative"] > len(indices) / 2:
            idea = f"What went wrong with {original}?"
            steps = ["Check the concern in the comments before recording.",
                     "Show what happened and try a fix on camera.",
                     "Show the result and ask whether it worked for your viewers."]
        else:
            idea = f"{title} behind the scenes"
            steps = [f"Show the moment about {original} that people noticed.",
                     "Explain one choice you made and show another option.",
                     "Ask which option viewers would choose and why."]
        result["topics"].append({
            "label": shorten(title, 60), "tags": [shorten(tag, 40) for tag in tags],
            "count": len(indices), "requests": len(requests),
            "examples": examples, "idea": shorten(idea, 120), "steps": [shorten(s, 160) for s in steps],
        })
    result["topics"].sort(key=lambda t: (-t["requests"], -t["count"], t["label"]))
    result["topics"] = result["topics"][:6]
    result["grouped"] = sum(t["count"] for t in result["topics"])
    return result


def analyze_sentiment(comments):
    if not comments:
        return None
    try:
        from textblob import TextBlob

        scores = [TextBlob(c["text"]).sentiment.polarity for c in comments]
        counts = {"positive": 0, "neutral": 0, "negative": 0}
        for comment, score in zip(comments, scores):
            label = "positive" if score > 0.1 else "negative" if score < -0.1 else "neutral"
            counts[label] += 1
            comment["tone"] = label
        percentages = {k: round(n * 100 / len(scores)) for k, n in counts.items()}
        percentages[max(counts, key=counts.get)] += 100 - sum(percentages.values())
        return {"distribution": percentages, "counts": counts, "score": round(sum(scores) / len(scores), 2)}
    except Exception as exc:
        logging.getLogger("uvicorn.error").warning("TextBlob unavailable (%s). Retaining video results.", type(exc).__name__)
        return None


