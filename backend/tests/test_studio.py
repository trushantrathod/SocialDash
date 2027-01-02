from contextlib import nullcontext
from unittest import TestCase
from unittest.mock import MagicMock, patch
from fastapi import HTTPException
from fastapi.testclient import TestClient

import main
import networks

api = TestClient(main.app)


class CreatorTests(TestCase):
    def setUp(self):
        for fn in (networks.profile_for, networks.short_counts, main.lookup_channel):
            fn.cache_clear()
            self.addCleanup(fn.cache_clear)

    def test_youtube_handle(self):
        yt = MagicMock()
        uid = "UC" + "a" * 22
        yt.channels.return_value.list.return_value.execute.side_effect = [
            {"items": [{"id": uid}]}, {"items": []}, {"items": [{"id": uid}]}]
        with patch.object(main, "youtube", return_value=nullcontext(yt)):
            self.assertEqual(api.get("/api/resolve/@artist").json(), {"id": uid})
            yt.channels.return_value.list.assert_called_with(part="id", forHandle="artist")
            self.assertEqual(api.get("/api/resolve/legacy").json(), {"id": uid})
            yt.channels.return_value.list.assert_called_with(part="id", forUsername="legacy")

    def test_kick(self):
        row = {"slug": "live-test", "stream_title": "Demo", "category": {"name": "Music"},
               "stream": {"is_live": True, "viewer_count": 54, "key": "PRIVATE", "url": "PRIVATE",
                          "language": "en", "thumbnail": "https://test.example/live.png"}}
        with patch("networks.kick_token", return_value="fake"), patch("networks.fetch", return_value={"data":[row]}) as get:
            result = api.get("/api/social/kick?handle=@Live-Test").json()
            self.assertEqual(get.call_args.kwargs["params"], {"slug": "live-test"})
            self.assertEqual(result["stream"]["category"], "Music")
            self.assertEqual(result["metrics"], {"Live viewers":54})
            self.assertNotIn("PRIVATE", str(result))
            row["stream"] = {"is_live": False}
            self.assertEqual(networks.kick("live-test")["metrics"]["Live viewers"], 0)
            self.assertEqual(api.get("/api/social/kick?handle=x/y").status_code,422)

    def test_no_credentials(self):
        with patch.dict("os.environ", {"KICK_CLIENT_ID": ""}):
            self.assertFalse(api.get("/api/platforms").json()["kick"])
            self.assertEqual(api.get("/api/social/kick?handle=creator").status_code,503)

    def test_pulse(self):
        values = [{"data":[{"viewer_count": 39, "game_name":"Art"}]}, {"total":33546}]
        path = "/api/social/twitch/pulse?broadcaster=123"
        with patch("networks.twitch_get", side_effect=values) as get, patch("networks.monotonic",return_value=55):
            res = api.get(path)
            self.assertEqual(res.json()["metrics"],{"Followers": 33546, "Live viewers": 39})
            self.assertEqual(res.headers["cache-control"],"no-store")
            api.get(path)
            self.assertEqual(get.call_count, 2)
            self.assertEqual(api.get(path+"a").status_code,422)
        with patch("networks.twitch_get", side_effect=[{"data":[]}, HTTPException(403)]):
            self.assertIsNone(networks.twitch_counts("123")["metrics"]["Followers"])

    def test_handles_and_text(self):
        self.assertEqual(networks.normalize("bluesky","@Creator"), "creator.bsky.social")
        self.assertEqual(networks.plain("<p>@<span>creator</span></p><p>Hi<br>there</p>"),"@creator Hi there")

    def test_ideas(self):
        from audience_ai import build_insights
        report = build_insights([{"text": "How do I deploy Firebase Functions?"},
                                 {"text": "Firebase Functions was the hard part for me."}])
        idea = report["topics"][0]
        self.assertEqual(idea["idea"], "How do I deploy Firebase Functions?")
        self.assertEqual((idea["count"], idea["requests"], len(idea["steps"])), (2, 1, 3))
        self.assertFalse(build_insights([{"text": "October EDT"}, {"text": "December EDT"}])["topics"])
