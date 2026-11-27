# Sample: Disk golf igrišče Stožice (Ljubljana)

- `stozice-course.json` – real Hyzeer export (18 holes, 9 baskets, 2 dogleg flight lines, 3 mandos, inbounds area).
- The LiDAR is not included (GKOT alone is ~800 MB). Download sheet **463_105** from https://clss.si:
  GKOT (.laz), DMR (.laz), POF (.tif) → put them in `pipeline/data/`.
- The finished output is already in `viewer/public/` (data.json + ortho.jpg), so the viewer works out of the box.
