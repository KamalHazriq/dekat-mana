"""The shop bot. Makes public/places/shops.txt: a picture and the menu of shops that have a website of their own.

  pip install pyarrow pillow && python scripts/shops.py [--limit N]

Which shops, and their websites, come from Overture Maps, the same open directory that search by name uses. It never sees
anybody's list. It reads only pages a shop put up itself, asks robots.txt first, goes slowly, and keeps only addresses:
the picture stays on the shop's website. .github/workflows/shops.yml runs it once a month.
"""
import argparse, collections, concurrent.futures, html, io, json, os, re, threading, time, urllib.error, urllib.request, urllib.robotparser
from html.parser import HTMLParser
from urllib.parse import quote, urljoin, urlsplit, urlunsplit

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLACES = os.path.join(HERE, 'public', 'places')
AGENT = 'DekatShopBot/1.0 (+https://github.com/KamalHazriq/dekat-mana)'
# Not a shop's own website, or one whose rules do not let a program read it.
NOT_OWN = re.compile(r'(^|\.)(facebook|fb|instagram|threads|twitter|x|tiktok|youtube|youtu|linkedin|xiaohongshu|google|goo|g|waze|whatsapp|wa|wass?ap|wasep|wapp|m|bio|xhslink|shp|shope|tr|telegram|t|grab|onelink|foodpanda|shopee|lazada|carousell|tripadvisor|foursquare|yelp|agoda|booking|airbnb|klook|traveloka|bit|tinyurl|linktr|linktree|beacons|msha)\.(com|me|be|co|gl|my|sg|page|ee|ly|ai|ke|link|com\.my)$|\.google$|\.gle$|\.page\.link$|(^|\.)wikipedia\.org$|(^|\.)xhslink\.cn$', re.I)
NOT_PHOTO = re.compile(r'logo|favicon|icon|placeholder|default[-_.]|blank|spinner|avatar|\.svg|\.gif', re.I)
MALAYSIA = (99.5, 0.8, 119.4, 7.5)  # west, south, east, north, as in scripts/directory.py
MOST = 200  # pages of one website, for sites that many shops share


def tidy(url, base=''):
    """A whole https address with nothing in it that could break a line, or ''."""
    try:
        u = urlsplit(urljoin(base, html.unescape(url).strip()))
        if u.scheme not in ('http', 'https') or not u.hostname or '.' not in u.hostname or u.username or u.port not in (None, 80, 443):
            return ''
        out = urlunsplit(('https', u.hostname, quote(u.path, "/%:@!$&'()*+,;=~-._"), quote(u.query, "/%:@!$&'()*+,;=~-._?"), ''))
        return out if len(out) <= 400 else ''
    except ValueError:
        return ''


class Page(HTMLParser):
    """What a page says about itself: its share picture, and where its menu is."""

    def __init__(self, base):
        super().__init__(convert_charrefs=True)
        self.base, self.pictures, self.menu, self.no_pictures = base, [], '', False
        self.link, self.words, self.data, self.best = '', '', None, 0

    def offer(self, url, sure):
        url = tidy(url, self.base)
        if url and sure > self.best and url.rstrip('/') != self.base.rstrip('/'):
            self.menu, self.best = url, sure

    def handle_starttag(self, tag, attrs):
        a = {k: v or '' for k, v in attrs}
        if tag == 'meta':
            name = (a.get('property') or a.get('name') or '').lower()
            if name in ('og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image'):
                self.pictures.append(tidy(a.get('content', ''), self.base))
            if name == 'robots' and re.search('noimageindex|noindex|none', a.get('content', ''), re.I):
                self.no_pictures = True
        elif tag == 'a':
            self.link, self.words = a.get('href', '').strip(), ' ' + a.get('aria-label', '')
        elif tag == 'script' and a.get('type', '').lower() == 'application/ld+json':
            self.data = ''

    def handle_data(self, data):
        if self.data is not None:
            self.data += data
        elif self.link:
            self.words += data

    def handle_endtag(self, tag):
        if tag == 'script' and self.data is not None:
            for m in re.finditer(r'"(?:hasMenu|menu)"\s*:\s*"(https?:[^"]+)"', self.data):
                self.offer(m[1].replace('\\/', '/'), 3)
            self.data = None
        elif tag == 'a' and self.link:
            href, words = self.link, ' '.join(self.words.split()).lower()
            self.link = ''
            # "Menu" is also what the button that opens a site's own list of pages is called: that one goes nowhere.
            if not href or href[0] == '#' or re.match(r'(?:javascript|tel|mailto|data):', href, re.I):
                return
            if re.fullmatch(r'(?:(?:our|the|view|see|full|food|digital|download|explore)\s+)*(?:e-?)?menus?', words):
                self.offer(href, 2)
            elif re.search(r'(?:^|[/_-])(?:e-?)?menu(?:[/_.-]|$)', urlsplit(href).path, re.I) and len(words) < 40:
                self.offer(href, 1)


