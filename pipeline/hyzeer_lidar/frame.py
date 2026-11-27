"""The local working frame.

Every input (any country, any CRS, metres or feet) is transformed into ONE metric
frame: the UTM zone of the course centre. On top of that we lay a north-up grid:

    E0, N1  = top-left corner (west, north) in UTM metres
    x = E - E0      (metres east,  0 .. W)
    z = N1 - N      (metres south, 0 .. H)     <- same orientation as image rows

The viewer uses exactly these x/z metres, with y = height.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
from pyproj import CRS, Transformer


def utm_crs_for(lat: float, lng: float) -> CRS:
    zone = int(math.floor((lng + 180) / 6) + 1)
    return CRS.from_epsg((32600 if lat >= 0 else 32700) + zone)


@dataclass
class Frame:
    crs: CRS          # UTM
    E0: float
    N1: float
    W: int            # width  in metres (multiple of cell)
    H: int            # height in metres
    cell: float = 1.0

    @property
    def cols(self) -> int:
        return int(round(self.W / self.cell))

    @property
    def rows(self) -> int:
        return int(round(self.H / self.cell))

    @property
    def bounds(self):  # (minE, minN, maxE, maxN)
        return (self.E0, self.N1 - self.H, self.E0 + self.W, self.N1)

    def from_latlng(self, lat, lng):
        t = Transformer.from_crs(4326, self.crs, always_xy=True)
        e, n = t.transform(np.asarray(lng), np.asarray(lat))
        return e - self.E0, self.N1 - n

    def ll_to_local(self, ll):
        x, z = self.from_latlng(ll[0], ll[1])
        return [round(float(x), 2), round(float(z), 2)]

    def source_bounds(self, src_crs: CRS, pad: float = 5.0):
        """Bounding box of this frame expressed in another CRS (for fast pre-filtering)."""
        t = Transformer.from_crs(self.crs, src_crs, always_xy=True)
        b = self.bounds
        return t.transform_bounds(b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad, densify_pts=21)

    def to_local_xy(self, src_crs: CRS):
        """Return f(x, y) -> (col_x_m, row_z_m) local metres for arrays in src_crs."""
        if CRS(src_crs) == self.crs:
            return lambda x, y: (x - self.E0, self.N1 - y)
        t = Transformer.from_crs(src_crs, self.crs, always_xy=True)

        def f(x, y):
            e, n = t.transform(x, y)
            return e - self.E0, self.N1 - n
        return f


def frame_for_points(latlngs, margin: float = 60.0, cell: float = 1.0) -> Frame:
    lats = [p[0] for p in latlngs]
    lngs = [p[1] for p in latlngs]
    crs = utm_crs_for(sum(lats) / len(lats), sum(lngs) / len(lngs))
    t = Transformer.from_crs(4326, crs, always_xy=True)
    e, n = t.transform(lngs, lats)
    e0 = math.floor((min(e) - margin) / 10) * 10
    e1 = math.ceil((max(e) + margin) / 10) * 10
    n0 = math.floor((min(n) - margin) / 10) * 10
    n1 = math.ceil((max(n) + margin) / 10) * 10
    return Frame(crs, e0, n1, int(e1 - e0), int(n1 - n0), cell)
