"""End-to-end tests on synthetic LiDAR, so they run anywhere in seconds.

Each test fabricates a tiny classified point cloud with known trees/building,
writes a matching Hyzeer course export, runs the CLI, and checks the output.
"""
import json
from pathlib import Path

import laspy
import numpy as np
from pyproj import CRS, Transformer

from hyzeer_lidar.cli import main

RNG = np.random.default_rng(7)


def make_course(path: Path, lat: float, lng: float):
    d = lambda dlat, dlng: {"lat": lat + dlat, "lng": lng + dlng}
    course = {
        "name": "Synthetic", "location": d(0, 0),
        "tees": [{"id": "t1", "name": "1", "location": d(0, -0.0006), "status": "active"}],
        "baskets": [{"id": "b1", "name": "1", "location": d(0, 0.0006), "status": "active"}],
        "holes": [{"id": "h1", "teeId": "t1", "basketId": "b1", "par": 3, "distanceM": None, "status": "active"}],
        "layouts": [{"id": "l1", "isPrimary": True, "status": "active", "holeIds": ["h1"]}],
        "flightLines": [], "mandos": [],
        "obAreas": [{"mode": "inbounds", "status": "active", "area": [[d(-.0004, -.0008), d(-.0004, .0008), d(.0004, .0008), d(.0004, -.0008)]]}],
    }
    path.write_text(json.dumps(course))


def make_cloud(path: Path, crs: CRS, lat, lng, unit=1.0, classify=True, ground_z=280.0):
    """Ground plane + 3 trees (8, 12, 16 m) + one 6 m building, around (lat, lng). unit = metres per CRS unit."""
    t = Transformer.from_crs(4326, crs, always_xy=True)
    cx, cy = t.transform(lng, lat)
    m = 1 / unit                                    # metres -> CRS units
    xs, ys, zs, cl = [], [], [], []
    gx, gy = np.meshgrid(np.arange(-120, 120, 0.7), np.arange(-120, 120, 0.7))
    g = np.c_[gx.ravel(), gy.ravel()] + RNG.uniform(-.3, .3, (gx.size, 2))   # ground, ~2 pts/m2
    xs += list(g[:, 0]); ys += list(g[:, 1]); zs += list(ground_z + 0.01 * g[:, 0]); cl += [2] * len(g)
    trees = [(-40, 10, 8.0), (0, -20, 12.0), (35, 25, 16.0)]
    for tx, ty, th in trees:
        r = RNG.uniform(0, th * 0.3, 3000); a = RNG.uniform(0, 2 * np.pi, 3000)
        h = th - r * 1.2 + RNG.normal(0, .2, 3000)
        xs += list(tx + r * np.cos(a)); ys += list(ty + r * np.sin(a)); zs += list(ground_z + 0.01 * (tx + r * np.cos(a)) + h); cl += [5] * 3000
    b = RNG.uniform(0, 1, (4000, 2)) * [20, 12] + [60, -60]
    xs += list(b[:, 0]); ys += list(b[:, 1]); zs += list(ground_z + 0.01 * b[:, 0] + 6.0); cl += [6] * 4000
    X = cx + np.array(xs) * m; Y = cy + np.array(ys) * m; Z = np.array(zs) * m
    hdr = laspy.LasHeader(point_format=6, version="1.4")
    hdr.offsets = [X.min(), Y.min(), 0]; hdr.scales = [0.01 * m, 0.01 * m, 0.01 * m]
    hdr.add_crs(crs)
    las = laspy.LasData(hdr)
    las.x, las.y, las.z = X, Y, Z
    las.classification = np.array(cl if classify else [1] * len(cl), dtype=np.uint8)
    las.write(path)
    return trees


def run(tmp, cloud, course, *extra):
    out = tmp / "out"
    rc = main(["build", "--course", str(course), "-p", str(cloud), "--out", str(out), "--margin", "30", *extra])
    assert rc == 0
    return json.loads((out / "data.json").read_text()), json.loads((out / "report.json").read_text())


def heights(data):
    return sorted(round(t[2]) for t in data["trees"])


def test_metric_crs_slovenia(tmp_path):
    lat, lng = 46.0865, 14.5300
    make_course(tmp_path / "c.json", lat, lng)
    make_cloud(tmp_path / "pc.laz", CRS.from_epsg(3794), lat, lng)
    data, rep = run(tmp_path, tmp_path / "pc.laz", tmp_path / "c.json")
    hs = heights(data)
    assert len(hs) == 3, hs
    assert abs(hs[0] - 8) <= 1 and abs(hs[1] - 12) <= 1 and abs(hs[2] - 16) <= 1
    assert len(data["buildings"]) == 1 and abs(data["buildings"][0]["h"] - 6) < 0.6
    assert rep["warnings"] == []
    tee, bas = data["course"]["tees"]["t1"]["p"], data["course"]["baskets"]["b1"]["p"]
    assert 85 < abs(bas[0] - tee[0]) < 100          # ~0.0012 deg lng at 46N ~ 93 m


