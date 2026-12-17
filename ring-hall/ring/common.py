"""Small mesh helpers shared by the stone, timber and stair generators."""
import math
import numpy as np
from vault.geometry import loft, earclip, HEX_F

MY = np.array([1.0, -1.0, 1.0])          # mirror in the bay's radial axis


def rotz(V, th):
    c, s = math.cos(th), math.sin(th)
    return np.asarray(V, float) @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1.0]])


def ngon(n, D, theta=0.0, scale=1.0):
    """regular n-gon, D across the flats, one flat facing azimuth theta"""
    rc = scale * D / (2 * math.cos(math.pi / n))
    a = theta + math.pi / n + 2 * math.pi * np.arange(n) / n
    return np.c_[rc * np.cos(a), rc * np.sin(a)]


def box(x0, x1, y0, y1, z0, z1):
    V = np.array([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                  (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], float)
    return V, HEX_F


def bar(p0, p1, b, h, w=(0, 1, 0)):
    """timber member from p0 to p1, b wide along w, h deep across it"""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    d = (p1 - p0) / np.linalg.norm(p1 - p0)
    w = np.array(w, float)
    w = w - (w @ d) * d
    w /= np.linalg.norm(w)
    u = np.cross(d, w)
    c = [(-b / 2) * w - (h / 2) * u, (b / 2) * w - (h / 2) * u, (b / 2) * w + (h / 2) * u, (-b / 2) * w + (h / 2) * u]
    return np.array([p0 + k for k in c] + [p1 + k for k in c]), HEX_F


def prism(poly, origin, ea, eb, en, t0, t1):
    """polygon (a,b) in the plane (ea,eb) through origin, extruded along en from t0 to t1"""
    poly = np.asarray(poly, float)
    o, ea, eb, en = (np.array(v, float) for v in (origin, ea, eb, en))
    base = o + np.outer(poly[:, 0], ea) + np.outer(poly[:, 1], eb)
    return loft([base + t0 * en, base + t1 * en], earclip(poly))
