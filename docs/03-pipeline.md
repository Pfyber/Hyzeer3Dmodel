# 03 – Pipeline: algorithms, parameters, fallbacks, limits

## 1. Frame (`frame.py`)
- Collect all course lat/lng points (tees, baskets, flight bends, mandos, drop zones, OB rings).
- Pick UTM zone of their centroid (EPSG 326xx north / 327xx south).
- Bounding box + `--margin` (default 60 m), snapped to 10 m.
- Local coords: `x = E − E0` (east), `z = N1 − N` (south). Grid cell `--cell` (default 1 m).

## 2. Inputs (`sources.py`)
| Role | Accepted | Notes |
|---|---|---|
| `--pointcloud/-p` | LAS/LAZ (1.0–1.4), COPC is just LAZ 1.4 | Classified preferred. Repeat flag or use globs for many tiles. |
| `--dtm/-d` | GeoTIFF/ASC/VRT **or** a ground-only LAZ | If omitted, ground = class 2 from the point cloud. |
| `--ortho/-o` | RGB GeoTIFF(s) | Mosaicked + reprojected to 0.25 m, downscaled to ≤2048 px. |

CRS: from file (LAS WKT/GeoKeys, GeoTIFF) → else `--crs`. Missing → clear error.
Vertical unit: compound CRS vertical axis → else horizontal unit → else `--z-unit m|ft|usft`.
Points are pre-filtered in the source CRS with a densified bbox, then transformed (pyproj).

## 3. Grids (`grids.py`)
Per 1 m cell, one streaming pass:
- **ground** = mean of class 2 (or DTM points/raster). Gaps → nearest-neighbour fill, light Gaussian (σ = 0.6 cell).
- **veg max** = highest class 3/4/5 point → **CHM** = veg max − ground, clipped 0–80 m.
- **building max** (class 6) → building height; **bridge max** (class 17); **water** = any class 9; water level = median z of class 9.
- Noise classes 7 and 18 are dropped first.

### Fallbacks (with warnings in report.json)
| Situation | What happens |
|---|---|
| No class 2 (unclassified cloud) | Lowest point per cell → grey opening 15 m → keep cells within 0.5 m. Approximate terrain. |
| No veg classes but RGB + NIR | NDVI = (NIR − R)/(NIR + R) > 0.12 on non-ground points = vegetation. |
| No veg classes, no NIR | All class-1 points = vegetation (buildings may become trees). |
| …and an orthophoto (`--ortho`) | Raised objects that are not green in the photo (excess green (2G−R−B)/(R+G+B) < 0.04, blobs ≥ 40 m²) become buildings (`split_roofs_by_colour`). |
| Ground covers < 98 % | Filled from neighbours, warning with the %. |

## 4. Features (`features.py`)
**Trees** – smooth CHM (σ = 1 m), local maxima in a 5 m window, height ≥ 3.5 m, not on buildings.
Non-maximum suppression tallest-first with radius `clamp(0.12·h + 1.5, 2, 5)` m.
Crown radius (estimate): `clamp(min(0.6·nn_distance, 0.3·h + 1.2), 1.3, 9)` m.

**Crown type** – apex sharpness = (top − median CHM on a ring 1.5–2.5 m from the top) / 2 m;
> 1.2 → conifer (spruce/fir drop 2–3 m per metre near the top, broadleaf domes < 1). Trees at the grid edge
fall back to slenderness r/h < 0.25 (`features.classify_trees`).

**Crown colour** – median orthophoto RGB within half the crown radius (`features.sample_colours`); black
pixels = no data → −1. Photos are often blue-tinted in shade, so the viewer uses it only for light/dark
variation unless "From photo" colours are chosen.

**Bushes** – CHM 0.8–3.5 m away from trees, sampled every 3 m.

**Polygons** – OpenCV contours of masks after 3×3 opening, Douglas-Peucker 1–1.5 m:
buildings (bh > 2.5 m, ≥ 12 m², height = median), water (≥ 200 m²), bridges (≥ 50 m², deck z = median).

## 5. Output (`build.py`)
`data.json` (schema in 04), `ortho.jpg`, `report.json` (counts, class histogram, coverage, warnings, timing).

## Parameters worth tuning
| Flag / field | Default | Raise when | Lower when |
|---|---|---|---|
| `--min-tree-height` | 3.5 | young plantations count as trees | you miss small trees |
| `TreeParams.peak_window_m` | 5 | big crowns split into several trees | close trees merge |
| `TreeParams.smooth_sigma_m` | 1.0 | noisy CHM (sparse data) | dense data, small crowns |
| `--cell` | 1.0 | sparse clouds (< 2 p/m², e.g. Finland open, Sweden NH) → use 2 | very dense data |
| `--margin` | 60 | want more scenery | smaller files |

## Known limits
- Crown size is estimated. Crown type is a threshold on a continuous measure, so expect some conifers
  labelled broadleaf and vice versa (Vogel: 501 of 1116 trees conifer).
- Tight clumps merge into one tree; very large crowns may split.
- Terrain under dense canopy is interpolated by the data provider.
- Water polygons only where the provider classifies water.
- Course distances in Hyzeer (`distanceM`) are straight tee→basket lines.
