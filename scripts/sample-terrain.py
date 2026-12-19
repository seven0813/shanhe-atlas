"""Build compact battle cartography from local map data. Called by battle-terrain.mjs."""
from pathlib import Path
from functools import lru_cache
from urllib.request import urlopen
import argparse, json, math, sys

from PIL import Image
from shapely.geometry import shape, box
from shapely.ops import unary_union

root = Path(__file__).resolve().parents[1] / 'public' / 'data'
parser = argparse.ArgumentParser()
parser.add_argument('--source', default=str(root.parents[2] / 'terrain-src' / 'z7'))
parser.add_argument('--download', action='store_true', help='Download only missing z7 source tiles')
args = parser.parse_args()
cache = Path(args.source)

@lru_cache(maxsize=64)
def tile(x, y):
    path = cache / f'{x}_{y}.png'
    if not path.exists() and args.download:
        cache.mkdir(exist_ok=True, parents=True)
        url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/7/{x}/{y}.png'
        with urlopen(url, timeout=40) as src:
            path.write_bytes(src.read())
    if not path.exists():
        raise SystemExit(f'缺少原始高程瓦片 {path}。请指定 --source 或显式使用 --download。')
    img = Image.open(path)
    assert img.mode == 'RGB' and img.size == (256,256), path
    img.load()
    return img

def height(x, y):
    r,g,b = tile(x//256, y//256).getpixel((x % 256, y % 256))
    return r*256 + g + b/256 - 32768

def bilinear(x, y):
    # Node converted Web Mercator coordinates to pixel centres, not cell corners.
    i,j = math.floor(x), math.floor(y)
    u,v = x-i,y-j
    return round((1-v)*((1-u)*height(i,j)+u*height(i+1,j))+
                 v*((1-u)*height(i,j+1)+u*height(i+1,j+1)))

def merc(lat):
    return (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2

def locator():
    west, north, w, h = 64, merc(56), 82, 68
    frame = box(63, -2,147,57)
    def polygons(g):
        if g.is_empty: return
        if g.geom_type=='Polygon': yield g
        elif hasattr(g,'geoms'):
            for part in g.geoms:
                yield from polygons(part)
    def path(poly, tolerance=.15):
        coords=list(poly.simplify(tolerance, preserve_topology=True).exterior.coords)
        return 'M'+'L'.join(f'{x-west:.2f} {(merc(y)-north)*360:.2f}' for x,y in coords[:-1])+'Z'
    land, regions, lines = [], [], []
    for f in json.loads((root/'overlays'/'land.geojson').read_text())['features']:
        g=shape(f['geometry'])
        for poly in polygons(g.buffer(0).intersection(frame)):
            if poly.area>.18:
                land.append(path(poly,.25))
    for f in json.loads((root/'modern'/'shapes'/'100000.json').read_text())['features']:
        for poly in polygons(shape(f['geometry'])):
            if f['properties']['name']=='海上诸段线':
                lines.append(path(poly,.03))
            elif poly.area>.012:
                regions.append(poly.buffer(0))
    merged=unary_union(regions)
    return dict(box=[(west+180)/360,north,w,h],land=''.join(land),
                china=''.join(path(p) for p in polygons(merged) if p.area>.012),
                provinces=''.join(path(p) for g in regions for p in polygons(g)),
                dashes=''.join(lines))

samples=json.load(sys.stdin)
heights=[[bilinear(*point) for point in row] for row in samples]
json.dump(dict(heights=heights,locator=locator()),sys.stdout,separators=(',',':'))
