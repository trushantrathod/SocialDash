"""First-week view estimates from consistent, creator-provided historical labels."""
import csv
import io
import math
from datetime import date, timedelta, datetime, timezone
from statistics import mean, median
from threading import BoundedSemaphore

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, ValidationError
from starlette.concurrency import run_in_threadpool

router = APIRouter()
slots = BoundedSemaphore(2)
MAX_BYTES = 128 * 1024


class ForecastInput(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    history: str = Field(min_length=1, max_length=MAX_BYTES)


def parse_history(raw):
    reader = csv.DictReader(io.StringIO(raw.lstrip("\ufeff")), strict=True)
    if reader.fieldnames != ["date", "title", "views_7d"]:
        raise ValueError("Use the CSV header date,title,views_7d in that order.")
    rows = []
    today = datetime.now(timezone.utc).date()
    for line, row in enumerate(reader, 2):
        if len(rows) >= 500:
            raise ValueError("Use up to 500 uploads.")
        try:
            day = date.fromisoformat(row["date"].strip())
            title = row["title"].strip()
            views = int(row["views_7d"])
            if None in row or not 1 <= len(title) <= 200 or not 0 <= views <= 10**12:
                raise ValueError
        except (ValueError, AttributeError, TypeError):
            raise ValueError(f"Check the date, title and non-negative view count on row {line}.") from None
        if day > today - timedelta(days=7):
            raise ValueError(f"Row {line} needs a full seven days of history.")
        rows.append((day, title, views))
    if len(rows) < 20:
        raise ValueError("Add at least 20 completed uploads with first-week views.")
    if len({(d, title.casefold()) for d, title, _ in rows}) != len(rows):
        raise ValueError("Remove duplicate uploads with matching dates and titles.")
    return sorted(rows, key=lambda r: r[0])


def fit_predict(train, titles):
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import Ridge

    words = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), max_features=5000)
    x = words.fit_transform([item[1] for item in train])
    model = Ridge(alpha=1.0, solver="lsqr")
    model.fit(x, [math.log1p(item[2]) for item in train])
    features = words.transform(titles)
    values = model.predict(features)
    return [round(math.expm1(max(0, min(float(v), math.log1p(10**12))))) for v in values], features.nnz


def estimate(title, history):
    title = title.strip()
    if not title:
        raise ValueError("Enter a proposed title.")
    rows = parse_history(history)
    # Hold out the newest fifth. Purge labels that would not yet exist at the split.
    cutoff = rows[-math.ceil(len(rows) / 5)][0]
    train = [r for r in rows if r[0] <= cutoff - timedelta(days=7)]
    test = [r for r in rows if r[0] >= cutoff]
    if len(train) < 10:
        raise ValueError("Use more history. At least 10 uploads must finish their first week before the test period.")
    predictions, _ = fit_predict(train, [r[1] for r in test])
    base = median(r[2] for r in train)
    model_error = mean(abs(p - r[2]) for p, r in zip(predictions, test))
    base_error = mean(abs(base - r[2]) for r in test)
    final, overlap = fit_predict(rows, [title])
    use_model = model_error < base_error and overlap > 0
    return {"estimate": final[0] if use_model else round(median(r[2] for r in rows)),
            "method": "Based on similar titles" if use_model else "Based on your usual views",
            "reason": ("This title has too little in common with your past titles." if not overlap else
                       "Using titles gave closer estimates for your recent videos." if use_model else
                       "Your typical view count was at least as accurate as using titles."),
            "model_mae": round(model_error, 2), "baseline_mae": round(base_error, 2),
            "train": len(train), "test": len(test), "total": len(rows)}


@router.post("/api/ai/forecast")
async def forecast(request: Request):
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "Use a smaller file. The request limit is 128 KiB.")
        raw.extend(chunk)
    try:
        args = ForecastInput.model_validate_json(bytes(raw))
    except ValidationError:
        raise HTTPException(422, "Supply a title of up to 120 characters and CSV history.") from None
    if not slots.acquire(blocking=False):
        raise HTTPException(429, "Two estimates are running. Try again shortly.")
    try:
        return await run_in_threadpool(estimate, args.title, args.history)
    except (ValueError, csv.Error) as error:
        raise HTTPException(422, str(error)) from None
    finally:
        slots.release()
