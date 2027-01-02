"""Makes the directory that search by name reads, from the open Overture Maps places (https://docs.overturemaps.org).

  python3 scripts/directory.py            # needs pyarrow. Reads about a million lines, in under a minute
  python3 scripts/directory.py --valley   # the Klang Valley's file as well. Every phone then fetches its 2 MB again

public/places/klang-valley.txt has the places around Kuala Lumpur. The rest of Malaysia is in public/places/my, one file for
each square of one degree, named after its south west corner ("4-101.txt"), and the app fetches the ones around a place only
when it needs them. The names of the squares are in src/data/squares.ts. The file format is in public/places/README.txt.
"""
import collections, gzip, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PLACES = os.path.join(HERE, '..', 'public', 'places')
MALAYSIA = (99.5, 0.8, 119.4, 7.5)
VALLEY = (101.2, 2.6, 102.05, 3.75)

ARTS_NOT = {'auditorium', 'casino', 'music_venue', 'dance_club', 'nightlife_venue'}
OUT = set('park playground hiking_trail amusement_park race_track bowling_alley badminton_court pool_billiards golf_course go_kart_track ice_skating_rink rock_climbing_gym trampoline_park water_park zoo aquarium botanical_garden horse_riding paintball escape_room arcade karaoke_venue museum art_museum science_museum history_museum monument cultural_center shopping_mall night_market farmers_market market flea_market beach waterfall lake nature_reserve garden farm resort theme_park observatory planetarium library spa hot_springs campground tourist_attraction landmark_and_historical_building skating_rink swimming_pool sports_and_recreation_venue adventure_sports_center shooting_range archery_range pottery_studio art_school cooking_school'.split())
SHOPS = re.compile('bakery|dessert|bookstore|toy_store|chocolat|candy|coffee|tea')
CAFE = re.compile('coffee|cafe|tea|bakery|dessert|ice_cream|donut|cake|patisserie|bubble|juice|creperie|cupcake|gelato|frozen', re.I)
CAFEN = re.compile(r'caf[eé]|kafe|coffee|kopi|bakery|patisserie|roaster', re.I)
NOT_OUT = re.compile(r'catering|supplier|sdn\.? ?bhd|enterprise|trading|wholesale|homemade|home ?made|delivery|frozen food|stokis|agent|dropship|servis|\+?6?01\d[- ]?\d{6}', re.I)


def b36(n):
    if n < 0:
        return '-' + b36(-n)
    s = ''
    while n:
        n, r = divmod(n, 36)
        s = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + s
    return s or '0'


clean = lambda s: re.sub(r'\s+', ' ', (s or '').replace('\x1f', ' ')).strip()


def wanted(cat, top, conf):
    return ((top == 'food_and_drink' and conf >= .6) or (top == 'arts_and_entertainment' and conf >= .7 and cat not in ARTS_NOT)
            or (cat in OUT and conf >= .7) or (top == 'shopping' and conf >= .75 and bool(SHOPS.search(cat))))


def read():
    import pyarrow.dataset as ds, pyarrow.fs as fs
    ca = os.environ.get('SSL_CERT_FILE')
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **({'proxy_options': os.environ['HTTPS_PROXY'], 'tls_ca_file_path': ca} if os.environ.get('HTTPS_PROXY') else {}))
    newest = max(f.path for f in s3.get_file_info(fs.FileSelector('overturemaps-us-west-2/release')) if f.type == fs.FileType.Directory)
    print('directory:', newest, flush=True)
    b = lambda k: ds.field('bbox', k)
    w, s, e, n = MALAYSIA
    return ds.dataset(f'{newest}/theme=places/type=place/', filesystem=s3, format='parquet').to_table(
        columns=['names', 'taxonomy', 'confidence', 'socials', 'addresses', 'bbox', 'operating_status'],
        filter=(b('xmin') > w) & (b('xmin') < e) & (b('ymin') > s) & (b('ymin') < n)).to_pylist()


def text(rows):
    """One file: the towns, then a line for each place, from south to north."""
    rows = sorted(rows, key=lambda r: -r['conf'])
    seen, out, towns = set(), [], {}
    for r in rows:
        k = (re.sub(r'\W', '', r['name'].lower()), round(r['lat'], 3), round(r['lng'], 3))
        if k in seen:
            continue
        seen.add(k)
        if NOT_OUT.search(r['name']):
            continue
        kind = 'f' if r['top'] == 'food_and_drink' or r['top'] == 'shopping' and r['cat'] != 'shopping_mall' else 'a'
        if kind == 'f' and (CAFE.search(r['cat']) or CAFEN.search(r['name'])):
            kind = 'c'
        t = towns.setdefault(clean(r['town'])[:24], len(towns))
        line = [r['name'], b36(round((r['lat'] - 2.6) * 1e5)), b36(round((r['lng'] - 101.2) * 1e5)), kind, b36(int(r['fb'])) if r['fb'] else '', b36(t), clean(r['street'])[:34]]
        out.append((r['lat'], '\t'.join(line).rstrip('\t')))
    out.sort()
    return '\n'.join(['\x1f'.join(towns)] + [o[1] for o in out]), len(out)


def main():
    parts = collections.defaultdict(list)
    for p in read():
        name, t, a = clean((p['names'] or {}).get('primary')), p['taxonomy'] or {}, (p['addresses'] or [{}])[0] or {}
        cat, top = t.get('primary') or '', (t.get('hierarchy') or [''])[0]
        if not 2 <= len(name) <= 70 or (p['operating_status'] or 'open') != 'open' or not wanted(cat, top, p['confidence']):
            continue
        lat, lng = p['bbox']['ymin'], p['bbox']['xmin']
        valley = VALLEY[0] < lng < VALLEY[2] and VALLEY[1] < lat < VALLEY[3]
        if not valley and a.get('country') != 'MY':
            continue
        fb = next((m[1] for s in (p['socials'] or []) if (m := re.search(r'facebook\.com/(\d{6,})/?$', s))), '')
        parts['valley' if valley else f'{int(lat)}-{int(lng)}'].append(
            {'name': name, 'cat': cat, 'top': top, 'conf': p['confidence'], 'fb': fb, 'street': a.get('freeform'), 'town': a.get('locality'), 'lat': lat, 'lng': lng})
    os.makedirs(os.path.join(PLACES, 'my'), exist_ok=True)
    for f in os.listdir(os.path.join(PLACES, 'my')):
        os.remove(os.path.join(PLACES, 'my', f))
    squares, total = [], 0
    for k, rows in sorted(parts.items()):
        if k == 'valley' and '--valley' not in sys.argv:
            continue
        txt, n = text(rows)
        file = 'klang-valley.txt' if k == 'valley' else f'my/{k}.txt'
        if k != 'valley':
            squares.append(k)
            total += n
        with open(os.path.join(PLACES, file), 'w', encoding='utf-8') as f:
            f.write(txt)
        print(f'{file:22}{n:7} places {len(txt.encode()) // 1024:6} KB, {len(gzip.compress(txt.encode(), 6)) // 1024:5} KB zipped')
    print(total, 'places outside the Klang Valley')
    with open(os.path.join(HERE, '..', 'src', 'data', 'squares.ts'), 'w', encoding='utf-8') as f:
        f.write('/** The squares of one degree that public/places/my has a file for. Written by scripts/directory.py. */\n')
        f.write(f"export const SQUARES = new Set('{' '.join(squares)}'.split(' '))\n")


if __name__ == '__main__':
    main()
