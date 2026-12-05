"""Turn grids into objects: individual trees, bushes, and building/water/bridge polygons.

Tree detection = local maxima on a smoothed canopy height model (CHM), with
height-dependent non-maximum suppression. Crown radius is *estimated* (see
docs/03-pipeline.md for the formula and the known limits).
"""
from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

from .grids import Grids


@dataclass
class TreeParams:
    min_height: float = 3.5     # m, lower peaks are bushes
    smooth_sigma_m: float = 1.0 # Gaussian smoothing of the CHM
    peak_window_m: float = 5.0  # local-maximum window
    bush_min: float = 0.8
    bush_spacing_m: float = 3.0


def _r(v, n=1):
    return round(float(v), n)


def detect_trees(g: Grids, cell: float, p: TreeParams = TreeParams()):
    chm = g.chm
    sm = ndi.gaussian_filter(chm, p.smooth_sigma_m / cell)
    win = max(3, int(round(p.peak_window_m / cell)) | 1)
    peaks = (sm == ndi.maximum_filter(sm, size=win)) & (sm >= p.min_height) & (g.bh < 1)
    ys, xs = np.nonzero(peaks)
    hs = chm[ys, xs]
    taken = np.zeros_like(peaks)
    keep = []
    for i in np.argsort(-hs):                      # tallest first
        y, x, h = ys[i], xs[i], hs[i]
        rad = int(max(2, min(5, 0.12 * h + 1.5)) / cell)
        if taken[max(0, y - rad):y + rad + 1, max(0, x - rad):x + rad + 1].any():
            continue
        taken[y, x] = True
        keep.append(i)
    if not keep:
        return []
    T = np.array([[(xs[i] + .5) * cell, (ys[i] + .5) * cell, hs[i]] for i in keep])
    if len(T) > 1:
        d, _ = cKDTree(T[:, :2]).query(T[:, :2], k=2)
        nn = d[:, 1]
    else:
        nn = np.array([20.0])
    trees = []
    for (x, z, h), n in zip(T, nn):
        r = float(np.clip(min(n * 0.6, 0.3 * h + 1.2), 1.3, 9))
        trees.append([_r(x), _r(z), _r(h), _r(r)])
    return trees


def classify_trees(trees, chm, cell: float, slope_thr: float = 1.2):
    """Append crown type to each tree: 1 = conifer (pointed apex), 0 = broadleaf (rounded top).

    Apex sharpness = (top - median CHM on a ring 1.5–2.5 m from the top) / 2 m. Spruce/fir crowns
    drop ~2–3 m per metre near the top, broadleaf domes well under 1. It is an *estimate*: the
    split is a threshold on a continuous measure (docs/03-pipeline.md). Trees at the grid edge
    fall back to slenderness (crown radius / height).
    """
    H, W = chm.shape
    k = int(np.ceil(2.5 / cell))
    yy, xx = np.mgrid[-k:k + 1, -k:k + 1]
    d = np.hypot(xx, yy) * cell
    ring, core = (d >= 1.5) & (d <= 2.5), d <= 1.0
    for t in trees:
        x, z, h, r = t[:4]
        cx, cy = int(x / cell), int(z / cell)
        if k <= cx < W - k and k <= cy < H - k:
            win = chm[cy - k:cy + k + 1, cx - k:cx + k + 1]
            conifer = (win[core].max() - np.median(win[ring])) / 2.0 > slope_thr
        else:
            conifer = r / max(h, .1) < 0.25
        t.append(int(conifer))
    return trees


def sample_colours(items, rgb, res: float, radius_of=lambda it: 1.0):
    """Append the median orthophoto colour under each item as 0xRRGGBB, or -1 where there is no photo.

    rgb: (3, H, W) uint8 in the local frame at `res` m/px. Items: lists starting with [x, z, ...].
    """
    _, H, W = rgb.shape
    for it in items:
        px, pz = int(it[0] / res), int(it[1] / res)
        rr = max(1, int(radius_of(it) / res))
        c = rgb[:, max(0, pz - rr):min(H, pz + rr + 1), max(0, px - rr):min(W, px + rr + 1)].reshape(3, -1)
        c = c[:, c.sum(0) > 0]                       # 0,0,0 = no data
        if c.shape[1] == 0:
            it.append(-1)
            continue
        r, g, b = (int(v) for v in np.median(c, 1))
        it.append((r << 16) | (g << 8) | b)
    return items


