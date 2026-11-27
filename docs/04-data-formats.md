# 04 – Data formats

## Hyzeer course export (input)
```jsonc
{
  "id": "...", "name": "Disk golf igrišče Stožice", "countryCode": "SI",
  "location": {"lat": 46.0867, "lng": 14.5314},          // ≈ tee 1, not the centre
  "tees":    [{"id", "name": "1", "location": {lat,lng}, "status": "active", "replacedById": null}],
  "baskets": [{"id", "name": "1", "location": {lat,lng}, "status": "active"}],
  "holes":   [{"id", "teeId", "basketId", "par": 3, "distanceM": 61, "distanceIsManual": false, "status"}],
  "layouts": [{"id", "name": "Main", "isPrimary": true, "holeIds": [...], "status"}],
  "flightLines": [{"id": <hole id>, "points": [{lat,lng}, ...], "status"}],   // bends between tee and basket
  "mandos":  [{"location", "pass": "right"|"left", "bearingDeg", "holeIds": [...], "dropZone": {lat,lng}|null}],
  "obAreas": [{"mode": "ob"|"inbounds", "area": [[{lat,lng}, ...]], "allHoles": true, "holeIds": [], "status"}]
}
```
Rules: keep `status == "active"`; retired items are history (`replacedById`). Several tees can share
a basket (Stožice: 18 tees, 9 baskets). `distanceM` is the straight line, flight bends not included.

## ASPRS LAS classes (input)
| Class | Meaning | Used as |
|---|---|---|
| 0/1 | never classified / unclassified | fallback vegetation |
| 2 | ground | terrain |
| 3, 4, 5 | low / medium / high vegetation | trees + bushes |
| 6 | building | buildings |
| 7, 18 | low / high noise | dropped |
| 9 | water | water polygons + level |
| 17 | bridge deck | bridges |
| 8 | reserved / model key point (CLSS) | ignored |

Point dimensions in a typical modern file (LAS 1.4, format 8 – CLSS GKOT):
`X Y Z intensity return_number number_of_returns classification scan_angle point_source_id gps_time red green blue nir` (+ extra bytes, e.g. `Deviation`).

## Slovenia CLSS products
| Product | Format | Content |
|---|---|---|
| GKOT | LAZ 1.4, fmt 8 | classified point cloud, ~16 p/m², RGB+NIR |
| DMR | LAZ | bare-earth model as 0.5 m grid points (all class 0) – pass with `-d` |
| DMP | LAZ | surface model incl. objects |
| nDMP | GeoTIFF int16, 0.5 m | height above ground in **whole metres** (too coarse for trees) |
| POF | GeoTIFF RGB, 0.16 m | orthophoto |
| POFI | GeoTIFF | infrared orthophoto |
| PAS | GeoTIFF | shaded relief |
CRS: D96/TM, EPSG:3794. Sheet id `E_N` in km, e.g. `463_105`.

## data.json (output, version 1)
```jsonc
{
  "version": 1,
  "size": [W, H],                         // metres, x east, z south
  "meta": {"crs": "EPSG:32633", "origin": [E0, N1], "cell": 1.0,
           "attribution": "...", "ortho": true, "generator": "hyzeer-lidar 0.1.0"},
  "waterLevel": 279.5,                    // m a.s.l. or null
  "terrain": {"w": 230, "h": 230, "step": 2, "min": 278.4,
              "cm": [ ... w*h ints, row-major, north row first, cm above min ... ]},
  "trees":   [[x, z, height_m, crown_radius_m, kind, colour], ...],  // kind 1 conifer / 0 broadleaf (estimate);
                                          // colour 0xRRGGBB median ortho under the crown, -1 = no photo
  "bushes":  [[x, z, height_m, colour], ...],                        // older files: 4 / 3 fields, viewer copes
  "buildings": [{"p": [[x,z],...], "h": 6.2, "g": 281.0}],  // h = height above ground, g = base a.s.l.
  "water":   [[[x,z],...], ...],
  "bridges": [{"p": [[x,z],...], "z": 286.1}],              // deck height a.s.l.
  "course": {
    "name": "...",
    "tees":    {"<id>": {"name": "1", "p": [x, z]}},
    "baskets": {"<id>": {"name": "1", "p": [x, z]}},
    "holes":   {"<id>": {"tee": "<id>", "basket": "<id>", "par": 3, "m": 61}},
    "layout":  ["<hole id>", ...],
    "flight":  {"<hole id>": [[x, z], ...]},   // Bézier control points between tee and basket
    "mandos":  [{"p": [x,z], "pass": "right", "bearing": 270, "holes": [...], "dz": [x,z]|null}],
    "ob":      [{"mode": "inbounds", "p": [[x,z], ...]}]
  }
}
```
Convert back to world: `E = E0 + x`, `N = N1 − z` in `meta.crs`.

## report.json
Counts, `class_counts`, `ground_coverage`, min/max heights, `warnings[]`, `seconds`. Show warnings to uploaders.
