import time
import unittest
from unittest import mock

from services import social_links_service as sls

PERFUME_HTML = """<html><head>
<meta property="og:url" content="https://www.facebook.com/perfumeslux/posts/123" />
<meta property="og:title" content="Perfumes Lux" />
<meta property="og:description" content="Nuevo Aqua Bloom 100 ml a $45 &amp; envío gratis" />
<meta property="og:image" content="https://scontent.fbcdn.net/aqua.jpg" />
</head></html>"""


class FakeResp:
    def __init__(self, url, body=b"", ok=True, headers=None):
        self.url, self._body, self.ok, self.headers = url, body, ok, headers or {}

    def iter_content(self, size):
        yield self._body

    def close(self):
        pass


class SocialLinksTests(unittest.TestCase):
    def setUp(self):
        sls._resolve_cache.clear()
        sls._image_cache.clear()
        sls._preview_hints.clear()
        self.settings = mock.patch.object(sls, "settings", mock.Mock(
            SOCIAL_LINKS="https://facebook.com/perfumeslux\nhttps://instagram.com/perfumeslux",
            COMPANY_NAME="Perfumes Lux"))
        self.settings.start()
        self.addCleanup(self.settings.stop)

    def _get(self, url, **kw):
        if "fbcdn" in url:
            return FakeResp(url, b"JPEGDATA", headers={"Content-Type": "image/jpeg"})
        if "share/p" in url:
            return FakeResp("https://www.facebook.com/perfumeslux/posts/123", PERFUME_HTML.encode())
        if "instagram.com/p/" in url:
            return FakeResp(url, b'<meta property="og:title" content="Otra tienda (@otratienda)">')
        raise AssertionError(url)

    def test_meta_parsing(self):
        self.assertEqual(sls._meta(PERFUME_HTML, "og:description"), "Nuevo Aqua Bloom 100 ml a $45 & envío gratis")
        self.assertEqual(sls._meta("<meta content='x' name='twitter:title'>", "og:title", "twitter:title"), "x")

    def test_official_post_gives_content_and_image(self):
        msg = "mira https://www.facebook.com/share/p/1ERUSvxByG/"
        with mock.patch("requests.get", side_effect=self._get):
            note = sls.social_context_note(msg)
            img = sls.official_post_image(msg)
        self.assertIn("OFICIALES", note)
        self.assertIn("Aqua Bloom 100 ml a $45", note)
        self.assertIn("No inventes", note)
        self.assertEqual(img, (b"JPEGDATA", "image/jpeg"))

    def test_external_post_is_reference(self):
        with mock.patch("requests.get", side_effect=self._get):
            note = sls.social_context_note("https://www.instagram.com/p/DXUv_4mDMJ0/?dmpr=x")
            img = sls.official_post_image("https://www.instagram.com/p/DXUv_4mDMJ0/?dmpr=x")
        self.assertIn("referencia", note)
        self.assertIsNone(img)

    def test_handle_in_url_needs_no_fetch(self):
        with mock.patch("requests.get", side_effect=AssertionError("no debe pedir")):
            items = sls.analyze_message("https://instagram.com/otratienda/")
        self.assertEqual(items[0]["verdict"], "other")

    def test_unreadable_asks_politely(self):
        with mock.patch("requests.get", side_effect=OSError("timeout")):
            note = sls.social_context_note("https://www.facebook.com/share/p/XYZ/")
        self.assertIn("captura", note)
        self.assertNotIn("Contenido de la publicación", note)

    def test_login_wall_is_unreadable(self):
        login = ("https://www.facebook.com/login/?next=https%3A%2F%2Fwww.facebook.com%2Fstory.php%3Fid%3D1")
        body = b'<meta property="og:description" content="Inicia sesion en Facebook">'
        with mock.patch("requests.get", return_value=FakeResp(login, body)):
            note = sls.social_context_note("https://www.facebook.com/share/p/LOGIN/")
        self.assertNotIn("Inicia sesion", note)
        self.assertIn("captura", note)

    def test_cache_avoids_second_fetch(self):
        calls = []

        def get(url, **kw):
            calls.append(url)
            return self._get(url)
        with mock.patch("requests.get", side_effect=get):
            sls.social_context_note("https://www.facebook.com/share/p/1ERUSvxByG/")
            sls.social_context_note("https://www.facebook.com/share/p/1ERUSvxByG/")
        self.assertEqual(len([c for c in calls if "share/p" in c]), 1)

    def test_time_budget_does_not_block(self):
        def slow(url, **kw):
            time.sleep(2)
            return self._get(url)
        with mock.patch.object(sls, "_TOTAL_BUDGET", 0.3), mock.patch("requests.get", side_effect=slow):
            start = time.time()
            items = sls.analyze_message("https://www.facebook.com/share/p/1ERUSvxByG/")
            self.assertLess(time.time() - start, 1.5)
        self.assertEqual(items[0]["verdict"], "unknown")

    def _numeric_page(self, url, **kw):
        # Página sin nombre de usuario: Facebook la identifica solo con un número
        return FakeResp(
            "https://www.facebook.com/story.php?story_fbid=999&id=61550038745296&share_url=x",
            b'<meta property="og:url" content="https://www.facebook.com/61550038745296/posts/idea-a-web/999/" />'
            b'<meta property="og:title" content="Fantasma Digital" />'
            b'<meta property="og:description" content="Asi pasa tu proyecto de idea a web" />')

    def test_numeric_page_id_is_official(self):
        settings = mock.Mock(SOCIAL_LINKS="https://www.facebook.com/profile.php?id=61550038745296",
                             COMPANY_NAME="Otra")
        with mock.patch.object(sls, "settings", settings), mock.patch("requests.get", side_effect=self._numeric_page):
            self.assertEqual(sls.official_accounts(), [("facebook", "61550038745296")])
            note = sls.social_context_note("https://www.facebook.com/share/p/18wXjS38tE/")
        self.assertIn("OFICIALES", note)
        self.assertIn("idea a web", note)

    def test_page_name_matches_company_without_links(self):
        settings = mock.Mock(SOCIAL_LINKS="", COMPANY_NAME="Fantasma  digital")
        with mock.patch.object(sls, "settings", settings), mock.patch("requests.get", side_effect=self._numeric_page):
            note = sls.social_context_note("https://www.facebook.com/share/p/18wXjS38tE/")
        self.assertIn("OFICIALES", note)

    def test_other_page_name_is_not_official(self):
        settings = mock.Mock(SOCIAL_LINKS="", COMPANY_NAME="Perfumes Lux")
        with mock.patch.object(sls, "settings", settings), mock.patch("requests.get", side_effect=self._numeric_page):
            items = sls.analyze_message("https://www.facebook.com/share/p/18wXjS38tE/")
        self.assertEqual(items[0]["verdict"], "other")

    def test_whatsapp_preview_when_facebook_blocks(self):
        # Facebook pide iniciar sesión, pero WhatsApp ya trae el título y el texto de la publicación
        login = "https://www.facebook.com/login/?next=https%3A%2F%2Fwww.facebook.com%2Fshare%2Fp%2FBRAND%2F"
        settings = mock.Mock(SOCIAL_LINKS="", COMPANY_NAME="Fantasma Digital")
        msg = "https://www.facebook.com/share/p/BRAND/"
        with mock.patch.object(sls, "settings", settings),                 mock.patch("requests.get", return_value=FakeResp(login, b"")):
            sls.remember_link_preview(msg, "Fantasma Digital", "Tu logo no deberia ser solo bonito. Creamos identidades de marca")
            note = sls.social_context_note(msg)
            summary = sls.history_summary(msg)
        self.assertIn("OFICIALES", note)
        self.assertIn("identidades de marca", note)
        self.assertIn("No retomes", note)
        self.assertIn("identidades de marca", summary)

    def test_no_links(self):
        self.assertEqual(sls.social_context_note("hola, precio del perfume?"), "")


if __name__ == "__main__":
    unittest.main()
