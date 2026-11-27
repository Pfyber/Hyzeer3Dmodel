"""Load a Hyzeer course export (JSON) into a small, typed structure.

Only *active* items are kept (status == "active" or no status field). The export
format is documented in docs/04-data-formats.md.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

LatLng = tuple[float, float]  # (lat, lng)


def _active(items):
    return [x for x in items or [] if x.get("status", "active") == "active"]


def _ll(loc) -> LatLng:
    return (float(loc["lat"]), float(loc["lng"]))


@dataclass
class Course:
    name: str
    tees: dict[str, dict]            # id -> {"name", "ll"}
    baskets: dict[str, dict]         # id -> {"name", "ll"}
    holes: dict[str, dict]           # id -> {"tee", "basket", "par", "m"}
    layout: list[str]                # ordered hole ids of the primary layout
    flight: dict[str, list[LatLng]]  # hole id -> bend points between tee and basket
    mandos: list[dict] = field(default_factory=list)
    ob: list[dict] = field(default_factory=list)  # {"mode": "ob"|"inbounds", "ring": [LatLng]}
    location: LatLng | None = None

    def all_points(self) -> list[LatLng]:
        pts = [t["ll"] for t in self.tees.values()] + [b["ll"] for b in self.baskets.values()]
        for f in self.flight.values():
            pts += f
        for m in self.mandos:
            pts.append(m["ll"])
            if m.get("dz"):
                pts.append(m["dz"])
        for a in self.ob:
            pts += a["ring"]
        if not pts and self.location:
            pts.append(self.location)
        return pts

    def inbounds(self) -> list[LatLng] | None:
        for a in self.ob:
            if a["mode"] == "inbounds":
                return a["ring"]
        return None


def load_course(path: str | Path) -> Course:
    d = json.loads(Path(path).read_text(encoding="utf-8"))
    tees = {t["id"]: {"name": str(t.get("name", "")), "ll": _ll(t["location"])} for t in _active(d.get("tees"))}
    baskets = {b["id"]: {"name": str(b.get("name", "")), "ll": _ll(b["location"])} for b in _active(d.get("baskets"))}
    holes = {
        h["id"]: {"tee": h["teeId"], "basket": h["basketId"], "par": h.get("par") or 3, "m": h.get("distanceM")}
        for h in _active(d.get("holes"))
        if h.get("teeId") in tees and h.get("basketId") in baskets
    }
    layouts = _active(d.get("layouts"))
    primary = next((l for l in layouts if l.get("isPrimary")), layouts[0] if layouts else None)
    layout = [h for h in (primary["holeIds"] if primary else list(holes)) if h in holes]
    flight = {f["id"]: [_ll(p) for p in f.get("points", [])] for f in _active(d.get("flightLines")) if f["id"] in holes}
    mandos = [
        {
            "ll": _ll(m["location"]),
            "pass": m.get("pass", "right"),
            "bearing": float(m.get("bearingDeg") or 0),
            "holes": m.get("holeIds", []),
            "dz": _ll(m["dropZone"]) if m.get("dropZone") else None,
        }
        for m in _active(d.get("mandos"))
    ]
    ob = []
    for a in _active(d.get("obAreas")):
        rings = a.get("area") or []
        if rings and len(rings[0]) >= 3:
            ob.append({"mode": a.get("mode", "ob"), "ring": [_ll(p) for p in rings[0]]})
    loc = _ll(d["location"]) if d.get("location") else None
    return Course(d.get("name", "Course"), tees, baskets, holes, layout, flight, mandos, ob, loc)
