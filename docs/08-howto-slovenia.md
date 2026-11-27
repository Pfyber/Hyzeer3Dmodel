# 08 – How-to: a Slovenian course, step by step

1. Export the course from Hyzeer as JSON (same shape as `sample/stozice-course.json`).
2. Find the sheets:
   ```bash
   hyzeer-lidar tiles --course my-course.json --crs EPSG:3794
   # -> "tiles": ["463_105"]
   ```
3. Open https://clss.si, find each sheet, download:
   - **GKOT** (classified point cloud, .laz) – trees, buildings, water, bridges. Large (~800 MB/sheet).
   - **DMR** (.laz) – terrain. Small (~4 MB).
   - **POF** (.tif) – aerial photo (~80 MB). Optional.
   Up to 10 sheets per download.
4. Check them:
   ```bash
   hyzeer-lidar info data/*.laz data/*.tif
   ```
   Expect CRS EPSG:3794 and classes 2, 3, 4, 5, 6, 9, 17 in GKOT.
5. Build:
   ```bash
   hyzeer-lidar build --course my-course.json \
     -p "data/GKOT_*.laz" -d "data/DMR_*.laz" -o "data/POF_*.tif" \
     --attribution "Terrain, trees, aerial photo: GURS, CLSS 2023–2025 (CC BY 4.0). Course: Hyzeer." \
     --out ../viewer/public
   ```
6. `cd ../viewer && npm run dev` and open http://localhost:5173.

Tips: the pipeline only reads points inside the course box, so you never need to crop by hand.
If a course straddles two sheets, pass both (globs work). Older ARSO 2014 data (eVode) also works
as `-d` (ASCII grid / txt → convert to .asc or GeoTIFF, CRS EPSG:3794).
