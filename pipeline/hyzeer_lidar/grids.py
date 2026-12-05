"""Rasterise point clouds into the grids the rest of the pipeline needs.

ASPRS LAS classes used (LAS 1.4 standard):
    1 unclassified  2 ground  3/4/5 low/medium/high vegetation  6 building
    7 low noise     9 water   17 bridge deck   18 high noise
Countries differ in how much they classify; see docs/03-pipeline.md for the fallbacks.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass, field

import numpy as np
from scipy import ndimage as ndi

from .frame import Frame
from .sources import iter_points

log = logging.getLogger(__name__)
NEG = -1e9
NOISE = (7, 18)


@dataclass
class Grids:
    ground: np.ndarray            # metres above sea level, no NaN after finalize()
    chm: np.ndarray               # vegetation height above ground (m)
    bh: np.ndarray                # building height above ground (m)
    water: np.ndarray             # bool
    bridge_z: np.ndarray          # deck height (m a.s.l.) or NaN
    water_level: float | None
    ground_coverage: float        # share of cells that had real ground data (0..1)
    warnings: list[str] = field(default_factory=list)
    stats: dict = field(default_factory=dict)
    veg_from_unclassified: bool = False   # chm includes every non-ground object (buildings too)


def _bin(frame: Frame, x, z):
    c = (x / frame.cell).astype(np.int64)
    r = (z / frame.cell).astype(np.int64)
    ok = (c >= 0) & (c < frame.cols) & (r >= 0) & (r < frame.rows)
    return r[ok] * frame.cols + c[ok], ok


def rasterize(frame: Frame, pointclouds, dtm_points=(), dtm_raster=None) -> Grids:
    n = frame.rows * frame.cols
    g_sum, g_n = np.zeros(n), np.zeros(n)
    low_min = np.full(n, np.inf)                       # for unclassified ground fallback
    veg, bld, nong, brg = (np.full(n, NEG) for _ in range(4))
    wat = np.zeros(n)
    ndvi_veg = np.full(n, NEG)                         # non-ground points that look green
    water_h, class_counts = [], {}
    any_rgbnir = False
    warnings: list[str] = []

    # --- dedicated ground sources (e.g. Slovenian DMR .laz: every point is ground)
    for src in dtm_points:
        for p in iter_points(src, frame):
            idx, ok = _bin(frame, p["x"], p["z"])
            np.add.at(g_sum, idx, p["h"][ok]); np.add.at(g_n, idx, 1)

    # --- classified point clouds
    for src in pointclouds:
        for p in iter_points(src, frame):
            cls = p["cls"]
            for c, k in zip(*np.unique(cls, return_counts=True)):
                class_counts[int(c)] = class_counts.get(int(c), 0) + int(k)
            keep = ~np.isin(cls, NOISE)
            idx, ok = _bin(frame, p["x"], p["z"])
            h, cls = p["h"][ok], cls[ok]
            keep = keep[ok]
            idx, h, cls = idx[keep], h[keep], cls[keep]
            np.minimum.at(low_min, idx, h)
            if not dtm_points and dtm_raster is None:
                s = cls == 2
                np.add.at(g_sum, idx[s], h[s]); np.add.at(g_n, idx[s], 1)
            for sel, arr in (((3, 4, 5), veg), ((6,), bld), ((17,), brg)):
                s = np.isin(cls, sel)
                np.maximum.at(arr, idx[s], h[s])
            s = cls == 9
            np.add.at(wat, idx[s], 1); water_h.append(h[s])
            s = cls == 1
            np.maximum.at(nong, idx[s], h[s])
            if "nir" in p and "red" in p:
                any_rgbnir = True
                nir, red = p["nir"][ok][keep], p["red"][ok][keep]
                ndvi = (nir - red) / np.maximum(nir + red, 1)
                s = (cls != 2) & (cls != 9) & (ndvi > 0.12)
                np.maximum.at(ndvi_veg, idx[s], h[s])

    shape = (frame.rows, frame.cols)
    # --- ground
    if dtm_raster is not None:
        ground = dtm_raster.astype(np.float64)
        have = ~np.isnan(ground)
    else:
        ground = np.where(g_n > 0, g_sum / np.maximum(g_n, 1), np.nan).reshape(shape)
        have = ~np.isnan(ground)
        if have.mean() < 0.05 and np.isfinite(low_min).any():
            warnings.append("No ground-classified points: using a morphological lowest-point filter. "
                            "Terrain will be approximate; provide a DTM if you can.")
            lm = np.where(np.isfinite(low_min), low_min, np.nan).reshape(shape)
            filled = _fill_nearest(lm)
            k = max(3, int(round(15 / frame.cell)) | 1)
            opened = ndi.grey_opening(filled, size=(k, k))   # removes trees/buildings narrower than ~15 m
            ground = np.where(lm - opened < 0.5, lm, np.nan)
            have = ~np.isnan(ground)
    coverage = float(have.mean())
    if coverage < 0.98:
        warnings.append(f"Ground data covers only {coverage:.0%} of the area; gaps were filled from neighbours.")
    if coverage == 0:
        raise ValueError("No ground data inside the course area. Do the files cover the course?")
    ground = ndi.gaussian_filter(_fill_nearest(ground), 0.6)
    gflat = ground.ravel()

    def above(arr):
        return np.clip(np.where(arr > NEG / 2, arr - gflat, 0), 0, 80).reshape(shape)

    chm = above(veg)
    bh = above(bld)
    has_veg_classes = sum(class_counts.get(c, 0) for c in (3, 4, 5)) > 0
    has_bld_classes = class_counts.get(6, 0) > 0
    unclassified_veg = False
    if not has_veg_classes:
        if any_rgbnir:
            warnings.append("No vegetation classes: trees detected from near-infrared (NDVI) instead.")
            chm = above(ndvi_veg)
        else:
            warnings.append("No vegetation classes and no NIR: all unclassified objects are treated as "
                            "vegetation, so buildings may appear as trees.")
            chm = above(np.maximum(nong, veg))
            if has_bld_classes:
                chm[bh > 1] = 0
            unclassified_veg = not has_bld_classes
    water = (wat > 0).reshape(shape)
    wl = float(np.median(np.concatenate(water_h))) if water_h and sum(len(w) for w in water_h) > 50 else None
    bz = np.where(brg > NEG / 2, brg, np.nan).reshape(shape)
    stats = {"class_counts": dict(sorted(class_counts.items())), "ground_coverage": round(coverage, 3),
             "ground_min": round(float(ground.min()), 2), "ground_max": round(float(ground.max()), 2),
             "chm_max": round(float(chm.max()), 1)}
    return Grids(ground, chm, bh, water, bz, wl, coverage, warnings, stats, unclassified_veg)


def _fill_nearest(a: np.ndarray) -> np.ndarray:
    m = np.isnan(a)
    if not m.any():
        return a
    if m.all():
        return np.zeros_like(a)
    idx = ndi.distance_transform_edt(m, return_distances=False, return_indices=True)
    return a[tuple(idx)]
