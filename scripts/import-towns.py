"""从用户自行保存的 Sanotsu 乡镇坐标 JSON 离线生成本机参考点。

原始数据版本
https://github.com/Sanotsu/regional-coordinates-of-China/blob/576d9345e0e8b2d677ba4fbb0e059b94bd083ca1/pcas-data/pcas-code-with-coordinates.json

python3 -m pip install numpy shapely
python3 scripts/import-towns.py /path/to/pcas-code-with-coordinates.json
"""

import argparse
import json
import math
from collections import Counter
from pathlib import Path
from tempfile import NamedTemporaryFile

try:
    import numpy as np
    from shapely.geometry import Point, shape
except ModuleNotFoundError as exc:
    raise SystemExit("请先安装依赖，运行 python3 -m pip install numpy shapely") from exc

DATA = Path(__file__).resolve().parents[1] / "public" / "data" / "modern"
DEFAULT_OUTPUT = DATA / "town-points.json"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def to_wgs84(coordinates):
    """先从 BD-09 转为 GCJ-02，再按项目区划底图的单次逆偏移近似转为 WGS84。"""
    bx, by = np.asarray(coordinates, dtype=np.float64).T
    bx, by = bx - 0.0065, by - 0.006
    factor = np.pi * 3000 / 180
    radius = np.hypot(bx, by) - 0.00002 * np.sin(by * factor)
    angle = np.arctan2(by, bx) - 0.000003 * np.cos(bx * factor)
    lon, lat = radius * np.cos(angle), radius * np.sin(angle)

    x, y = lon - 105, lat - 35
    pi, sin = np.pi, np.sin
    common = 2 / 3 * (20 * sin(6 * x * pi) + 20 * sin(2 * x * pi))
    a = (
        -100 + 2*x + 3*y + 0.2*y*y + 0.1*x*y + 0.2*np.sqrt(abs(x)) + common
        + 2 / 3 * (20*sin(y*pi) + 40*sin(y*pi/3) + 160*sin(y*pi/12) + 320*sin(y*pi/30))
    )
    b = (
        300 + x + 2*y + 0.1*x*x + 0.1*x*y + 0.1*np.sqrt(abs(x)) + common
        + 2 / 3 * (20*sin(x*pi) + 40*sin(x*pi/3) + 150*sin(x*pi/12) + 300*sin(x*pi/30))
    )
    r = lat * pi / 180
    m = 1 - 0.00669342162296594323 * sin(r)**2
    lng = lon - b * 180 * np.sqrt(m) / (6378245 * np.cos(r) * pi)
    lat = lat - a * 180 * m**1.5 / (6378245 * 0.993306578377034 * pi)
    # 区划数据先保留六位小数，再以四位小数进行重合点筛查及区县归属验证。
    return np.round(np.round(np.column_stack((lng, lat)), 6), 4)


def collect(rows):
    if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
        raise ValueError("输入应为 pcas-code-with-coordinates.json 中的记录数组")
    towns = {code: set(names) for code, names in read_json(DATA / "towns.json").items()}
    areas = {area["code"]: area["name"] for area in read_json(DATA / "index.json")}
    candidates = []
    for row in rows:
        if row.get("level") != 4:
            continue
        tags = row.get("tag") or []
        if tags != ["行政地标", "乡镇"] and "政府机构" not in tags:
            continue
        code = str(row["code"])[:6]
        name = row["name"].removesuffix("办事处")
        if code not in towns or name not in towns[code] or areas[code] not in row["mergeName"]:
            continue
        x, y = row.get("lng"), row.get("lat")
        if x and y and math.isfinite(x) and math.isfinite(y):
            candidates.append((code, name, (x, y)))
    if not candidates:
        raise ValueError("找不到可匹配的乡镇，请确认使用了指定版本的坐标文件")

    bounds = {}
    for path in (DATA / "shapes").glob("*.json"):
        for feature in read_json(path)["features"]:
            code = feature["properties"].get("code")
            if code in towns:
                bounds[code] = shape(feature["geometry"])

    positions = to_wgs84([pt for _, _, pt in candidates])
    counts = Counter(map(tuple, positions))
    result = {}
    for (code, name, _), point in zip(candidates, positions):
        if counts[tuple(point)] > 1:
            continue
        if code not in bounds:
            raise ValueError(f"缺少 {code} 的区划图形，请检查本机区划数据")
        if bounds[code].contains(Point(point)):
            result.setdefault(code, {})[name] = point.tolist()
    if not result:
        raise ValueError("没有乡镇通过坐标核验，未写入文件")
    return result


def main():
    parser = argparse.ArgumentParser(description="离线导入本机乡镇参考位置")
    parser.add_argument("source", type=Path, help="本地 pcas-code-with-coordinates.json 的路径")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT,
                        help="输出文件，默认为 public/data/modern/town-points.json")
    args = parser.parse_args()
    source = args.source.expanduser().resolve()
    target = args.output.expanduser().resolve()
    if source == target:
        parser.error("输入和输出文件不能相同")
    try:
        result = collect(read_json(source))
        payload = json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        target.parent.mkdir(parents=True, exist_ok=True)
        # 只在解析与核验完成后替换目标，避免失败时留下不完整的坐标文件。
        with NamedTemporaryFile(dir=target.parent, delete=False) as stream:
            temp = Path(stream.name)
            try:
                stream.write(payload.encode("utf-8"))
                stream.close()
                temp.replace(target)
            finally:
                temp.unlink(missing_ok=True)
    except (OSError, ValueError, TypeError, KeyError) as exc:
        parser.error(f"导入失败，请检查输入文件及区划目录。{exc}")
    print(f"已导入 {len(result):,} 个区划下的 {sum(map(len, result.values())):,} 个乡镇参考点。")
    print(target)


if __name__ == "__main__":
    main()