def test_us_feet_crs(tmp_path):
    """New York Long Island, EPSG:2263 is in US survey feet: heights must come out in metres."""
    lat, lng = 40.7500, -73.9500
    make_course(tmp_path / "c.json", lat, lng)
    make_cloud(tmp_path / "pc.laz", CRS.from_epsg(2263), lat, lng, unit=1200 / 3937, ground_z=10.0)
    data, rep = run(tmp_path, tmp_path / "pc.laz", tmp_path / "c.json")
    hs = heights(data)
    assert len(hs) == 3 and abs(hs[2] - 16) <= 1, hs


def test_unclassified_fallback_warns(tmp_path):
    lat, lng = 46.0865, 14.5300
    make_course(tmp_path / "c.json", lat, lng)
    make_cloud(tmp_path / "pc.laz", CRS.from_epsg(3794), lat, lng, classify=False)
    data, rep = run(tmp_path, tmp_path / "pc.laz", tmp_path / "c.json")
    assert any("morphological" in w for w in rep["warnings"])
    assert len(data["trees"]) >= 2               # still finds the tall trees


def test_missing_crs_is_a_clear_error(tmp_path, capsys):
    lat, lng = 46.0865, 14.5300
    make_course(tmp_path / "c.json", lat, lng)
    hdr = laspy.LasHeader(point_format=6, version="1.4")
    las = laspy.LasData(hdr); las.x = np.array([0.0]); las.y = np.array([0.0]); las.z = np.array([0.0])
    las.write(tmp_path / "nocrs.laz")
    rc = main(["build", "--course", str(tmp_path / "c.json"), "-p", str(tmp_path / "nocrs.laz"), "--out", str(tmp_path / "o")])
    assert rc == 2 and "--crs" in capsys.readouterr().err


def test_tree_fields_and_crown_type(tmp_path):
    """Trees carry [x, z, h, r, kind, colour]; a pointed cone is a conifer, a dome is broadleaf."""
    from hyzeer_lidar.features import classify_trees, sample_colours
    lat, lng = 46.0865, 14.5300
    make_course(tmp_path / "c.json", lat, lng)
    make_cloud(tmp_path / "pc.laz", CRS.from_epsg(3794), lat, lng)
    data, _ = run(tmp_path, tmp_path / "pc.laz", tmp_path / "c.json")
    assert all(len(t) == 6 and t[4] in (0, 1) and t[5] == -1 for t in data["trees"])   # no ortho -> -1
    assert all(len(b) == 4 for b in data["bushes"])

    yy, xx = np.mgrid[0:40, 0:40]
    d = np.hypot(xx - 10, yy - 20), np.hypot(xx - 30, yy - 20)
    chm = np.maximum(np.clip(20 - 3.0 * d[0], 0, None),                 # spruce: 3 m drop per m
                     np.clip(15 - 0.12 * d[1] ** 2, 0, None))           # beech: rounded dome
    kinds = [t[4] for t in classify_trees([[10.5, 20.5, 20.0, 3.0], [30.5, 20.5, 15.0, 6.0]], chm, 1.0)]
    assert kinds == [1, 0]

    rgb = np.zeros((3, 40, 40), np.uint8); rgb[1, :20] = 200                 # top half green, bottom no data
    cols = [it[-1] for it in sample_colours([[5.0, 5.0], [5.0, 35.0]], rgb, 1.0)]
    assert cols == [0x00C800, -1]


def test_split_roofs_by_colour():
    import numpy as np
    from hyzeer_lidar.features import split_roofs_by_colour
    from hyzeer_lidar.grids import Grids
    n = 40
    chm = np.zeros((n, n)); chm[5:15, 5:15] = 6; chm[25:35, 25:35] = 8      # a house and a tree
    g = Grids(np.zeros((n, n)), chm, np.zeros((n, n)), np.zeros((n, n), bool), np.full((n, n), np.nan),
              None, 1.0, veg_from_unclassified=True)
    rgb = np.zeros((3, n * 2, n * 2), np.uint8); rgb[:] = np.array([60, 90, 50], np.uint8)[:, None, None]
    rgb[:, 10:30, 10:30] = 120                                                  # grey roof
    assert split_roofs_by_colour(g, rgb, 0.5, 1.0) >= 60          # edge ring blends with grass
    assert g.bh[10, 10] == 6 and g.chm[10, 10] == 0
    assert g.chm[30, 30] == 8 and g.bh[30, 30] == 0
