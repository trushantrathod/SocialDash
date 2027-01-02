"""Offline contract tests for six platforms and web analytics."""
import os
from contextlib import nullcontext
from pathlib import Path
from unittest import TestCase
from unittest.mock import MagicMock, patch
from urllib.parse import parse_qs, urlsplit

from fastapi import HTTPException
from fastapi.testclient import TestClient

import main
import meta
import networks
from ask import answer
from audience_ai import build_insights

api = TestClient(main.app)


class NetworkTests(TestCase):
    def setUp(self):
        networks.profile_for.cache_clear()
        self.addCleanup(networks.profile_for.cache_clear)

    def test_public_handle_validation(self):
        for val in ["https://abc.xyz", "x/y", "a", "a..b"]:
            self.assertEqual(api.get("/api/social/bluesky", params={"handle":val}).status_code, 422)
        self.assertEqual(api.get("/api/social/mastodon", params={"handle":"@x@host:1000/foo"}).status_code,422)
        self.assertEqual(api.get("/api/social/youtube?handle=a").status_code,404)
        self.assertIsNone(networks.safe_url("javascript:alert(1)"))

    def test_bluesky_original_posts_cache(self):
        p = {"did":"did:plc:a","handle":"creator.test","followersCount":5}
        def record(id):
            return {"post":{"record":{"text":"item"},"author":{"did":"did:plc:"+id},"uri":"at://test/id","likeCount":0}}
        with patch("networks.fetch",side_effect=[p,{"feed":[record("b"),record("a")]}]) as fetch:
            data=api.get("/api/social/bluesky?handle=@creator.test").json()
            self.assertEqual(len(data["posts"]),1)
            self.assertEqual(data["posts"][0]["metrics"]["Likes"],0)
            self.assertIsNone(data["metrics"]["Posts"])
            api.get("/api/social/bluesky?handle=creator.test")
            self.assertEqual(fetch.call_count,2)

    def test_mastodon_visibility_and_markup(self):
        profile={"id":"12","acct":"m","followers_count":22}
        rows=[{"visibility":"private","content":"hidden"},{"visibility":"public","content":"<p>Hello &amp; bye</p>"}]
        with patch("networks.fetch",side_effect=[profile,rows]) as f:
            data=api.get("/api/social/mastodon?handle=@m@mastodon.social").json()
            self.assertEqual(data["posts"][0]["text"],"Hello & bye")
            self.assertEqual(len(data["posts"]),1)
            self.assertEqual(f.call_args_list[0].kwargs["params"],{"acct":"m"})

    def test_twitch_partial(self):
        calls=[{"data":[{"id":"111","login":"creator"}]},{"data":[]},HTTPException(403),
               {"data":[{"title":"My stream","view_count":21}]}]
        with patch("networks.app_token",return_value="fake"),patch("networks.fetch",side_effect=calls):
            result=api.get("/api/social/twitch?handle=creator").json()
            self.assertEqual(result["metrics"]["Live viewers"],0)
            self.assertIsNone(result["metrics"]["Followers"])
            self.assertEqual(result["posts"][0]["metrics"]["Views"],21)

    def test_missing_configuration(self):
        with patch.dict(os.environ,{"TWITCH_CLIENT_SECRET":"","META_TOKEN_KEY":""}):
            info=api.get("/api/platforms").json()
            self.assertTrue(info["mastodon"] and info["bluesky"])
            self.assertFalse(info["instagram"] or info["twitch"])
            self.assertEqual(api.get("/api/social/twitch?handle=creator").status_code,503)
            self.assertEqual(api.get("/api/meta/facebook").status_code,404)

    def test_ig_linked_business_only(self):
        with patch("meta.graph",return_value={"data":[{"id":"1"},{"id":"2","name":"Studio","instagram_business_account":{"id":"34"}}]}):
            self.assertEqual(meta.pages("token",True),[{"name":"Studio","id":"34"}])
        with patch("meta.graph",side_effect=[{"username":"m","followers_count":20},{"data":[{"caption":"Hi","comments_count":4}]}]):
            data=meta.read_account("token","instagram",{"id":"34","name":"Page"})
            self.assertEqual(data["handle"],"@m")
            self.assertIsNone(data["posts"][0]["metrics"]["Likes"])

    def test_facebook_page_token_stays_private(self):
        with patch("meta.graph",side_effect=[{"name":"Page","access_token":"secret","followers_count":15},
                     {"data":[{"message":"Hi","reactions":{"summary":{"total_count":10}}}]}]):
            data=meta.read_account("token","facebook",{"id":"1"})
            self.assertEqual(data["metrics"]["Recent reactions"],10)
            self.assertNotIn("secret",str(data))

    def test_meta_oauth_session(self):
        # Use a mock Firebase document, ID tokens and provider. No production credentials.
        from fastapi import FastAPI
        db=MagicMock()
        doc=db.collection.return_value.document.return_value
        config={"META_APP_ID":"111","META_APP_SECRET":"secret","META_TOKEN_KEY":"x"*40,
                "META_REDIRECT_URI":"https://sample.example/","META_CONFIG_ID":"222"}
        headers={"Authorization":"Bearer fake"}
        app=FastAPI()
        app.include_router(meta.meta_routes(lambda:db))
        tc=TestClient(app)
        with patch.dict(os.environ,config),patch("firebase_admin.auth.verify_id_token",return_value={"uid":"alpha"}) as verify:
            self.assertEqual(tc.post("/api/meta/start").status_code,401)
            begin=tc.post("/api/meta/start",headers=headers).json()
            params=parse_qs(urlsplit(begin["url"]).query)
            self.assertEqual(params['config_id'],['222'])
            body={"state":begin["state"],"code":"example"}
            verify.return_value={"uid":"beta"}
            self.assertEqual(tc.post("/api/meta/finish",json=body,headers=headers).status_code,400)
            verify.return_value={"uid":"alpha"}
            with patch("meta.graph",return_value={"access_token":"private-test-token","expires_in":600}):
                res=tc.post("/api/meta/finish",json=body,headers=headers)
                self.assertEqual(res.status_code,200)
                saved=doc.set.call_args.args[0]
                self.assertNotIn("private-test-token",str(saved)+res.text)
                doc.get.return_value.to_dict.return_value=saved
            with patch("meta.graph",return_value={"data":[{"id":"1","name":"Studio"}]}):
                self.assertEqual(tc.get("/api/meta/facebook",headers=headers).json()["accounts"][0]["id"],"1")
                self.assertEqual(tc.get("/api/meta/facebook?asset=9999",headers=headers).status_code,403)
            self.assertEqual(tc.post("/api/meta/disconnect",json={},headers=headers).status_code,200)
            doc.delete.assert_called_once()

    def test_youtube_web_questions(self):
        comments=[{"text":"Please cover Docker deployment"},{"text":"Docker deployment is helpful"}]
        report=build_insights(comments)
        self.assertEqual(report["topics"][0]["requests"],1)
        data={"insights":report,"total_analyzed":2,"top":[],"latest":{"title":"Demo","views":89}}
        with patch.object(main,"run_nlp_pipeline",return_value=data):
            res=api.post("/api/ai/ask",json={"question":"What should I cover next?","uploads":"UU"+"a"*22})
            self.assertEqual(res.status_code,200)
            self.assertIn("Docker",res.json()["text"])
            self.assertTrue(answer("Tell me about deployment",data)["quotes"])
            self.assertIn("89",answer("How many views?",data)["text"])
            self.assertFalse(answer("Why did views drop?",data)["quotes"])

    def test_youtube_when_comments_disabled(self):
        yt=MagicMock()
        yt.playlistItems.return_value.list.return_value.execute.return_value={"items":[
            {"snippet":{"channelId":"abc"},"contentDetails":{"videoId":"v"}}]}
        yt.videos.return_value.list.return_value.execute.return_value={"items":[
            {"id":"v","snippet":{"channelId":"abc","title":"Demo"},"statistics":{"viewCount":"18"}}]}
        main.audience.cache_clear()
        with patch.object(main,'youtube',return_value=nullcontext(yt)),patch.object(main,'optional_items',side_effect=[[],None]):
            result=api.get("/api/nlp/UUabcdefghijklmnopqrstuv").json()
            self.assertEqual(result["commentsStatus"],"unavailable")
            self.assertEqual(result["latest"]["views"],18)
            self.assertFalse(result["insights"]["topics"])
        main.audience.cache_clear()

    def test_forecast(self):
        history=(Path(__file__).resolve().parents[2]/"frontend/src/ai/sample.csv").read_text()
        def submit(value):
            return api.post("/api/ai/forecast",json={"title":"Firebase auth for beginners","history":value})
        res=submit(history).json()
        self.assertEqual((res["train"],res["test"]),(25,7))
        self.assertLess(res["model_mae"],res["baseline_mae"])
        self.assertEqual(submit("invalid data").status_code,422)
        self.assertEqual(submit("x"*150000).status_code,413)
