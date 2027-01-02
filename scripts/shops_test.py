"""python -m unittest scripts/shops_test.py    (needs pillow)

The shop bot against made-up websites. Nothing here goes online.
"""
import io, os, random, sys, tempfile, unittest, urllib.error

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
import shops


def picture(kind='photo', size=(600, 400), fmt='JPEG'):
    r = random.Random(4)
    if kind == 'photo':
        img = Image.new('RGB', (30, 20))
        img.putdata([(r.randrange(256), r.randrange(256), r.randrange(256)) for _ in range(600)])
        img = img.resize(size)
    elif kind == 'see-through':
        img = Image.new('RGBA', size, (200, 30, 30, 0))
    else:
        img = Image.new('RGB', size, 'white')
        img.paste((200, 30, 30), (200, 150, 400, 250))
    out = io.BytesIO()
    img.save(out, fmt)
    return out.getvalue()


class Web:
    """Made-up websites, and what was asked of them."""

    def __init__(self, pages):
        self.pages, self.asked = pages, []

    def __call__(self, url, most):
        self.asked.append(url)
        got = self.pages.get(url)
        if got is None:
            raise urllib.error.HTTPError(url, 404, 'no', {}, None)
        if isinstance(got, int):
            raise urllib.error.HTTPError(url, got, 'no', {}, None)
        if isinstance(got, tuple):
            return got[0], got[1].encode(), 'text/html', 'utf-8'
        if isinstance(got, bytes):
            return url, got, 'image/jpeg', 'utf-8'
        return url, got.encode(), 'text/html', 'utf-8'


HOME = 'https://kedai.example/'
PAGE = '<meta property="og:image" content="/dish.jpg"><a href="/our-menu.pdf">Our Menu</a>'


def bot(pages):
    web = Web(pages)
    return shops.Bot(web, wait=0), web


class Bot(unittest.TestCase):
    def test_picture_and_menu(self):
        b, _ = bot({HOME: PAGE, HOME + 'dish.jpg': picture()})
        self.assertEqual(b.shop(HOME), (HOME + 'dish.jpg', HOME + 'our-menu.pdf'))

    def test_a_logo_is_no_picture(self):
        for data in (picture('logo'), picture('see-through', fmt='PNG'), picture(size=(120, 90)), picture(size=(1500, 250)), b'not a picture'):
            b, _ = bot({HOME: PAGE, HOME + 'dish.jpg': data})
            self.assertEqual(b.shop(HOME), ('', HOME + 'our-menu.pdf'))
        b, web = bot({HOME: PAGE.replace('dish', 'Logo-dish')})
        self.assertEqual(b.shop(HOME)[0], '')
        self.assertFalse(any('Logo' in u for u in web.asked))

    def test_robots_come_first(self):
        b, web = bot({HOME + 'robots.txt': 'User-agent: *\nDisallow: /', HOME: PAGE})
        self.assertEqual(b.shop(HOME), ('', ''))
        self.assertEqual(web.asked, [HOME + 'robots.txt'])
        for code in (403, 500):
            b, web = bot({HOME + 'robots.txt': code, HOME: PAGE})
            self.assertEqual(b.shop(HOME), ('', ''))
        b, web = bot({HOME + 'robots.txt': 'User-agent: *\nDisallow: /dish.jpg', HOME: PAGE, HOME + 'dish.jpg': picture()})
        self.assertEqual(b.shop(HOME)[0], '')
        b, _ = bot({HOME: '<meta name="robots" content="noimageindex">' + PAGE, HOME + 'dish.jpg': picture()})
        self.assertEqual(b.shop(HOME)[0], '')

    def test_the_menu_button_of_the_site_itself_is_no_menu(self):
        for a in ('<a href="#">Menu</a>', '<a href="javascript:open()">Menu</a>', '<a href="/">Menu</a>', '<a href="/about">Skip to the menu</a>', '<a href="mailto:a@b.example">menu</a>'):
            self.assertEqual(shops.read_page(a, HOME)[1], '', a)
        for a, at in (('<a href="menu"><b>View</b> full menu</a>', 'menu'), ('<a href="/e-menu/">Order</a>', 'e-menu/'), ('<a href="/food" aria-label="Menu"></a>', 'food'),
                      ('<script type="application/ld+json">{"hasMenu":"https:\\/\\/kedai.example\\/m"}</script><a href="/x">Menu</a>', 'm')):
            self.assertEqual(shops.read_page(a, HOME)[1], HOME + at, a)

    def test_nothing_can_break_a_line(self):
        self.assertEqual(shops.tidy('/a\tb\nc "x"<y>.jpg', HOME), HOME + 'abc%20%22x%22%3Cy%3E.jpg')
        for bad in ('javascript:alert(1)', 'data:image/png;base64,xx', 'ftp://a.example/x', 'http://localhost/x', 'http://me:pw@a.example/x', 'http://a.example:8080/x', 'http://[', '/' + 'a' * 500):
            self.assertEqual(shops.tidy(bad, HOME), '', bad)

    def test_the_whole_directory_is_read(self):
        with tempfile.TemporaryDirectory() as d:
            os.mkdir(os.path.join(d, 'my'))
            for name, text in (('klang-valley.txt', 'Town\nKedai Satu\t10gq\tvsk\tf\t\t1\tJalan Contoh'), ('my/1-103.txt', 'Town\x1fOther\nKedai Dua\t-2dlr\t5f2h\tc'),
                               ('my/5-100.txt', 'Town\nKedai Tiga\t613k\t-1w0g\ta\t\t0'), ('my/notes', 'not one of them')):
                with open(os.path.join(d, name), 'w', encoding='utf-8') as f:
                    f.write(text)
            got = list(shops.directory(d))
        self.assertEqual([row for row, *_ in got], [['Kedai Satu', '10gq', 'vsk', 'f'], ['Kedai Dua', '-2dlr', '5f2h', 'c'], ['Kedai Tiga', '613k', '-1w0g', 'a']])
        self.assertEqual([(round(lat, 3), round(lng, 3)) for _, lat, lng in got], [(3.073, 101.612), (1.491, 103.728), (5.414, 100.319)])

    def test_sites_that_are_not_the_shops_own(self):
        for h in ('www.facebook.com', 'm.facebook.com', 'g.page', 'share.google', 'maps.app.goo.gl', 'wa.link', 'food.grab.com', 'grab.onelink.me', 'www.tiktok.com', 'linktr.ee', 'instagram.com', 'foodpanda.page.link', 'www.wassap.my', 'm.me', 'forms.gle', 'xhslink.com', 'wasep.me', 'my.shp.ee', 'ms.wikipedia.org', 'bio.link'):
            self.assertTrue(shops.NOT_OWN.search(h), h)
        for h in ('kedai.example', 'kfc.com.my', 'max.com.my', 'tm.com.my', 'mybio.com.my', 'nando.com', 'pizzahut.com.my'):
            self.assertFalse(shops.NOT_OWN.search(h), h)
        b, _ = bot({HOME: ('https://www.facebook.com/kedai', PAGE)})
        self.assertEqual(b.shop(HOME), ('', ''))


if __name__ == '__main__':
    unittest.main()
