# 05 – Viewer

`viewer/src/main.js` (three.js 0.160 + OrbitControls), bundled by esbuild into `viewer/public/app.js`.
`public/index.html` holds the UI and CSS. It loads `data.json` and `ortho.jpg` from the same folder.

```bash
npm run dev     # esbuild serve on :5173 with sourcemaps
npm run build   # minified public/app.js (~865 kB: three.js ≈650 kB, post-processing, viewer, game)
```
Deploy = copy `public/` anywhere static (and swap data.json/ortho.jpg per course).

## Scene
| Layer | How |
|---|---|
| Terrain | PlaneGeometry (w−1)×(h−1) segments, heights from `terrain.cm` × exaggeration; ortho texture ("Photo"), the ortho reduced to 8 flat colours in the browser (k-means + 3×3 majority filter, built on first use, "Painted") or vertex colours ("Illustrated") |
| Diorama | outline = inbounds polygon, hull around the course, rounded box, oval or none (`outlineFor`); canvas alpha mask + `alphaTest`; walls in 3 strips (grass lip, topsoil, body with horizontal strata texture mapped by world y), bottom cap, optional plinth (outline grown by the border, convex, bevelled) and blurred floor shadow; outside objects scaled to 0 |
| Trees | 6 low-poly crown models (spruce tiers, fir tiers, larch cone, round, lumpy beech, oval), one InstancedMesh each, + trunks; model picked from `kind` (or slenderness for old files). Colour styles natural / stylised / autumn / from photo; photo lightness varies the green. Bushes 2 models |
| Buildings/bridges | ExtrudeGeometry from polygons (roof + wall materials) |
| Water | ShapeGeometry at `waterLevel` |
| Course | tees (boxes facing next point), baskets (pole, tray, chains, yellow band), mandos (post + red disc), DZ rings |
| Hole lines | Ground track = Bézier curve (tee, Hyzeer flight points as control points, basket); plain holes get a turn-then-fade bow (`S.throw`: backhand RH fades left, forehand RH right, straight). Height ignores terrain: release 1.3 m above tee, apex ~40 % (`sin(π·t^0.8)`, 7 % of length × "Flight height"), lands at chain height; lifted smoothly as a whole if it would clip a hill. Selected hole also draws a ground shadow line. The Bézier track feeds "trees near line", tee direction and the camera |
| OB | translucent red ribbon along each OB/inbounds ring |
| Labels | HTML divs projected each frame |

## Interaction
Hole list → camera flies behind the tee (`selectHole`). Card: par, length, elevation (DTM), trees near
line (within crown radius + 2 m), curved, mando side. Arrow keys / n / p, Esc = overview, "Play flyover".

## Settings panel
Generated from the `UI` schema in main.js; state lives in `S` (defaults `DEF`). Sections: Diorama, Terrain,
Trees, Light & scene, Course; presets (`PRESETS`) apply on top of the defaults but keep the outline.
Changes are batched per frame (`mark` → `flush`). Non-default values are saved to localStorage per course
and to the URL hash, so "Copy link" shares the exact look. "Screenshot" saves the canvas as PNG (labels are HTML,
so not included). Slow settings (facet size, painted colours) apply on release.

## Rendering pipeline (anti-aliasing + effects)
Always rendered through an `EffectComposer` (`buildComposer`, rebuilt only when its structure changes; sliders just
update uniforms in `applyFx`):
`RenderPass` (multisampled target for MSAA 4×/8×) | `TAARenderPass` (accumulates while the camera is still) |
`SSAARenderPass` | `RenderPixelatedPass` (pixel art) → `GTAOPass` (ambient occlusion) → `UnrealBloomPass` →
`OutputPass` (tone mapping ACES/AgX/Reinhard/Cineon + sRGB) → hue/saturation → brightness/contrast → tilt-shift H+V
(miniature blur around a focus line) → vignette → FXAA | SMAA.
Terrain anti-aliasing: diorama mask at `maskRes` px/m with alpha-to-coverage on the cut edge, anisotropic filtering,
smooth/crisp magnification. Shadows: resolution, PCF soft / PCF + radius / VSM. Scene: lens FOV (overview distance
compensates), ambient light, solid / gradient / radial studio backdrop.
AO and pixel outlines need normals without the "ghost" terrain hidden by the mask: `renderNormalsMasked` draws all
opaque non-terrain meshes with the pass's override material, then the terrain with a small shader that discards outside
the mask (MeshNormalMaterial has no alphaMap).

