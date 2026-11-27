# 06 – Custom LiDAR uploads (product + backend design)

Goal: a course maintainer uploads whatever LiDAR they have (or picks tiles from a national portal),
and Hyzeer turns it into a 3D course automatically, with clear feedback when data is poor.

## User flow
1. **Course page → "Add 3D terrain"**. Show the course bbox and, if known, the national source:
   "This course is in Slovenia → download sheet 463_105 from clss.si (GKOT + DMR + POF)".
   (`hyzeer-lidar tiles --course c.json --crs EPSG:3794` gives the sheet ids.)
2. **Upload** one or more files: LAS/LAZ (required: a classified cloud *or* a DTM), optional orthophoto.
3. **Pre-check** (seconds, before queuing): read headers only (`hyzeer-lidar info`):
   CRS present? Bounds overlap the course bbox? Classes present? Point density? Size limits?
4. **Licence + attribution**: dropdown of known sources (fills attribution text), or free text. Required.
5. **Processing** (async job, 10–60 s per km²) → preview with report warnings.
6. **Publish**: maintainer approves → `data.json` + `ortho.jpg` go to CDN, course gets a 3D tab.

## Validation rules (reject early, explain clearly)
| Check | Rule | Message |
|---|---|---|
| Format | `.las/.laz/.tif/.tiff/.asc` | "Unsupported file type" |
| CRS | in file or chosen by user | "Your file has no coordinate system. Choose it (e.g. EPSG:3794)." |
| Overlap | file bounds ∩ course bbox (in file CRS) > 0 | "These files don't cover the course." |
| Coverage | ground coverage ≥ 90 % (after build) | warn < 98 %, fail < 50 % |
| Density | points / m² in bbox | warn < 2 ("trees will be rough") |
| Size | ≤ 2 GB per file, ≤ 10 files | "Crop first: `hyzeer-lidar` only needs the course area" |
| Classes | class 2 present | warn "unclassified – approximate terrain" |

## Backend sketch
```
Client ──presigned PUT──► S3/MinIO  (raw uploads, private, 7-day lifecycle)
   │
   └─POST /courses/{id}/terrain-jobs ─► API (FastAPI) ─► queue (Redis/RQ or Celery)
                                                        │
                                        worker: hyzeer-lidar build  (CPU, 2–4 GB RAM)
                                                        │
                                        outputs ─► S3 public bucket / CDN
                                        report  ─► DB (job status, warnings, counts)
```
Endpoints:
| Method | Path | Purpose |
|---|---|---|
| POST | `/courses/{id}/terrain-uploads` | returns presigned URLs for N files |
| POST | `/courses/{id}/terrain-jobs` | `{files:[...], crs?, zUnit?, attribution, licence}` → job id |
| GET | `/terrain-jobs/{job}` | status, progress, report (warnings) |
| POST | `/terrain-jobs/{job}/publish` | maintainer approves → course.terrainVersion++ |
| GET | `/courses/{id}/terrain` | `{dataUrl, orthoUrl, attribution, version}` |

DB additions: `terrain_jobs(id, course_id, user_id, status, inputs jsonb, report jsonb, created_at)`,
`course_terrain(course_id, version, data_url, ortho_url, attribution, licence, source_job, published_at)`.

Worker sketch:
```python
from hyzeer_lidar.build import build
rep = build(course_json, out_dir, pointclouds=pc, dtm=dtm, ortho=orth, crs=crs, z_unit=zu,
            attribution=attr)
upload(out_dir / "data.json"); upload(out_dir / "ortho.jpg"); save_report(rep)
```
Run the worker in a container with a CPU/RAM/time limit (e.g. 4 GB, 10 min); files are untrusted.

## Security & legal
- Treat uploads as untrusted binaries: size limits, timeouts, separate worker container, no shell-out with file names.
- Store raw uploads privately and delete after processing; publish only derived data.
- Licence must allow redistribution of derived data (CC BY, CC0, OGL, public domain are fine;
  Finland "5 p" is **not** – derived products only within your organisation).
- Always show attribution in the viewer (`meta.attribution`).

## Automatic mode (no upload)
For countries with cloud-native open data (USA EPT/COPC on AWS, NZ COG, Canada COPC, Meta canopy),
a worker can fetch just the course bbox directly – no user upload at all. See roadmap.
