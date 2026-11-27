# hyzeer-lidar

Turn free national LiDAR data + a Hyzeer course export into a 3D disc golf course:
real terrain, every tree with its measured height, buildings, water, bridges, and
the course itself (tees, baskets, flight lines, mandos, drop zones, inbounds/OB).

```
 Hyzeer course JSON ─┐
 LiDAR point cloud  ─┼─► pipeline (Python) ─► data.json + ortho.jpg ─► viewer (three.js)
 DTM / aerial photo ─┘        ~20 s per km²          ~1 MB per course
```

Proven on **Disk golf igrišče Stožice** (Ljubljana) with Slovenian CLSS 2023–2025 data:
486 trees, 331 bushes, 8 buildings, the Sava river and a road bridge from one 1 km² sheet.

## Quick start (VS Code)

1. Open this folder in VS Code and accept the recommended extensions.
2. Python (3.10+):
   ```bash
   cd pipeline
   python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
   pip install -e ".[dev]"
   pytest -q                                              # 4 tests, ~1 s, synthetic data
   ```
3. Viewer (Node 18+):
   ```bash
   cd viewer
   npm install
   npm run dev        # http://localhost:5173  – shows Stožice (sample output is already in public/)
   ```
4. Build your own course (Run and Debug → "Build Stožice", or Terminal → Run Task):
   ```bash
   cd pipeline
   hyzeer-lidar tiles --course ../sample/stozice-course.json --crs EPSG:3794   # which tiles to download
   hyzeer-lidar info  path/to/*.laz                                            # check CRS, classes
   hyzeer-lidar build --course ../sample/stozice-course.json \
       -p "data/GKOT_463_105*.laz" -d "data/DMR_463_105*.laz" -o "data/POF_463_105.tif" \
       --attribution "GURS, CLSS 2023–2025 (CC BY 4.0)" --out ../viewer/public
   ```
   Reload the viewer.

## What's where

| Path | What |
|---|---|
| `pipeline/hyzeer_lidar/` | Python package + CLI (`info`, `tiles`, `build`) |
| `pipeline/tests/` | End-to-end tests on synthetic clouds (metric CRS, US feet, unclassified, missing CRS) |
| `viewer/` | three.js viewer, bundled with esbuild into one `app.js` (no CDN, no import maps) |
| `sample/stozice-course.json` | Real Hyzeer export used for the sample |
| `docs/` | Everything you need to extend this – start with `01-overview.md` |
| `CLAUDE.md` | Context for Claude Code / AI assistants working in this repo |

## Docs

1. [Overview & architecture](docs/01-overview.md)
2. [Data sources by country + licences + course coverage](docs/02-data-sources.md)
3. [Pipeline algorithms, parameters, fallbacks, limits](docs/03-pipeline.md)
4. [Data formats: Hyzeer export, LAS/LAZ, CLSS products, data.json](docs/04-data-formats.md)
5. [Viewer](docs/05-viewer.md)
6. [Custom LiDAR uploads – product + backend design](docs/06-custom-uploads.md)
7. [Roadmap](docs/07-roadmap.md)
8. [How-to: Slovenia (CLSS) step by step](docs/08-howto-slovenia.md)

## Licence notes

Code: yours. Data: each source has its own licence and attribution text (see docs/02).
Always pass `--attribution`; the viewer shows it.
