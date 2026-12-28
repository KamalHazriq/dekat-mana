"""Makes public/places/klang-valley.txt, the directory that search by name reads.

Needs duckdb, and data/kv.parquet: the Overture Maps places around Kuala Lumpur (https://docs.overturemaps.org),
trimmed to the columns in the query. The file format is in public/places/README.txt.
"""
import duckdb,re,gzip,os,unicodedata
c=duckdb.connect()
q="""SELECT name,cat,top,conf,socials,street,town,lat,lng,ds FROM 'data/kv.parquet' WHERE name IS NOT NULL AND length(name) BETWEEN 2 AND 70 AND coalesce(st,'open')='open' AND (
 (top='food_and_drink' AND conf>=.6)
 OR (top='arts_and_entertainment' AND conf>=.7 AND cat NOT IN ('auditorium','casino','music_venue','dance_club','nightlife_venue'))
 OR (cat IN ('park','playground','hiking_trail','amusement_park','race_track','bowling_alley','badminton_court','pool_billiards','golf_course','go_kart_track','ice_skating_rink','rock_climbing_gym','trampoline_park','water_park','zoo','aquarium','botanical_garden','horse_riding','paintball','escape_room','arcade','karaoke_venue','museum','art_museum','science_museum','history_museum','monument','cultural_center','shopping_mall','night_market','farmers_market','market','flea_market','beach','waterfall','lake','nature_reserve','garden','farm','resort','theme_park','observatory','planetarium','library','spa','hot_springs','campground','tourist_attraction','landmark_and_historical_building','skating_rink','swimming_pool','sports_and_recreation_venue','adventure_sports_center','shooting_range','archery_range','pottery_studio','art_school','cooking_school') AND conf>=.7)
 OR (top='shopping' AND conf>=.75 AND regexp_matches(cat,'bakery|dessert|bookstore|toy_store|chocolat|candy|coffee|tea'))
)"""
rows=c.execute(q).fetchall(); print(len(rows))
CAFE=re.compile('coffee|cafe|tea|bakery|dessert|ice_cream|donut|cake|patisserie|bubble|juice|creperie|cupcake|gelato|frozen',re.I)
CAFEN=re.compile(r'caf[eé]|kafe|coffee|kopi|bakery|patisserie|roaster',re.I)
b36='0123456789abcdefghijklmnopqrstuvwxyz'
def e(n):
    s=''
    while n: n,r=divmod(n,36); s=b36[r]+s
    return s or '0'
clean=lambda s:re.sub(r'\s+',' ',(s or '').replace('\t',' ').replace('\n',' ')).strip()
seen=set(); out=[]; towns={}
rows.sort(key=lambda r:-r[3])
for name,cat,top,conf,soc,street,town,lat,lng,ds in rows:
    name=clean(name); k=(re.sub(r'\W','',name.lower()),round(lat,3),round(lng,3))
    if k in seen: continue
    seen.add(k)
    if re.search(r'catering|supplier|sdn\.? ?bhd|enterprise|trading|wholesale|homemade|home ?made|delivery|frozen food|stokis|agent|dropship|servis|\+?6?01\d[- ]?\d{6}',name,re.I): continue
    fb=next((m[1] for s in (soc or []) if (m:=re.search(r'facebook\.com/(\d{6,})/?$',s))),'')
    kind='f' if top=='food_and_drink' or top=='shopping' and cat!='shopping_mall' else 'a'
    if kind=='f' and (CAFE.search(cat or '') or CAFEN.search(name)): kind='c'
    st=clean(street)[:34]; tn=clean(town)[:24]
    ti=towns.setdefault(tn,len(towns))
    out.append((lat,'\t'.join([name,e(round((lat-2.6)*1e5)),e(round((lng-101.2)*1e5)),kind,e(int(fb)) if fb else '',e(ti),st]).rstrip('\t')))
out.sort()
txt='\n'.join(['\x1f'.join(towns)]+[o[1] for o in out])
open('data/klang-valley.txt','w').write(txt)
print(len(out),'kept,',len(txt.encode())//1024,'KB raw,',len(gzip.compress(txt.encode(),6))//1024,'KB zipped, with facebook',sum(1 for o in out if o[1].split('\t')[4:5]!=['']and len(o[1].split('\t'))>4), 'towns',len(towns))
print(out[len(out)//2:len(out)//2+4])
print([o[1] for o in out if 'village park' in o[1].lower()][:4])
