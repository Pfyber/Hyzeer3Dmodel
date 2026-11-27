"""Reading inputs of any origin: LAS/LAZ/COPC point clouds and GeoTIFF/ASCII rasters.

Everything is streamed in chunks, pre-filtered to the course frame in the *source*
CRS (cheap), then transformed to local metres (see frame.py).
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

import laspy
import numpy as np
import rasterio
from pyproj import CRS
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import reproject

from .frame import Frame

log = logging.getLogger(__name__)

Z_UNITS = {"m": 1.0, "ft": 0.3048, "usft": 1200 / 3937}


@dataclass
class PointSource:
    path: Path
    crs: CRS
    z_factor: float          # multiply raw z by this to get metres
    dims: list[str]
    count: int
    has_rgb: bool
    has_nir: bool


def _vertical_factor(crs: CRS, override: str | None) -> float:
    if override:
        return Z_UNITS[override]
    try:
        if crs.is_compound:
            return float(crs.sub_crs_list[1].axis_info[0].unit_conversion_factor)
        # Horizontal unit is the usual convention for vertical when nothing else is stated.
        return float(crs.axis_info[0].unit_conversion_factor)
    except Exception:  # pragma: no cover - exotic CRS
        return 1.0


def open_point_source(path, crs_override=None, z_unit=None) -> PointSource:
    path = Path(path)
    with laspy.open(path) as f:
        h = f.header
        crs = None
        if crs_override:
            crs = CRS.from_user_input(crs_override)
        else:
            try:
                crs = h.parse_crs()
            except Exception:
                crs = None
        if crs is None:
            raise ValueError(f"{path.name}: no CRS stored in the file. Pass --crs (e.g. --crs EPSG:3794).")
        crs = CRS.from_user_input(crs)
        horiz = crs.sub_crs_list[0] if crs.is_compound else crs
        dims = list(h.point_format.dimension_names)
        return PointSource(path, horiz, _vertical_factor(crs, z_unit), dims, int(h.point_count),
                           "red" in dims, "nir" in dims)


def iter_points(src: PointSource, frame: Frame, chunk=4_000_000):
    """Yield dicts of numpy arrays (local metres) for points inside the frame."""
    minx, miny, maxx, maxy = frame.source_bounds(src.crs)
    to_local = frame.to_local_xy(src.crs)
    with laspy.open(src.path) as f:
        for p in f.chunk_iterator(chunk):
            x, y = np.asarray(p.x), np.asarray(p.y)
            m = (x >= minx) & (x <= maxx) & (y >= miny) & (y <= maxy)
            if not m.any():
                continue
            lx, lz = to_local(x[m], y[m])
            out = {"x": lx, "z": lz, "h": np.asarray(p.z)[m] * src.z_factor,
                   "cls": np.asarray(p.classification)[m].astype(np.int16)}
            if src.has_rgb:
                out["red"] = np.asarray(p.red)[m].astype(np.float32)
            if src.has_nir:
                out["nir"] = np.asarray(p.nir)[m].astype(np.float32)
            inside = (out["x"] >= 0) & (out["x"] < frame.W) & (out["z"] >= 0) & (out["z"] < frame.H)
            if inside.any():
                yield {k: v[inside] for k, v in out.items()}


def raster_crs(path, crs_override=None) -> CRS:
    with rasterio.open(path) as r:
        if crs_override:
            return CRS.from_user_input(crs_override)
        if r.crs is None:
            raise ValueError(f"{Path(path).name}: raster has no CRS. Pass --crs.")
        c = CRS.from_user_input(r.crs.to_wkt())
        if c.is_projected or c.is_geographic:
            return c
        # GDAL sometimes can't match GeoTIFF keys against its PROJ database and returns a bare
        # LOCAL_CS that only carries the name (seen with CLSS POF tiles + EPSG:3794). Resolve by name.
        try:
            named = CRS.from_user_input(c.name)
            if named.is_projected or named.is_geographic:
                log.warning("%s: CRS read as '%s' without datum; using %s", Path(path).name, c.name, named.to_string())
                return named
        except Exception:
            pass
        raise ValueError(f"{Path(path).name}: CRS '{c.name}' has no datum and can't be resolved. Pass --crs.")


def reproject_rasters(paths, frame: Frame, res: float, bands: int, dtype, crs_override=None,
                      resampling=Resampling.bilinear, z_factor=1.0):
    """Mosaic + reproject one or more rasters onto the frame grid at `res` metres/pixel.

    Returns array (bands, rows, cols) with NaN (float) or 0 (int) where no data.
    """
    w, h = int(round(frame.W / res)), int(round(frame.H / res))
    dst = np.full((bands, h, w), np.nan if np.dtype(dtype).kind == "f" else 0, dtype=dtype)
    dst_t = from_origin(frame.E0, frame.N1, res, res)
    for p in paths:
        with rasterio.open(p) as r:
            src_crs = raster_crs(p, crs_override)
            for b in range(bands):
                band = r.read(min(b + 1, r.count))
                tmp = np.full((h, w), np.nan if np.dtype(dtype).kind == "f" else 0, dtype=dtype)
                reproject(band, tmp, src_transform=r.transform, src_crs=src_crs, src_nodata=r.nodata,
                          dst_transform=dst_t, dst_crs=frame.crs, dst_nodata=tmp.flat[0],
                          resampling=resampling)
                fill = ~np.isnan(tmp) if np.dtype(dtype).kind == "f" else tmp > 0
                dst[b][fill] = tmp[fill]
    if np.dtype(dtype).kind == "f" and z_factor != 1.0:
        dst *= z_factor
    return dst


def describe(path, crs_override=None) -> dict:
    """Human-readable info about any supported input file (used by `hyzeer-lidar info`)."""
    path = Path(path)
    ext = path.suffix.lower()
    if ext in (".las", ".laz"):
        info = {"file": path.name, "type": "point cloud"}
        with laspy.open(path) as f:
            h = f.header
            info |= {"points": int(h.point_count), "las_version": str(h.version),
                     "point_format": h.point_format.id,
                     "dims": list(h.point_format.dimension_names),
                     "bounds_native": [list(map(float, h.mins)), list(map(float, h.maxs))]}
            try:
                c = crs_override or h.parse_crs()
                info["crs"] = CRS.from_user_input(c).to_string() if c else None
            except Exception:
                info["crs"] = None
            first = next(f.chunk_iterator(2_000_000))
            cls, n = np.unique(np.asarray(first.classification), return_counts=True)
            info["classes_sample"] = {int(a): int(b) for a, b in zip(cls, n)}
        return info
    with rasterio.open(path) as r:
        return {"file": path.name, "type": "raster", "bands": r.count, "dtype": r.dtypes[0],
                "res": list(r.res), "size": [r.width, r.height],
                "crs": (crs_override or (r.crs.to_string() if r.crs else None)),
                "bounds_native": list(r.bounds), "nodata": r.nodata}
