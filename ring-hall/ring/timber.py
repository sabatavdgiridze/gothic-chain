"""Timber: floors and roof, laid out after Viollet-le-Duc's Dictionnaire.

Floor (articles Plafond, Lambourde, Solive): main beams on stone corbels with
little bearing in the masonry, lambourdes fixed to the flanks of each beam,
square joists resting on the lambourdes, spaced 'tant pleins que vides',
boards of an inch and a half on top.

Roof (article Charpente): every rafter couple is a truss (chevrons portant
ferme) with collars, aisseliers and jambettes on blochets across twin wall
plates; every fifth couple is a main truss with tie beam and king post.
"""
import math
import numpy as np
from .common import bar, box, rotz, HEX_F

TB = 0.04            # boards, an inch and a half
JO = 0.16            # joist, square
BW, BH = 0.30, 0.40  # main beam


def floor_beam(rp):
    """pier-line frame: beam with its two lambourdes; top of boards at z = hs"""
    zb = rp.hs - TB - BH
    x0, x1 = rp.Ri + rp.D / 2 - 0.03, rp.Ro - rp.D / 2 + 0.03
    out = [box(x0, x1, -BW / 2, BW / 2, zb, zb + BH) + (0,)]
    zl = rp.hs - TB - JO
    for sg in (-1, 1):
        y0, y1 = sorted((sg * BW / 2, sg * (BW / 2 + 0.12)))
        out.append(box(x0 + 0.1, x1 - 0.1, y0, y1, zl - 0.16, zl) + (1,))
    return out, zb


def floor_fill(rp, phi):
    """half-bay frame: joists between two beams, and the boards over them"""
    q = phi / 4
    tq, cq = math.tan(q), math.cos(q)
    xa, xb = rp.Ri * cq, rp.Ro * cq
    zt = rp.hs - TB
    n = int((xb - xa - 0.7) / (2 * JO)) + 1
    x0 = (xa + xb) / 2 - (n - 1) * JO
    joists = []
    for j in range(n):
        x = x0 + 2 * JO * j
        ye = x * tq - (BW / 2) / cq + 0.02
        joists.append(box(x - JO / 2, x + JO / 2, -ye, ye, zt - JO, zt) + (x,))
    boards = []
    ymax = rp.Ro * math.sin(q)
    nb = round(ymax / 0.23)
    w = ymax / nb
    xs = lambda y: max(xa, abs(y) / tq)
    for k in range(-nb, nb):
        y0, y1 = k * w, (k + 1) * w
        g = 0.006
        V = np.array([(xs(y0), y0 + g, zt), (xb, y0 + g, zt), (xb, y1 - g, zt), (xs(y1), y1 - g, zt),
                      (xs(y0), y0 + g, zt + TB), (xb, y0 + g, zt + TB), (xb, y1 - g, zt + TB), (xs(y1), y1 - g, zt + TB)])
        boards.append((V, HEX_F, abs(k + 0.5)))
    return joists, boards


def couple(ri, ro, xa, hR, main):
    """one rafter couple in the plane y = 0; feet at radii ri and ro, apex above xa"""
    zf = 0.30
    Fi, Fo, Ap = np.array([ri, 0, zf]), np.array([ro, 0, zf]), np.array([xa, 0, zf + hR])
    on = lambda F, t: F + t * (Ap - F)
    out = [bar(Fi + (-0.12, 0, -0.1), Ap, 0.14, 0.18) + (1,), bar(Fo + (0.12, 0, -0.1), Ap, 0.14, 0.18) + (1,)]
    for t, b, h in ((0.45, 0.12, 0.16), (0.75, 0.11, 0.14)):
        out.append(bar(on(Fi, t), on(Fo, t), b, h) + (2,))
    c0, c1 = on(Fi, 0.45), on(Fo, 0.45)
    for F, ca, cb in ((Fi, c0, c1), (Fo, c1, c0)):
        out.append(bar(on(F, 0.22), ca + 0.3 * (cb - ca), 0.10, 0.12) + (3,))       # aisselier
        dx = 0.72 * (1 if F is Fi else -1)
        top = on(F, abs(dx) / abs(Ap[0] - F[0]))
        out.append(bar((F[0] + dx, 0, 0.30), top, 0.11, 0.11) + (0.5,))               # jambette
        if not main:
            out.append(bar((F[0] - 0.3 * np.sign(dx), 0, 0.22), (F[0] + 0.9 * np.sign(dx), 0, 0.22), 0.14, 0.16) + (0.2,))
    if main:
        out.append(bar((ri - 0.45, 0, 0.26), (ro + 0.45, 0, 0.26), 0.20, 0.24) + (0.1,))  # entrait
        out.append(bar((xa, 0, 0.38), (xa, 0, zf + hR - 0.05), 0.18, 0.18) + (0.6,))      # poincon
    return out


def roof(rp, phi):
    """main truss (pier-line frame) and the half bay between two of them (half-bay frame)"""
    q = phi / 4
    cq = math.cos(q)
    xm = (rp.Ri + rp.Ro) / 2
    hR = (rp.Ro - rp.Ri) / 2 * math.tan(math.radians(rp.pitch_deg))
    main = couple(rp.Ri, rp.Ro, xm, hR, True)
    half = []
    for R in (rp.Ri, rp.Ro):                      # twin wall plates
        for o in (-0.15, 0.15):
            x = R * cq + o
            half.append(bar((x, -x * math.tan(q), 0.07), (x, x * math.tan(q), 0.07), 0.14, 0.14, (1, 0, 0)) + (0,))
    for i in range(4):                            # four common couples between two main trusses
        th = (-0.6 + 0.4 * i) * q
        for V, F, o in couple(rp.Ri * cq / math.cos(th), rp.Ro * cq / math.cos(th), xm * cq / math.cos(th), hR, False):
            half.append((rotz(V, th), F, o))
    x, ys = xm * cq, xm * math.sin(q)
    zs = 0.30 + 0.75 * hR - 0.15
    half.append(bar((x, -ys, 0.30 + hR - 0.16), (x, ys, 0.30 + hR - 0.16), 0.12, 0.16, (1, 0, 0)) + (4,))   # faitage
    half.append(bar((x, -ys, zs), (x, ys, zs), 0.12, 0.14, (1, 0, 0)) + (2.5,))                              # sous-faite
    for sg in (-1, 1):                            # liens from the king posts
        half.append(bar((x, sg * ys, zs - 0.95), (x, sg * (ys - 0.95), zs), 0.10, 0.10, (1, 0, 0)) + (2.6,))
    return main, half, 0.30 + hR
