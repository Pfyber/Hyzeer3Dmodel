# 01 – Overview & architecture

## Goal
For any disc golf course in Hyzeer, produce a detailed, *measured* 3D model:
terrain shape, each tree's position and height, buildings, water, bridges – and overlay
the course data. Use free national LiDAR where it exists (≈72 % of the world's courses),
with fallbacks elsewhere.

## Flow

```mermaid
flowchart LR
  A[Hyzeer course export<br/>tees, baskets, holes, OB] --> F
  B[Point cloud LAS/LAZ<br/>classified] --> S
  C[DTM raster or<br/>ground-only LAZ] --> S
  D[Orthophoto GeoTIFF] --> S
  F[frame.py<br/>UTM frame + bbox] --> S[sources.py<br/>CRS, units, stream + crop]
  S --> G[grids.py<br/>ground, CHM, buildings,<br/>water, bridges]
  G --> T[features.py<br/>trees, bushes, polygons]
  T --> O[build.py<br/>data.json, ortho.jpg, report.json]
  O --> V[viewer<br/>three.js]
```

## Key design decisions
| Decision | Why |
|---|---|
| Work in the **UTM zone of the course**, metres | Inputs come in dozens of national CRSs and in feet; one metric frame keeps all later code simple. |
| Pre-filter points in the **source CRS** before transforming | Transforming 16 M points is the slow part; most are outside the course. |
| **1 m grid** for analysis, 2 m for viewer terrain | 1 m resolves individual trees; 2 m keeps data.json ≈ 250 kB. |
| Trees as **parameters** (x, z, height, radius), not meshes | Tiny payload; viewer instancing renders hundreds at 60 fps; any art style later. |
| Output = one **JSON + one JPEG** | Static hosting, CDN-cacheable, no server needed to view. |
| Viewer **bundled** with esbuild | Works inside sandboxed frames (Claude artifacts, webviews) – no import maps. |

## Performance (Stožice, 1 km² sheet, 16.5 M points)
~18 s total on a laptop-class CPU, ~300 MB RAM peak (chunked streaming).
Output: data.json 237 kB, ortho.jpg 734 kB.
