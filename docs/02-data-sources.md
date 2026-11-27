# 02 – Data sources by country

Researched November 2026. Verify licences before shipping; portals change.

## Coverage vs. disc golf courses
Course counts: UDisc "Every country with a disc golf course" (March 2026), ~17,300 total.

| Country | Courses | LiDAR coverage | Terrain | Trees (classified cloud) | Licence | Fit |
|---|---|---|---|---|---|---|
| USA | 11,165 | ~98 % (3DEP, end FY2024) | 1 m | Yes | Public domain | ★★★ |
| Finland | 1,118 | Whole country | 2 m | Open 0.5 p/m² only; 5 p licensed, not republishable | CC BY 4.0 (0.5 p) | ★★☆ |
| Canada | 958 | Patchy (≈364k km² point clouds, Sept 2025) | Partial | Partial | OGL-Canada | ★☆☆ |
| Norway | 845 | National, completed 2022 | 0.5–1 m | Yes (most projects open) | Mostly open | ★★★ |
| Sweden | 838 | Whole country | 1 m | Sparse (NH 0.5–1, forest 1–2 p/m²) | CC0 | ★★☆ |
| Germany | 235 | All states DGM1 (June 2024) | 1 m | Point clouds only in some states | Varies per state | ★★☆ |
| Estonia | 225 | Whole country | 1 m | Yes, LAZ 1 km tiles | Open | ★★★ |
| Czechia | 215 | Whole country | DMR 5G | Ground only (no veg classes) | Open | ★☆☆ |
| Denmark | 202 | Whole country | 0.4 m | Yes, 4–5 p/m² | Free (registration) | ★★★ |
| Australia | 147 | Patchy (ELVIS) | Partial | Partial; QLD newest data paid | CC BY (older) | ★☆☆ |
| UK | 141 | England full (EA) – Scotland/Wales not checked | 1 m | Yes | OGL | ★★★ |
| New Zealand | 128 | >80 % | 1 m | Yes | CC BY 4.0 | ★★★ |
| Slovenia | 11 | Whole country (CLSS 2023–25) | 0.5 m | Yes, ~16 p/m², RGB+NIR | CC BY 4.0 (GURS) | ★★★ |
| Rest of world | ~1,060 | – | Copernicus 30 m | Meta/WRI 1 m canopy (AI estimate, ~2.8 m MAE) | CC BY 4.0 | fallback |

Estimated reach: **~12,400 courses (~72 %) full quality**, ~14,600 (~85 %) with rough trees,
~15,900 (~92 %) at least terrain. Most of it is the USA.

## Portals
| Country | Where |
|---|---|
| Slovenia | https://clss.si (CLSS viewer, ≤10 sheets per download). Older 2014 data: ARSO eVode |
| USA | USGS LidarExplorer / The National Map; AWS `usgs-lidar-public` (EPT/COPC) |
| Finland | NLS MapSite "Download geospatial data" |
| Estonia | geoportaal.maaamet.ee → Download elevation / 3D data |
| Sweden | Lantmäteriet Geotorget (Laserdata Nedladdning, skog / NH; Markhöjdmodell grid 1) |
| Norway | https://hoydedata.no |
| Denmark | dataforsyningen.dk (DHM/Punktsky, DHM/Terræn) |
| England | environment.data.gov.uk (National LIDAR Programme) |
| Germany | per state, e.g. geodaten.bayern.de, opengeodata.nrw.de; overview: opendem.info |
| New Zealand | data.linz.govt.nz; AWS `nz-elevation` (COG) |
| Canada | open.canada.ca CanElevation; AWS `canelevation-lidar-point-clouds` (COPC) |
| Australia | https://elevation.fsdf.org.au (ELVIS) |
| Global trees | AWS `dataforgood-fb-data/forests/v1/` (Meta/WRI canopy height) |
| Global terrain | Copernicus DEM GLO-30 (AWS `copernicus-dem-30m`) |

## Attribution strings (use with `--attribution`)
- Slovenia: "Surveying and Mapping Authority of the Republic of Slovenia (GURS), CLSS 2023–2025, CC BY 4.0"
- New Zealand: "Sourced from the LINZ Data Service and licensed by Toitū Te Whenua LINZ for re-use under CC BY 4.0"
- Estonia: "Elevation data <years>, Republic of Estonia Land and Spatial Development Board"
- England: "© Environment Agency copyright and/or database right <year>. All rights reserved." (OGL)
- Meta canopy: "Meta and World Resources Institute (WRI) – 2024. High Resolution Canopy Height Maps. Source imagery © 2016 Maxar."
