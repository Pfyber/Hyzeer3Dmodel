# 07 – Roadmap

## Data
- [ ] **Download adapters**: given a course bbox, fetch tiles automatically
  - USA: USGS 3DEP EPT/COPC on AWS (`usgs-lidar-public`) – stream only the bbox (PDAL readers.ept / copc)
  - New Zealand: `nz-elevation` COG on AWS (DEM + DSM → CHM)
  - Canada: CanElevation COPC on AWS
  - Global fallback: Copernicus DEM 30 m + Meta/WRI canopy height COGs
  - Slovenia: CLSS sheet ids are known (`tiles` command); check if bulk/API download exists
- [ ] Coverage checker: run over all Hyzeer courses → "3D available" flag per course.

## Quality
- [ ] Crown segmentation (marker-controlled watershed on CHM) → real crown outlines and radius.
- [x] Tree type: conifer vs broadleaf from apex sharpness (`classify_trees`). Next: add NIR / point-cloud return stats to sharpen it.
- [ ] Paths & fairways from LiDAR **intensity** + ortho (gravel/asphalt vs grass).
- [ ] Use **NIR** (CLSS GKOT has it) for grass/tree/bare maps in the illustrated style.
- [ ] Multiple returns → canopy density → "how catchy is this tree" for disc golf.

## Product
- [x] Play mode: disc golf game on the LiDAR course (docs/05). Next: wind, more discs / flight numbers, multiplayer
  hot-seat, mandos in play, ghost of your best round, touch-drag throwing.
- [ ] Hole flyover video export (MediaRecorder on the canvas).
- [ ] Throw overlay: show a player's GPS throws from Hyzeer on the 3D course.
- [ ] Elevation profile per hole (tee → basket along flight line).
- [ ] Watercolor style matching the 2D course map builder (instanced sprite trees).
- [ ] Cosmetic packs: seasonal tree colours, night mode – fits the cosmetic-only monetisation.

## Engineering
- [ ] FastAPI job service + worker container (docs/06).
- [ ] data.json v2: binary terrain (Uint16 PNG or .bin) to halve size; LOD for large courses.
- [ ] Multi-sheet courses: already supported (globs) – add tests with 2+ tiles across a seam.
