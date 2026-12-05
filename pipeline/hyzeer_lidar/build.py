"""End-to-end build: course + LiDAR files -> out/data.json, out/ortho.jpg, out/report.json."""
from __future__ import annotations

import json
import logging
import time
from pathlib import Path

import numpy as np
from PIL import Image
from rasterio.enums import Resampling

from . import __version__
from .course import load_course
from .features import (TreeParams, bridges, buildings, classify_trees, detect_bushes, detect_trees,
                       sample_colours, split_roofs_by_colour, water)
from .frame import frame_for_points
from .grids import rasterize
from .sources import Z_UNITS, open_point_source, reproject_rasters

log = logging.getLogger(__name__)
RASTER_EXT = (".tif", ".tiff", ".asc", ".vrt", ".img")


def build(course_path, out_dir, pointclouds=(), dtm=(), ortho=(), crs=None, z_unit=None,
          margin=60.0, cell=1.0, terrain_step=2.0, ortho_res=0.25, ortho_max_px=2048,
          attribution="", tree_params: TreeParams = TreeParams()):
    t0 = time.time()
    out = Path(out_dir); out.mkdir(parents=True, exist_ok=True)
    course = load_course(course_path)
    pts = course.all_points()
    if not pts:
        raise ValueError("Course has no tees, baskets or location.")
    frame = frame_for_points(pts, margin, cell)
    log.info("Frame %s, %d x %d m (%s)", course.name, frame.W, frame.H, frame.crs.to_string())

    pcs = [open_point_source(p, crs, z_unit) for p in pointclouds]
    dtm_pts = [open_point_source(p, crs, z_unit) for p in dtm if Path(p).suffix.lower() in (".las", ".laz")]
    dtm_ras = [p for p in dtm if Path(p).suffix.lower() in RASTER_EXT]
    dtm_grid = None
    if dtm_ras:
        zf = Z_UNITS[z_unit] if z_unit else 1.0
        dtm_grid = reproject_rasters(dtm_ras, frame, cell, 1, np.float32, crs, Resampling.bilinear, zf)[0]
    if not pcs and not dtm_pts and dtm_grid is None:
        raise ValueError("Give at least one point cloud (--pointcloud) or DTM (--dtm).")

    g = rasterize(frame, pcs, dtm_pts, dtm_grid)
    rgb = reproject_rasters(ortho, frame, ortho_res, 3, np.uint8, crs, Resampling.average) if ortho else None
    if rgb is not None and g.veg_from_unclassified:
        area = split_roofs_by_colour(g, rgb, ortho_res, cell)
        if area:
            g.warnings.append(f"Buildings told apart from trees by photo colour ({area} m² of roofs).")
    trees = classify_trees(detect_trees(g, cell, tree_params), g.chm, cell)
    bushes = detect_bushes(g, cell, tree_params)
    if rgb is not None:
        sample_colours(trees, rgb, ortho_res, lambda t: t[3] * .5)
        sample_colours(bushes, rgb, ortho_res)
    else:
        for it in trees + bushes:
            it.append(-1)
    blds, wat, brs = buildings(g, cell), water(g, cell), bridges(g, cell)

    # terrain grid for the viewer (cm above min, row-major, north row first)
    k = max(1, int(round(terrain_step / cell)))
    g2 = g.ground[::k, ::k]
    gmin = float(g2.min())
    terrain = {"w": int(g2.shape[1]), "h": int(g2.shape[0]), "step": k * cell, "min": round(gmin, 2),
               "cm": np.round((g2 - gmin) * 100).astype(int).ravel().tolist()}

    L = frame.ll_to_local
    c = course
    course_out = {
        "name": c.name,
        "tees": {k_: {"name": v["name"], "p": L(v["ll"])} for k_, v in c.tees.items()},
        "baskets": {k_: {"name": v["name"], "p": L(v["ll"])} for k_, v in c.baskets.items()},
        "holes": {k_: {"tee": v["tee"], "basket": v["basket"], "par": v["par"], "m": v["m"] or _dist(L(c.tees[v["tee"]]["ll"]), L(c.baskets[v["basket"]]["ll"]))}
                  for k_, v in c.holes.items()},
        "layout": c.layout,
        "flight": {k_: [L(p) for p in v] for k_, v in c.flight.items()},
        "mandos": [{"p": L(m["ll"]), "pass": m["pass"], "bearing": m["bearing"], "holes": m["holes"],
                    "dz": L(m["dz"]) if m["dz"] else None} for m in c.mandos],
        "ob": [{"mode": a["mode"], "p": [L(p) for p in a["ring"]]} for a in c.ob],
    }

    has_ortho = False
    if rgb is not None:
        img = Image.fromarray(np.moveaxis(rgb, 0, -1))
        if max(img.size) > ortho_max_px:
            s = ortho_max_px / max(img.size)
            img = img.resize((int(img.width * s), int(img.height * s)), Image.LANCZOS)
        img.save(out / "ortho.jpg", quality=82, optimize=True)
        has_ortho = True

    data = {
        "version": 1,
        "size": [frame.W, frame.H],
        "meta": {"crs": frame.crs.to_string(), "origin": [frame.E0, frame.N1], "cell": cell,
                 "attribution": attribution, "ortho": has_ortho, "generator": f"hyzeer-lidar {__version__}"},
        "waterLevel": round(g.water_level, 2) if g.water_level is not None else None,
        "terrain": terrain, "trees": trees, "bushes": bushes, "buildings": blds,
        "water": wat, "bridges": brs, "course": course_out,
    }
    (out / "data.json").write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    report = {"course": c.name, "frame": {"crs": frame.crs.to_string(), "W": frame.W, "H": frame.H},
              "inputs": {"pointclouds": [str(p) for p in pointclouds], "dtm": [str(p) for p in dtm],
                         "ortho": [str(p) for p in ortho]},
              "counts": {"trees": len(trees), "bushes": len(bushes), "buildings": len(blds),
                         "water": len(wat), "bridges": len(brs)},
              "stats": g.stats, "warnings": g.warnings, "seconds": round(time.time() - t0, 1)}
    (out / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def _dist(a, b):
    return round(((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** .5)
