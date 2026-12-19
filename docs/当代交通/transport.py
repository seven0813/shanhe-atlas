# SPDX-License-Identifier: GPL-3.0-only
# 2026-12-20. Reduced and converted for an offline thematic atlas.
# Sources and modifications: notes.md. Run with Python 3.11+, shapely 2, pyshp 3.
# Optional argument: path to the atlas' own china_modern_provinces.geojson.
import csv, collections, itertools, json, math, re, sys, urllib.request
from pathlib import Path
BASE=Path(__file__).resolve().parent
CACHE=BASE/'cache'
CACHE.mkdir(exist_ok=True)
sys.path.insert(0,str(BASE.parent/'geo/deps'))
import shapely as s
from shapely.geometry import Point, LineString, Polygon, shape
import shapefile
commit='058fff5054b53811b07862343459e867b026c1d3'
origin=f'https://raw.githubusercontent.com/malin84/transportation_networks_of_china/{commit}/seg_info/'
provinces=Path(sys.argv[1]) if len(sys.argv)>1 else BASE.parent/'atlas/public/data/overlays/china_modern_provinces.geojson'
def getfile(url,filename):
    path=CACHE/filename
    if not path.is_file():urllib.request.urlretrieve(url,path)
    return path
def readcsv(mode,key):
    name='seg_'+key+'_'+mode+'.csv'
    return csv.DictReader(getfile(origin+name,name).open(encoding='utf-8-sig'))
def polygons(g):
    if g.geom_type=='Polygon': return [Polygon(g.exterior)]
    if hasattr(g,'geoms'):return [p for sub in g.geoms for p in polygons(sub)]
    return []
def lines(g):
    if g.geom_type=='LineString' and not g.is_empty:return [g]
    if hasattr(g,'geoms'):return [p for sub in g.geoms for p in lines(sub)]
    return []
parts=[shape(feat['geometry']) for feat in json.load(provinces.open())['features'] if feat['properties'].get('name')]
country=s.union_all([q for p in parts for q in polygons(s.make_valid(p))],grid_size=.00001)
country=s.union_all(polygons(country)).simplify(.002).buffer(.015)
s.prepare(country)
def raw_lines(pixels):
    # Preserve original ordering and split at non-neighbouring runs of raster cells.
    run=[]
    last=None
    for p in pixels:
        pos=(int(p['pos_x']),int(p['pos_y']))
        if pos==last:continue
        if last is not None and max(abs(pos[0]-last[0]),abs(pos[1]-last[1]))>2:
            if len(run)>1:yield run
            run=[]
        run.append((float(p['long']),float(p['lat'])))
        last=pos
    if len(run)>1:yield run
def smooth(coords):
    return [coords[0]]+[((p[0]+2*q[0]+r[0])/4,(p[1]+2*q[1]+r[1])/4) for p,q,r in zip(coords,coords[1:],coords[2:])]+[coords[-1]]
