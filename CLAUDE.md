# CLAUDE.md – context for AI assistants in this repo

## What this is
A pipeline that converts LiDAR (point clouds, DTMs, orthophotos) plus a Hyzeer disc golf
course export into `data.json` + `ortho.jpg`, and a three.js viewer that renders them.
Hyzeer = free, open-data disc golf app (app.hyzeer.com / api.hyzeer.com). Owner: Luka.

## Layout
- `pipeline/hyzeer_lidar/` – Python 3.10+, numpy/scipy/laspy/rasterio/pyproj/opencv
  - `course.py`   Hyzeer export -> `Course` (active items only)
  - `frame.py`    local frame: UTM zone of course centre; x = E-E0 (east), z = N1-N (south), metres
  - `sources.py`  open LAS/LAZ/rasters, detect CRS + vertical unit, stream points into frame
  - `grids.py`    rasterise: ground, CHM (veg height), building height, water, bridge; fallbacks
  - `features.py` tree detection (local maxima + NMS), bushes, polygons via OpenCV
  - `build.py`    orchestration, writes data.json / ortho.jpg / report.json
  - `cli.py`      `info`, `tiles`, `build`
- `pipeline/tests/test_pipeline.py` – synthetic end-to-end tests. Run `pytest -q` after every change.
- `viewer/src/main.js` – three.js 0.160; bundled with esbuild (`npm run build`) to `viewer/public/app.js`.
- `viewer/src/game.js` + `disc.js` – play mode (throw a disc round the course, scorecard); `disc.js` is the pure flight model.
- `viewer/src/showcase.js` – fixed-look showcase (no settings, low-poly grass) for GitHub Pages; `npm run build:site` → `site/app.js`.
  `site/` is fully static: `index.html`, `courses/<id>/{data.json,ortho.jpg}`; add a course there + in `COURSES` in showcase.js.
- `docs/` – design docs; keep them in sync with code (especially 04 data.json schema).

## Conventions / invariants
- All geometry in data.json is local metres in the frame above; y (height) only in the viewer.
- Terrain grid: row-major, north row first, `cm` = centimetres above `terrain.min`.
- Never trust input CRS blindly: CRS comes from file, else `--crs`; vertical unit from compound CRS,
  else horizontal unit, else `--z-unit`. US data is often in US survey feet.
- ASPRS classes: 2 ground, 3/4/5 vegetation, 6 building, 7/18 noise (dropped), 9 water, 17 bridge.
- Viewer must keep working without ortho (`meta.ortho=false`) and without an inbounds polygon.
- Do NOT reintroduce CDN imports or import maps in the viewer: the Claude artifact frame (and some
  hosts) inject module scripts first, which breaks import maps in Firefox. Bundle instead.
- Licences: every output must carry `meta.attribution`.

## Commands
```bash
cd pipeline && pip install -e ".[dev]" && pytest -q
hyzeer-lidar info file.laz
hyzeer-lidar tiles --course course.json --crs EPSG:3794
hyzeer-lidar build --course c.json -p "*.laz" [-d dtm] [-o ortho.tif] --out ../viewer/public
cd viewer && npm i && npm run dev
```

## Good next tasks
See docs/07-roadmap.md. Highest value: per-country download adapters, crown segmentation
(watershed) for real crown outlines, better conifer/broadleaf split (NIR), COPC/EPT streaming for big uploads,
FastAPI job service for user uploads (docs/06).