def detect_bushes(g: Grids, cell: float, p: TreeParams = TreeParams()):
    chm = g.chm
    low = (chm > p.bush_min) & (chm < p.min_height) & (g.bh < 1) & (ndi.maximum_filter(chm, size=max(3, int(7 / cell))) < p.min_height + .5)
    step = max(1, int(round(p.bush_spacing_m / cell)))
    out = []
    for y in range(step // 2, low.shape[0], step):
        for x in range(step // 2, low.shape[1], step):
            if low[y, x]:
                out.append([_r((x + .5) * cell), _r((y + .5) * cell), _r(chm[y, x])])
    return out


def _polys(mask, min_area_m2, cell, eps_m=1.0):
    m = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    out = []
    for c in cs:
        if cv2.contourArea(c) * cell * cell < min_area_m2:
            continue
        a = cv2.approxPolyDP(c, eps_m / cell, True)[:, 0, :]
        if len(a) < 3:
            continue
        sel = np.zeros(mask.shape, np.uint8)
        cv2.drawContours(sel, [c], -1, 1, -1)
        out.append(([[_r(x * cell), _r(y * cell)] for x, y in a], sel > 0))
    return out


def split_roofs_by_colour(g: Grids, rgb, res: float, cell: float, min_area_m2: float = 40.0,
                          exg_thr: float = 0.04) -> int:
    """For clouds without building/vegetation classes: raised objects that are not green in the
    orthophoto are roofs. Moves them from g.chm to g.bh in place; returns the roof area in m².

    Greenness is the normalised excess green (2G-R-B)/(R+G+B); even shaded crowns stay above ~0.04,
    grey/brown/red roofs fall below it. Small patches (crown edges, shadows) are dropped by area.
    """
    f = max(1, int(round(cell / res)))
    _, H, W = rgb.shape
    rows, cols = g.chm.shape
    a = rgb[:, :min(H, rows * f), :min(W, cols * f)].astype(np.float32)
    a = a[:, :a.shape[1] // f * f, :a.shape[2] // f * f]
    a = a.reshape(3, a.shape[1] // f, f, a.shape[2] // f, f).mean((2, 4))
    r, gg, b = np.zeros((3, rows, cols), np.float32)
    r[:a.shape[1], :a.shape[2]], gg[:a.shape[1], :a.shape[2]], b[:a.shape[1], :a.shape[2]] = a
    s = r + gg + b
    exg = np.where(s > 0, (2 * gg - r - b) / np.maximum(s, 1), 1.0)   # no photo -> treat as green
    exg = ndi.uniform_filter(exg, 3)
    roof = (g.chm > 2.5) & (exg < exg_thr)
    roof = cv2.morphologyEx(roof.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    roof = cv2.morphologyEx(roof, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(roof, connectivity=4)
    keep = np.zeros(n, bool)
    keep[1:] = st[1:, cv2.CC_STAT_AREA] * cell * cell >= min_area_m2
    roof = keep[lab]
    if not roof.any():
        return 0
    g.bh = np.where(roof, np.maximum(g.bh, g.chm), g.bh)
    edge = ndi.binary_dilation(roof, iterations=1)
    g.chm = np.where(edge, 0, g.chm)
    return int(roof.sum() * cell * cell)


def buildings(g: Grids, cell: float):
    res = []
    for pts, sel in _polys(g.bh > 2.5, 12, cell):
        hs = g.bh[sel & (g.bh > 2)]
        if hs.size:
            res.append({"p": pts, "h": _r(np.median(hs)), "g": _r(g.ground[sel].min(), 2)})
    return res


def water(g: Grids, cell: float):
    return [pts for pts, _ in _polys(g.water, 200, cell, 1.5)]


def bridges(g: Grids, cell: float):
    res = []
    for pts, sel in _polys(~np.isnan(g.bridge_z), 50, cell, 1.5):
        z = g.bridge_z[sel & ~np.isnan(g.bridge_z)]
        if z.size:
            res.append({"p": pts, "z": _r(np.median(z))})
    return res