mainRail=('京广','京哈','京九','京沪','陇海','兰新','京包','包兰','青藏','拉日','拉林','南疆','成昆','滨洲','沪昆','浙赣','湘黔','贵昆','津浦','哈大','沈山','京秦','焦柳','宝成','兰青','湘桂','京通','通让','成渝','北疆','格库','和若','喀和')
def rank(mode,info,rows):
    grade=info['rate']
    if mode=='rail':
        if grade=='HSR' or info['path_name'].startswith(mainRail):return 1
        if grade.startswith('GT'):return 2
        return 3
    west=float(rows[len(rows)//2]['long'])<100
    if grade=='highway':
        if len(rows)>250 or int(info['year'])<2010 and len(rows)>85 or west and len(rows)>100:return 1
        return 2
    if west and len(rows)>520:return 1
    if west and len(rows)>120:return 2
    return 3
def points(line,digit=4):
    result=[]
    for x,y in line.coords:
        v=[round(x,digit),round(y,digit)]
        if not result or result[-1]!=v:result.append(v)
    return result
def make(mode):
    grouped=collections.defaultdict(list)
    def add(r,line,name='',source='MT25'):
        arr=points(line)
        if len(arr)>1:grouped[(r,name,source)].append(arr)
    def schematic(r,name,txt):
        coords=[tuple(map(float,pt.split(','))) for pt in txt.split()]
        add(r,LineString(coords),name,'atlas')
    info={entry['seg_id']:entry for entry in readcsv(mode,'info')}
    active={entry['seg_id']:entry['year_type_2025'] for entry in readcsv(mode,'year')}
    assert len(info)==len(active)==(1041 if mode=='rail' else 4722)
    for key,pixels in itertools.groupby(readcsv(mode,'pixel'),lambda p:p['seg_id']):
        rows=list(pixels)
        if active[key]=='none' or info[key]['rate'] in ('IT','IT1','IT2','IT3','NA'):continue
        if key in ('road_1081','rail_830'):continue # coastal and cross-border replacements below
        r=rank(mode,info[key],rows)
        name=info[key]['path_name'].strip().replace('未知','').replace('青藏铁路一期','青藏铁路').replace('青藏铁路二期','青藏铁路')
        if len(name)>18 or not re.search('[一-龥]',name):name=''
        minlen=(.011,.02,.063)[r-1]
        for xy in raw_lines(rows):
            track=LineString(smooth(xy)).simplify(.0075 if mode=='rail' else .009, preserve_topology=False)
            if track.length<minlen:continue
            if key=='rail_70':track=track.difference(s.box(113.8,22,114.31,22.524))
            if not s.contains(country,track):track=track.intersection(country)
            for piece in lines(track):
                if piece.length>=minlen:add(r,piece,name)
    # Reference network on Taiwan and in HK/Macao.
    ne='railroads' if mode=='rail' else 'roads'
    src=getfile(f'https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_{ne}.zip',ne+'.zip')
    reader=shapefile.Reader(str(src))
    boxes=[(119.82,21.72,122.1,25.46)]
    if mode=='road':boxes+=[(113.885,22.18,114.325,22.524),(113.525,22.09,113.598,22.211)]
    for k,bbox in enumerate(boxes):
        for feature in reader.iterShapeRecords(bbox=bbox):
            gr=feature.record.scalerank
            if gr>8 and not k:continue
            line=shape(feature.shape.__geo_interface__).intersection(s.box(*bbox))
            if mode=='rail':r=2 if gr<=6 else 3
            else:r=1 if gr<=3 else 2 if gr<=7 else 3
            for piece in lines(line):
                if piece.length>.007:add(r,piece.simplify(.003),'','NE')
    if mode=='rail':
        schematic(1,'台湾高铁','121.607,25.052 121.517,25.047 121.463,25.014 121.351,25.005 121.214,25.013 121.154,24.998 121.041,24.92 121.04,24.808 120.994,24.706 120.825,24.606 120.758,24.528 120.704,24.391 120.642,24.243 120.615,24.112 120.599,24.042 120.485,23.875 120.417,23.737 120.357,23.459 120.33,23.274 120.286,22.925 120.307,22.795 120.307,22.688')
        schematic(1,'广深港高铁','113.9697,22.6912 114.002,22.644 114.025,22.61 114.053,22.539 114.059,22.513 114.08,22.471 114.085,22.405 114.131,22.347 114.165,22.305')
        schematic(2,'东铁线','114.095,22.526 114.125,22.501 114.151,22.493 114.169,22.452 114.202,22.426 114.187,22.382 114.175,22.338 114.182,22.303 114.165,22.279')
        schematic(3,'澳门轻轨氹仔线','113.531,22.184 113.533,22.161 113.544,22.157 113.554,22.155 113.556,22.147 113.559,22.139 113.562,22.133 113.572,22.135 113.576,22.142 113.578,22.154 113.582,22.161')
        schematic(3,'澳门轻轨横琴线','113.562,22.133 113.554,22.134 113.547,22.14')
    else:
        schematic(1,'港珠澳大桥','113.584,22.202 113.628,22.216 113.711,22.249 113.765,22.267 113.844,22.284 113.91,22.297 113.93,22.297 113.953,22.315')
    features=[]
    for (r,name,source),groups in sorted(grouped.items()):
        for sub in range(0,len(groups),64):
            g=groups[sub:sub+64]
            geometry=dict(type='LineString',coordinates=g[0]) if len(g)==1 else dict(type='MultiLineString',coordinates=g)
            features.append(dict(type='Feature',properties=dict(rank=r,**({'name':name} if name else {}),source=source),geometry=geometry))
    doc=dict(type='FeatureCollection',attribution='Adapted 2026-12-20 from Ma & Tang, Transportation Networks of China v2.1 (2025), GPL-3.0. Natural Earth 1:10m and additional schematic links. See notes.md.',features=features)
    (BASE/('rail.geojson' if mode=='rail' else 'roads.geojson')).write_text(json.dumps(doc,ensure_ascii=False,separators=(',',':')))
    print(mode,'features',len(features),'named',len(set(key[1] for key in grouped if key[1])))
    for r in (1,2,3):
        lns=[line for key,arr in grouped.items() if key[0]==r for line in arr]
        print('rank',r,'parts',len(lns),'coordinates',sum(map(len,lns)),'length',round(sum(LineString(q).length for q in lns)))
for mode in ['rail','road']:make(mode)
