"""Cross-sections for ribs and piers.

Rib profiles are polygons in (x, y): x across the rib, y = depth below the web line.
Pier profiles are star-shaped polygons around the pier axis.
The regional names are stylised, simplified type-forms, not surveys of any one building.
"""
import math

import numpy as np


def _mirror(right):
    """right half listed from the top edge downwards -> full closed polygon"""
    left = [(-x, y) for x, y in reversed(right) if x > 1e-9]
    return right + left


def _area(P):
    P = np.asarray(P)
    x, y = P[:, 0], P[:, 1]
    return 0.5 * abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))


def _arc(cx, cy, r, t0, t1, n):
    return [(cx + r * math.cos(t), cy + r * math.sin(t)) for t in np.linspace(t0, t1, n)]


def _hollow(x0, y0, x1, y1, n=6):
    """concave quarter-ellipse from (x0,y0) down and in to (x1,y1)"""
    return [(x0 - (x0 - x1) * math.sin(t), y1 - (y1 - y0) * math.cos(t)) for t in np.linspace(0, math.pi / 2, n)]


def rib_torus():
    w, cy, r = 0.15, 0.30, 0.16
    t1 = math.asin((cy - math.sqrt(r * r - w * w) - cy) / r)
    return _mirror([(w, 0.0)] + _arc(0, cy, r, t1, math.pi / 2, 9))


def rib_roll_fillet():
    cy, r, f = 0.30, 0.12, 0.025
    ta = -math.acos(0.07 / r)
    tb = math.acos(f / r)
    return _mirror([(0.17, 0.0)] + _hollow(0.17, 0.08, 0.07, 0.2025) + _arc(0, cy, r, ta, tb, 9)[1:])


def rib_pear():
    bulb = [(0.085, 0.21), (0.10, 0.26), (0.098, 0.30), (0.08, 0.35), (0.05, 0.40), (0.015, 0.44)]
    return _mirror([(0.14, 0.0)] + _hollow(0.14, 0.07, 0.06, 0.17) + bulb)


def rib_chamfer():
    return _mirror([(0.15, 0.0), (0.15, 0.25), (0.06, 0.34)])


def rib_hollow():
    return _mirror([(0.11, 0.0)] + _hollow(0.11, 0.22, 0.03, 0.36))


def _polar(prims, n=96):
    """outline of a union of primitives that all contain or touch the axis region"""
    pts = []
    for th in np.linspace(0, 2 * math.pi, n, endpoint=False):
        r = 0.0
        for pr in prims:
            if pr[0] == "disc":                       # ("disc", d, phi, radius)
                _, d, phi, rad = pr
                s = d * math.sin(th - phi)
                if abs(s) <= rad:
                    r = max(r, d * math.cos(th - phi) + math.sqrt(rad * rad - s * s))
            else:                                     # ("ngon", sides, apothem, rotation)
                _, sides, ap, rot = pr
                best = 1e9
                for k in range(sides):
                    c = math.cos(th - rot - 2 * math.pi * k / sides)
                    if c > 1e-9:
                        best = min(best, ap / c)
                r = max(r, best)
        pts.append((r * math.cos(th), r * math.sin(th)))
    return pts


def _shafts(d, spec):
    return [("disc", d, math.radians(a), r) for a, r in spec]


PIER_DEFS = {
    "columnar": [("disc", 0.0, 0.0, 0.62)],
    "clustered": [("disc", 0.0, 0.0, 0.50)] + _shafts(0.50, [(a, 0.12) for a in range(0, 360, 45)]),
    "bundle": [("disc", 0.0, 0.0, 0.52)] + _shafts(0.52, [(a, 0.17) for a in (0, 90, 180, 270)]
                                                    + [(a + s, 0.10) for a in (0, 90, 180, 270) for s in (30, 60)]),
    "cruciform": [("ngon", 4, 0.44, 0.0)] + _shafts(0.44, [(a, 0.20) for a in (0, 90, 180, 270)]),
    "octagonal": [("ngon", 8, 0.58, math.pi / 8)],
}

RIB_DEFS = {"torus": rib_torus, "roll_fillet": rib_roll_fillet, "pear": rib_pear,
            "chamfer": rib_chamfer, "hollow": rib_hollow}

RIBS, PIERS = {}, {}
for _k, _f in RIB_DEFS.items():
    _p = _f()
    RIBS[_k] = {"pts": _p, "depth": max(y for _, y in _p), "area": _area(_p)}
for _k, _d in PIER_DEFS.items():
    _p = _polar(_d)
    PIERS[_k] = {"pts": _p, "area": _area(_p), "rin": min(math.hypot(x, y) for x, y in _p)}

LABELS = {
    "ribs": {"torus": "Torus roll on a stem", "roll_fillet": "Roll with fillet and hollows",
             "pear": "Pear-shaped (Birnstab)", "chamfer": "Plain chamfered", "hollow": "Slender hollow chamfer"},
    "piers": {"columnar": "Columnar drum", "clustered": "Core with eight shafts",
              "bundle": "Bundle pier, twelve shafts", "cruciform": "Cruciform with half-columns",
              "octagonal": "Octagonal"},
}

REGIONS = [
    {"id": "idf", "name": "Île-de-France, Early Gothic", "rib": "torus", "pier": "columnar"},
    {"id": "eng", "name": "England, Early English", "rib": "roll_fillet", "pier": "clustered"},
    {"id": "rhn", "name": "Rhineland, High Gothic", "rib": "pear", "pier": "bundle"},
    {"id": "bur", "name": "Burgundy, Cistercian", "rib": "chamfer", "pier": "cruciform"},
    {"id": "cat", "name": "Catalonia, Southern Gothic", "rib": "hollow", "pier": "octagonal"},
]
