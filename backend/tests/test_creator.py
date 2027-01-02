from unittest import TestCase
from unittest.mock import patch
from fastapi.testclient import TestClient
import main

api = TestClient(main.app)
BSKY_POST = "at://did:plc:abcd/app.bsky.feed.post/3abc"


class CreatorFeatures(TestCase):
    def test_goal_ranking_handles_missing_counts(self):
        rows = [
            {"text": "First post about hiking", "metrics": {"Likes": None, "Replies": 9}},
            {"text": "Another post about hiking", "metrics": {"Likes": 28, "Replies": 1}},
            {"text": "A climbing lesson", "metrics": {"Likes": 0, "Replies": 0}},
        ]
        data = {"platform": "bluesky", "posts": rows, "question": "Which got the most replies?"}
        response = api.post("/api/ai/coach", json=data)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["cache-control"], "no-store")
        res = response.json()
        likes, replies = res["plans"]
        self.assertEqual((likes["source"], likes["typical"], likes["size"]), (1, 14, 2))
        self.assertEqual(replies["source"], 0)
        self.assertEqual(res["answer"]["source"], 0)
        data["question"] = "most reposts?"
        self.assertNotIn("source", api.post("/api/ai/coach", json=data).json()["answer"])

    def test_twitch_title_has_no_dates(self):
        data = {
            "platform": "twitch",
            "posts": [
                {
                    "text": "Standard Output // February 3, 2023 at 3:00pm EST",
                    "metrics": {"Views": 997},
                },
                {"text": "Standard Output // December 2026 EDT", "metrics": {"Views": 112}},
            ],
        }
        plan = api.post("/api/ai/coach", json=data).json()["plans"][0]
        self.assertIn("Standard Output", plan["title"])
        self.assertNotIn("February", plan["title"])

    def test_kick_sustained_activity(self):
        values = [20, 20, 20, 20, 80, 80, 80, 80, 20, 20, 20, 20]
        points = [{"time": n * 10000, "viewers": v} for n, v in enumerate(values)]
        data = {"platform": "kick", "live": True, "points": points}
        plan = api.post("/api/ai/coach", json=data).json()["plans"][0]
        self.assertEqual(plan["segment"], {"start": 40000, "end": 70000, "average": 80})
        self.assertEqual(plan["typical"], 20)
        data["points"] = points[:7]
        self.assertIsNone(api.post("/api/ai/coach", json=data).json()["plans"][0]["segment"])
        data["points"] = []
        self.assertIsNone(api.post("/api/ai/coach", json=data).json()["plans"][0]["value"])

    def test_chat_clustering_and_sample_limits(self):
        data = {"platform": "twitch", "text": "How does the camera work?\nGreat camera!\nGreat camera!"}
        response = api.post("/api/ai/feedback", json=data)
        self.assertEqual(response.headers["cache-control"], "no-store")
        res = response.json()
        self.assertEqual((res["count"], res["unique"], res["requests"]), (3, 2, 1))
        self.assertEqual(res["topics"][0]["count"], 2)
        self.assertEqual(sum(res["sentiment"]["counts"].values()), 3)
        for value in ["message\n" * 101, "x" * 16001]:
            data["text"] = value
            self.assertEqual(api.post("/api/ai/feedback", json=data).status_code, 422)
        self.assertEqual(api.post("/api/ai/coach", content=b"x" * 99000).status_code, 413)

    def test_public_reply_filters(self):
        def reply(body, did):
            return {"post": {"record": {"text": body}, "author": {"did": did}}}

        feed = {
            "thread": {
                **reply("root", "owner"),
                "replies": [reply("hidden", "owner"), reply("Nice!", "reader"), {}],
            }
        }
        with patch("networks.fetch", return_value=feed) as fetch:
            data = api.post(
                "/api/ai/feedback", json={"platform": "bluesky", "reference": BSKY_POST}
            ).json()
            self.assertEqual(data["count"], 1)
            self.assertEqual(fetch.call_args.kwargs["params"]["depth"], 1)
        rows = [
            {"visibility": "public", "in_reply_to_id": "34", "content": "<p>Hello</p>"},
            {"visibility": "private", "in_reply_to_id": "34", "content": "private"},
            {"visibility": "public", "in_reply_to_id": "35", "content": "nested"},
            {"visibility": "public", "in_reply_to_id": "34", "content": "hidden", "sensitive": True},
        ]
        with patch("networks.fetch", return_value={"descendants": rows}):
            data = api.post("/api/ai/feedback", json={"platform": "mastodon", "reference": "34"}).json()
            self.assertEqual(data["count"], 1)
            self.assertNotIn("<p>", str(data))

    def test_rejects_unsupported_sources(self):
        with patch("networks.fetch") as fetch:
            for platform, ref in [
                ("mastodon", "../3"),
                ("bluesky", "https://example.com"),
                ("kick", "123"),
            ]:
                r = api.post("/api/ai/feedback", json={"platform": platform, "reference": ref})
                self.assertEqual(r.status_code, 422)
            fetch.assert_not_called()

    def test_sources_are_attached_to_posts(self):
        record = {
            "post": {"uri": BSKY_POST, "author": {"did": "did:plc:abcd"}, "record": {"text": "Post"}}
        }
        import networks

        with patch(
            "networks.fetch",
            side_effect=[{"did": "did:plc:abcd", "handle": "a.test"}, {"feed": [record]}],
        ):
            self.assertEqual(networks.bluesky("a.test")["posts"][0]["reference"], BSKY_POST)
        with patch(
            "networks.fetch",
            side_effect=[{"id": "1", "acct": "artist"}, [{"visibility": "public", "id": "33"}]],
        ):
            self.assertEqual(networks.mastodon("artist")["posts"][0]["reference"], "33")