def read_page(text, base):
    p = Page(base)
    try:
        p.feed(text)
    except Exception:
        pass
    seen = dict.fromkeys(x for x in p.pictures if x and not NOT_PHOTO.search(x))
    return ([] if p.no_pictures else list(seen)[:2]), p.menu


def is_photo(data):
    """A photo, and not a logo on a plain ground or a thin banner."""
    from PIL import Image
    try:
        img = Image.open(io.BytesIO(data))
        w, h = img.size
        if min(w, h) < 250 or not 0.5 <= w / h <= 2.4 or w * h > 60_000_000:
            return False
        if img.mode in ('RGBA', 'LA', 'PA') and img.getchannel('A').resize((40, 40)).getextrema()[0] < 250:
            return False
        img.draft('RGB', (200, 200))
        small = img.convert('RGB').resize((48, 48))
        shades = collections.Counter((r >> 5, g >> 5, b >> 5) for r, g, b in zip(*[iter(small.tobytes())] * 3))
        return shades.most_common(1)[0][1] < 48 * 48 * 0.45 and len(shades) > 24
    except Exception:
        return False


class Site:
    """One website: what it allows, and one thing asked of it at a time."""

    def __init__(self, get, wait):
        self.get, self.wait, self.lock, self.robots, self.dead = get, wait, threading.Lock(), None, False

    def allows(self, url):
        if self.robots is None:
            self.robots = urllib.robotparser.RobotFileParser()
            u = urlsplit(url)
            try:
                self.robots.parse(self.get(f'{u.scheme}://{u.netloc}/robots.txt', 200_000)[1].decode('utf-8', 'replace').splitlines())
            except urllib.error.HTTPError as e:
                # No such file means no rules. Anything else means: not now.
                self.robots.allow_all, self.robots.disallow_all = e.code in (404, 410), e.code not in (404, 410)
            except Exception:
                self.robots.disallow_all = True
        return self.robots.can_fetch(AGENT, url)

    def ask(self, url, most):
        if self.dead or not self.allows(url):
            return None
        time.sleep(max(self.wait, min(float(self.robots.crawl_delay(AGENT) or 0), 10)))
        return self.get(url, most)


def get(url, most):
    req = urllib.request.Request(url, headers={'User-Agent': AGENT, 'Accept-Language': 'en,ms;q=0.8'})
    with urllib.request.urlopen(req, timeout=12) as r:
        return r.geturl(), r.read(most), r.headers.get_content_type(), r.headers.get_content_charset() or 'utf-8'


class Bot:
    def __init__(self, get=get, wait=1.0):
        self.get, self.wait, self.sites, self.guard = get, wait, {}, threading.Lock()

    def site(self, url):
        with self.guard:
            return self.sites.setdefault(urlsplit(url).netloc, Site(self.get, self.wait))

    def ask(self, url, most):
        s = self.site(url)
        with s.lock:
            return s.ask(url, most)

    def shop(self, url):
        """(picture, menu) of the shop with this website. Either can be ''."""
        got = self.ask(url, 1_500_000)
        if not got or got[2] not in ('text/html', 'application/xhtml+xml'):
            return '', ''
        at, data, _, charset = got
        if NOT_OWN.search(urlsplit(at).hostname or ''):
            return '', ''
        try:
            text = data.decode(charset, 'replace')
        except LookupError:
            text = data.decode('utf-8', 'replace')
        pictures, menu = read_page(text, at)
        for pic in pictures:
            try:
                p = self.ask(pic, 6_000_000)
                if p and p[2].startswith('image/') and is_photo(p[1]):
                    return pic, menu
            except Exception:
                pass
        return '', menu