## Play mode (`src/game.js`, `src/disc.js`)
"▶ Play a round" in the side panel turns the viewer into a disc golf game: throw from each tee, play from where
the disc lands, hole out in the chains, scorecard in the side panel, round summary at the end (personal best per
course in `localStorage['hyzeer3d-best:'+name]`, full rounds only). Starting from a selected hole wraps round.

- **Controls**: hold Space (or the button) – power oscillates 0→100→0 – release to throw. ←/→ (A/D, Shift = fine) aim,
  or click the ground. ↑/↓ release angle in 5° steps (+ hyzer, − anhyzer). 1/2/3 driver/mid/putter (auto-picked by
  distance), F backhand/forehand, V camera (behind / high / top; chase cam in flight), G guide (off/short/full),
  Esc quits. Enter/Space continues from the hole card.
- **Flight** (`disc.js`, pure, no three.js): drag ∝ v², lift ∝ (v/rated speed)^0.87 with extra lift when descending
  (glide), bank angle rolls right at high speed (turn) and left at low speed (fade); banked lift pushes sideways.
  Soft throws get more loft (putts). Fitted on flat ground: full power ≈ driver 118 m, mid 87 m, putter 55 m;
  15° hyzer bends ~15–19 m. Full-power throws get up to ±3.6° random aim error (risk/reward).
- **World**: physics in real metres; drawn at `hy(x,z) + (y − ground)` so it fits the exaggerated terrain. Trees
  use the drawn crown sizes (`placeTrees` stores `cb/ct/cr/tr`): cone for conifers, ellipsoid for broadleaf,
  porous foliage (hit chance per metre 0.34 / 0.24), solid trunk. Ground contact → skid with friction.
  Basket catches inside r 0.34 m, 0.42–1.42 m high, below 17 m/s (faster = spit out).
- **OB**: outside the Hyzeer inbounds area, inside an OB area, in water, off the diorama or the map → +1, play from
  the last in-bounds point of the flight. Max par + 6 per hole (picked up).
- The guide (predicted flight at the current power, ignores trees) and the white tick on the power bar (power that
  carries to the basket on flat ground) are the difficulty aids; guide off hides both.
- While playing, flight lines and tilt-shift are off; the viewer's hole keys are disabled.

## Gotchas
- Keep it bundled (see CLAUDE.md – import maps break in sandboxed frames on Firefox).
- Wheel zoom is custom (`stepZoom`): captured on `#scene` before OrbitControls, ≤ ~15 % per event × "Scroll zoom speed", eased; pinch-zoom still uses OrbitControls. The overview orbits around the terrain surface, not inside the hill.
- `flyTo` uses `performance.now()` for both start and frame time (rAF timestamps can be earlier → negative easing).
- Low-poly terrain (default on): coarse mesh, `S.facet` grid cells per facet (default 3 ≈ 6 m), non-indexed + `flatShading`; Illustrated colours one flat colour per facet (grass / sand low / rock on steep slopes). `hy()` samples the same triangles, so trees and baskets sit exactly on the facets.
- No inbounds polygon in the export → default outline is the hull around tees, baskets and flight paths (`S.margin`, 35 m); never drawn as OB.
- Missing ortho → `meta.ortho=false` → illustrated mode automatically; Photo and Painted buttons are disabled.

## Embedding in Hyzeer
- Web: drop `public/` into a route, fetch `data.json` per course from your API/CDN.
- Android (Capacitor/WebView): same bundle works offline; ~1.5 MB per course.
- Native later: data.json is engine-agnostic (Godot/Unity can read the same arrays).
