"""Command line:  python -m hyzeer_lidar {info,build} ...   (or `hyzeer-lidar` once installed)"""
from __future__ import annotations

import argparse
import glob
import json
import logging
import sys

from .features import TreeParams
from .sources import describe


def _expand(items):
    out = []
    for it in items or []:
        hits = sorted(glob.glob(it))
        out += hits or [it]
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(prog="hyzeer-lidar", description="LiDAR -> 3D disc golf course data")
    sub = ap.add_subparsers(dest="cmd", required=True)

    i = sub.add_parser("info", help="inspect input files (CRS, bounds, classes)")
    i.add_argument("files", nargs="+")
    i.add_argument("--crs")

    t = sub.add_parser("tiles", help="which map tiles cover a course (bbox + tile ids in a given CRS)")
    t.add_argument("--course", required=True)
    t.add_argument("--crs", required=True, help="the tile grid's CRS, e.g. EPSG:3794 for Slovenia")
    t.add_argument("--tile", type=float, default=1000.0, help="tile size in CRS units (1000 = 1 km)")
    t.add_argument("--margin", type=float, default=60.0)

    b = sub.add_parser("build", help="build data.json (+ ortho.jpg) for the viewer")
    b.add_argument("--course", required=True, help="Hyzeer course export JSON")
    b.add_argument("--pointcloud", "-p", action="append", help="classified LAS/LAZ (repeat or glob)")
    b.add_argument("--dtm", "-d", action="append", help="ground model: GeoTIFF/ASC raster or ground-only LAZ")
    b.add_argument("--ortho", "-o", action="append", help="aerial photo GeoTIFF(s)")
    b.add_argument("--out", required=True)
    b.add_argument("--crs", help="override/assign source CRS, e.g. EPSG:3794")
    b.add_argument("--z-unit", choices=["m", "ft", "usft"], help="override vertical unit")
    b.add_argument("--margin", type=float, default=60.0, help="metres around the course")
    b.add_argument("--cell", type=float, default=1.0, help="grid size in metres")
    b.add_argument("--terrain-step", type=float, default=2.0)
    b.add_argument("--ortho-res", type=float, default=0.25)
    b.add_argument("--min-tree-height", type=float, default=3.5)
    b.add_argument("--attribution", default="", help="data credit shown in the viewer")
    b.add_argument("-v", "--verbose", action="store_true")

    a = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO if getattr(a, "verbose", False) else logging.WARNING,
                        format="%(levelname)s %(message)s")
    if a.cmd == "info":
        for f in _expand(a.files):
            try:
                print(json.dumps(describe(f, a.crs), indent=2))
            except Exception as e:  # keep going for other files
                print(json.dumps({"file": f, "error": str(e)}))
        return 0
    if a.cmd == "tiles":
        from pyproj import CRS
        from .course import load_course
        from .frame import frame_for_points
        fr = frame_for_points(load_course(a.course).all_points(), a.margin)
        minx, miny, maxx, maxy = fr.source_bounds(CRS.from_user_input(a.crs), pad=0)
        tiles = [f"{int(x)}_{int(y)}" for x in range(int(minx // a.tile), int(maxx // a.tile) + 1)
                 for y in range(int(miny // a.tile), int(maxy // a.tile) + 1)]
        print(json.dumps({"crs": a.crs, "bbox": [round(v, 1) for v in (minx, miny, maxx, maxy)],
                          "tile_size": a.tile, "tiles": tiles,
                          "note": "tile id = floor(x/tile)_floor(y/tile); Slovenia CLSS sheets use this (e.g. 463_105)"}, indent=2))
        return 0
    from .build import build
    try:
        rep = build(a.course, a.out, _expand(a.pointcloud), _expand(a.dtm), _expand(a.ortho), a.crs,
                    a.z_unit, a.margin, a.cell, a.terrain_step, a.ortho_res, attribution=a.attribution,
                    tree_params=TreeParams(min_height=a.min_tree_height))
    except ValueError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    print(json.dumps(rep, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