def directory(places=PLACES):
    """Every line of the app's directory as it stands there, with where it is. The Klang Valley comes first, in case the time runs out."""
    my = os.path.join(places, 'my')
    for file in [os.path.join(places, 'klang-valley.txt'), *(os.path.join(my, f) for f in sorted(os.listdir(my)) if f.endswith('.txt'))]:
        with open(file, encoding='utf-8') as f:
            next(f)
            for line in f:
                row = line.rstrip('\n').split('\t')
                # Measured from one corner of the Klang Valley, so south and west of it the numbers are negative.
                yield row[:4], 2.6 + int(row[1], 36) / 1e5, 101.2 + int(row[2], 36) / 1e5


def websites():
    """Every shop of the app's directory that has a website: [line's name, lat, lng, kind], website."""
    import pyarrow.dataset as ds, pyarrow.fs as fs
    ca = os.environ.get('SSL_CERT_FILE')
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **({'proxy_options': os.environ['HTTPS_PROXY'], 'tls_ca_file_path': ca} if os.environ.get('HTTPS_PROXY') else {}))
    newest = max(f.path for f in s3.get_file_info(fs.FileSelector('overturemaps-us-west-2/release')) if f.type == fs.FileType.Directory)
    print('directory:', newest, flush=True)
    b = lambda k: ds.field('bbox', k)
    t = ds.dataset(f'{newest}/theme=places/type=place/', filesystem=s3, format='parquet').to_table(
        columns=['names', 'websites', 'bbox'], filter=(b('xmin') > MALAYSIA[0]) & (b('xmin') < MALAYSIA[2]) & (b('ymin') > MALAYSIA[1]) & (b('ymin') < MALAYSIA[3]) & ds.field('websites').is_valid())
    plain = lambda s: re.sub(r'\W', '', s.lower())
    there = collections.defaultdict(list)
    for r in t.to_pylist():
        url = next((u for w in r['websites'] or [] if (u := tidy(w if '//' in w else f'http://{w}')) and not NOT_OWN.search(urlsplit(u).hostname)), '')
        if url and (r['names'] or {}).get('primary'):
            there[plain(r['names']['primary'])].append((r['bbox']['ymin'], r['bbox']['xmin'], url))
    out = []
    for row, lat, lng in directory():
        url = next((u for y, x, u in there.get(plain(row[0]), []) if abs(y - lat) < 0.002 and abs(x - lng) < 0.002), '')
        if url:
            out.append((row, url))
    return out


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--limit', type=int, default=0)
    a.add_argument('--minutes', type=float, default=50)
    a.add_argument('--out', default=os.path.join(PLACES, 'shops.txt'))
    a = a.parse_args()
    shops = websites()
    per = collections.Counter()
    urls = []
    for url in dict.fromkeys(u for _, u in shops):
        per[urlsplit(url).netloc] += 1
        if per[urlsplit(url).netloc] <= MOST:
            urls.append(url)
    urls = urls[: a.limit or None]
    print(len(shops), 'shops with a website,', len(urls), 'pages to read', flush=True)
    bot, found, failed, end = Bot(), {}, 0, time.time() + a.minutes * 60

    def one(url):
        return bot.shop(url) if time.time() < end else None

    with concurrent.futures.ThreadPoolExecutor(40) as pool:
        jobs = {pool.submit(one, u): u for u in urls}
        for n, j in enumerate(concurrent.futures.as_completed(jobs), 1):
            try:
                found[jobs[j]] = j.result() or ('', '')
            except Exception:
                failed += 1
            if n % 500 == 0:
                print(n, 'read', flush=True)
    lines = ['\t'.join([*row, *(x or '-' for x in found[url])]) for row, url in shops if any(found.get(url, ()))]
    pics, menus = (sum(line.split('\t')[c] != '-' for line in lines) for c in (4, 5))
    print(f'{len(lines)} shops: {pics} with a picture, {menus} with a menu. {failed} pages did not answer.')
    if not a.limit and len(lines) < 200:
        raise SystemExit('Far too few. The old file stays.')
    with open(a.out, 'w', encoding='utf-8') as f:
        f.write('\n'.join(['name lat lng kind picture menu', *lines]) + '\n')


if __name__ == '__main__':
    main()
