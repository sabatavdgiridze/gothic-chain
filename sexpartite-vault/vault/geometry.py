"""Geometry of a sexpartite rib vault, block by block.

Everything is built from three primitives:
  Rib      a circular arc in a vertical plane that springs vertically (optionally stilted)
  loft     a closed profile swept between frames, giving one voussoir or one pier drum
  Cell     a ruled web between two ribs: S(u, k) = (1-u) L(z_k) + u R(z_k) (+ camber)

Units are metres. z is up. The springing level is z = pier_h.
"""
import math
from dataclasses import dataclass, field

import numpy as np
import trimesh

from . import profiles as PF


@dataclass
class Params:
    span: float = 12.0        # side of the square double bay
    pier_h: float = 8.0       # springing height
    stilt: float = 3.0        # stilt of the wall arches (snapped to a course)
    t_web: float = 0.25       # web thickness
    course: float = 0.28      # course width measured along the diagonal rib
    brick: float = 0.56       # brick length along a course
    vouss: float = 0.36       # voussoir length along a rib
    drum: float = 0.36        # pier drum height
    camber: float = 0.0       # rise of each course / its length
    gamma: float = 22.0       # unit weight of stone, kN/m3
    rib: str = "torus"
    pier: str = "columnar"


# ------------------------------------------------------------------ ribs
class Rib:
    """Arc in the vertical plane through A with plan direction e.

    Springs vertically at A, optional vertical stilt `sig`, then a circle that
    reaches plan run L at rise H above the stilt.  r = (L^2 + H^2) / (2 L).
    """

    def __init__(self, A, e, L, H, sig=0.0, z0=0.0, name=""):
        self.A = np.array(A, float)
        e = np.array(e, float)
        self.e = e / np.linalg.norm(e)
        self.L, self.H, self.sig, self.z0, self.name = L, H, sig, z0, name
        self.r = (L * L + H * H) / (2 * L)
        self.phim = math.asin(min(1.0, H / self.r))
        self.len = sig + self.r * self.phim
        self.n = np.array([-self.e[1], self.e[0], 0.0])      # horizontal normal of the rib plane

    def lz(self, s):
        """plan run, height above springing, tangent (dl, dz) at arclength s"""
        if s <= self.sig:
            return 0.0, s, 0.0, 1.0
        ph = min(self.phim, (s - self.sig) / self.r)
        return self.r * (1 - math.cos(ph)), self.sig + self.r * math.sin(ph), math.sin(ph), math.cos(ph)

    def s_of_z(self, z):
        if z <= self.sig:
            return max(0.0, z)
        return self.sig + self.r * math.asin(min(1.0, (z - self.sig) / self.r))

    def P(self, s):
        l, z, _, _ = self.lz(s)
        return np.array([self.A[0] + l * self.e[0], self.A[1] + l * self.e[1], self.z0 + z])

    def at_z(self, z):
        return self.P(self.s_of_z(z))

    def frame(self, s):
        """point, tangent T, inward normal m (towards the room), plane normal n"""
        l, z, tl, tz = self.lz(s)
        P = np.array([self.A[0] + l * self.e[0], self.A[1] + l * self.e[1], self.z0 + z])
        T = np.array([tl * self.e[0], tl * self.e[1], tz])
        m = np.array([tz * self.e[0], tz * self.e[1], -tl])
        return P, T, m, self.n


# ------------------------------------------------------------------ meshes
def earclip(P):
    """triangulate a simple polygon given as (n,2) array; returns index triples"""
    P = np.asarray(P, float)
    n = len(P)
    area2 = sum(P[i][0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * P[i][1] for i in range(n))
    idx = list(range(n)) if area2 > 0 else list(range(n - 1, -1, -1))
    cr = lambda a, b, c: (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0])
    T, i, fail = [], 0, 0
    while len(idx) > 3:
        m = len(idx)
        a, b, c = idx[(i - 1) % m], idx[i % m], idx[(i + 1) % m]
        ok = cr(a, b, c) > 1e-12
        if ok:
            for p in idx:
                if p in (a, b, c):
                    continue
                if cr(a, b, p) > -1e-12 and cr(b, c, p) > -1e-12 and cr(c, a, p) > -1e-12:
                    ok = False
                    break
        if ok:
            T.append((a, b, c))
            idx.pop(i % m)
            fail = 0
            if i >= len(idx):
                i = 0
        else:
            i = (i + 1) % m
            fail += 1
            if fail > m:          # degenerate: fall back to a fan
                return [(idx[0], idx[k], idx[k + 1]) for k in range(1, len(idx) - 1)] + T
    T.append(tuple(idx))
    return T


def loft(rings, cap):
    """closed solid through profile rings (each (P,3)); cap = triangles of the profile"""
    V = np.vstack(rings)
    P = len(rings[0])
    F = []
    for r in range(len(rings) - 1):
        for i in range(P):
            a, b = r * P + i, r * P + (i + 1) % P
            F += [(a, b, b + P), (a, b + P, a + P)]
    off = (len(rings) - 1) * P
    F += [(t[2], t[1], t[0]) for t in cap]
    F += [(t[0] + off, t[1] + off, t[2] + off) for t in cap]
    return V, np.array(F, int)


HEX_F = np.array([(0, 2, 1), (0, 3, 2), (4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4),
                  (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)], int)


def mass_props(V, F):
    """volume and centroid from the mesh library (orientation-safe)"""
    m = trimesh.Trimesh(vertices=V, faces=F, process=False)
    vol = float(m.volume)
    if vol < 0:
        m.invert()
        vol = -vol
    return vol, np.array(m.center_mass if vol > 1e-9 else V.mean(axis=0))


class Block:
    __slots__ = ("V", "F", "group", "order", "vol", "cen", "tag", "hex")

    def __init__(self, V, F, group, order, tag="", hex=False):
        self.V, self.F, self.group, self.order, self.tag, self.hex = np.asarray(V, float), F, group, order, tag, hex
        self.vol, self.cen = mass_props(self.V, F)

    def mirrored(self, sx, sy):
        V = self.V * np.array([sx, sy, 1.0])
        F = self.F if sx * sy > 0 else self.F[:, ::-1]
        b = Block.__new__(Block)
        b.V, b.F, b.group, b.order, b.tag, b.hex = V, F, self.group, self.order, self.tag, self.hex
        b.vol, b.cen = self.vol, self.cen * np.array([sx, sy, 1.0])
        return b


# ------------------------------------------------------------------ the vault
class Vault:
    def __init__(self, p: Params):
        self.p = p
        h = p.span / 2
        self.h = h
        self.H = math.hypot(h, h)                       # crown rise: diagonals are quarter circles
        z0 = p.pier_h
        # course heights along the diagonal rib (shared by both webs that land on it)
        d0 = Rib((h, -h), (-1, 1), self.H, self.H, 0, z0, "diagonal")
        nc = max(8, round(d0.len / p.course))
        self.zs = [d0.lz(d0.len * k / nc)[1] for k in range(nc + 1)]
        self.zs[-1] = self.H
        self.k_sig = min(range(1, nc - 3), key=lambda k: abs(self.zs[k] - p.stilt))
        self.sig = self.zs[self.k_sig]                   # stilt snapped to a course
        self.diag = d0
        self.inter = Rib((h, 0), (-1, 0), h, self.H, 0, z0, "intermediate")
        self.trans = Rib((h, -h), (-1, 0), h, self.H, 0, z0, "transverse")
        self.wall1 = Rib((h, -h), (0, 1), h / 2, self.H - self.sig, self.sig, z0, "wall")
        self.wall2 = Rib((h, 0), (0, -1), h / 2, self.H - self.sig, self.sig, z0, "wall")
        ni = max(6, round((self.inter.len - self.inter.s_of_z(self.sig)) / p.course))
        s0 = self.inter.s_of_z(self.sig)
        self.zs_c = [self.inter.lz(s0 + (self.inter.len - s0) * k / ni)[1] for k in range(ni + 1)]
        self.zs_c[0], self.zs_c[-1] = self.sig, self.H
        self.cellA = Cell(self.trans, self.diag, self.zs, p)
        self.cellB = Cell(self.wall1, self.diag, self.zs[self.k_sig:], p)
        self.cellC = Cell(self.wall2, self.inter, self.zs_c, p)

    # ---- ribs and arches
    def rib_blocks(self):
        p, prof = self.p, PF.RIBS[self.p.rib]
        out, meta = [], {}
        boss_r = 0.42
        specs = [("diagonal", self.diag, 1.0, boss_r, [(1, 1), (-1, 1), (1, -1), (-1, -1)]),
                 ("intermediate", self.inter, 0.9, boss_r, [(1, 1), (-1, 1)]),
                 ("transverse", self.trans, 1.25, 0.0, [(1, 1), (-1, 1), (1, -1), (-1, -1)]),
                 ("wall", self.wall1, 0.75, 0.0, [(1, 1), (-1, 1), (1, -1), (-1, -1)]),
                 ("wall", self.wall2, 0.75, 0.0, [(1, 1), (-1, 1), (1, -1), (-1, -1)])]
        for name, rib, sc, trim, mirrors in specs:
            pts = np.array(prof["pts"]) * sc
            cap = earclip(pts)
            s_end = rib.len - trim
            n = max(3, round(s_end / p.vouss))
            ss = [s_end * k / n for k in range(n + 1)]
            scut = rib.s_of_z(self.sig)                    # a joint exactly at the top of the solid springer
            ks = min(range(1, n), key=lambda k: abs(ss[k] - scut))
            ss[ks] = scut
            vs = []
            for k in range(n):
                rings = []
                for s in (ss[k], 0.5 * (ss[k] + ss[k + 1]), ss[k + 1]):
                    P, T, m, nn = rib.frame(s)
                    rings.append(P + np.outer(pts[:, 0], nn) + np.outer(pts[:, 1], m))
                V, F = loft(rings, cap)
                zmid = rib.lz(0.5 * (ss[k] + ss[k + 1]))[1]
                b = Block(V, F, "arch" if name in ("transverse", "wall") else "rib", 1.0 + 0.98 * zmid / self.H, name)
                vs.append((ss[k], ss[k + 1], b))
                for sx, sy in mirrors:
                    out.append(b.mirrored(sx, sy))
            meta.setdefault(name, []).append({"rib": rib, "scale": sc, "depth": prof["depth"] * sc,
                                              "area": prof["area"] * sc * sc, "vouss": vs, "mirrors": mirrors})
        # keystone boss
        depth = prof["depth"]
        ang = np.linspace(0, 2 * math.pi, 20, endpoint=False)
        ring = np.c_[boss_r * 1.05 * np.cos(ang), boss_r * 1.05 * np.sin(ang)]
        zt = p.pier_h + self.H
        V, F = loft([np.c_[ring, np.full(20, zt - depth - 0.12)], np.c_[ring, np.full(20, zt + 0.04)]], earclip(ring))
        boss = Block(V, F, "rib", 2.0, "keystone")
        out.append(boss)
        self.rib_meta, self.boss = meta, boss
        return out

    # ---- piers
    def pier_blocks(self):
        p, prof = self.p, PF.PIERS[self.p.pier]
        h, out = self.h, []
        pts = np.array(prof["pts"])
        cap = earclip(pts)
        self.pier_meta = {}
        for (x, y), sc, kind in [((h, -h), 1.0, "corner"), ((h, h), 1.0, "corner"), ((-h, -h), 1.0, "corner"),
                                 ((-h, h), 1.0, "corner"), ((h, 0), 0.82, "inter"), ((-h, 0), 0.82, "inter")]:
            nd = max(4, round((p.pier_h - 0.9) / p.drum))
            levels = [(0.0, 1.28), (0.45, 1.28), (0.45, 1.0)]
            for k in range(nd + 1):
                levels.append((0.45 + (p.pier_h - 0.95) * k / nd, 1.0))
            levels += [(p.pier_h - 0.12, 1.34), (p.pier_h, 1.34)]
            # consecutive level pairs are blocks; a pair with equal z is just a change of section
            for (za, sa), (zb, sb) in zip(levels[:-1], levels[1:]):
                if zb - za < 1e-9:
                    continue
                ra = np.c_[pts * sc * sa + (x, y), np.full(len(pts), za)]
                rb = np.c_[pts * sc * sb + (x, y), np.full(len(pts), zb)]
                V, F = loft([ra, rb], cap)
                tag = "base" if zb <= 0.45 + 1e-9 else "capital" if za >= p.pier_h - 0.5 - 1e-9 else "drum"
                out.append(Block(V, F, "pier", zb / p.pier_h * 0.999, tag))
            self.pier_meta[(x, y)] = {"area": prof["area"] * sc * sc, "rin": prof["rin"] * sc, "kind": kind}
        return out

    # ---- webs
    def web_blocks(self):
        out = []
        for cell, mirrors in ((self.cellA, 4), (self.cellB, 4), (self.cellC, 4)):
            for b in cell.bricks(self.H):
                for sx, sy in [(1, 1), (-1, 1), (1, -1), (-1, -1)]:
                    out.append(b.mirrored(sx, sy))
        return out


class Cell:
    """Ruled web between a boundary arch L and a rib R, one straight course per height."""

    def __init__(self, L: Rib, R: Rib, zs, p: Params):
        self.L, self.R, self.zs, self.p = L, R, list(zs), p
        self.a = np.array([L.at_z(z) for z in zs])
        self.b = np.array([R.at_z(z) for z in zs])
        self.len = np.linalg.norm((self.b - self.a)[:, :2], axis=1)
        self.K = len(zs) - 1
        self.sign = 1.0
        if self.N(0.5, self.K)[2] < 0:
            self.sign = -1.0

    def S(self, u, k):
        q = self.a[k] + u * (self.b[k] - self.a[k])
        q[2] += self.p.camber * self.len[k] * 4 * u * (1 - u)
        return q

    def N(self, u, k):
        d = self.b[k] - self.a[k]
        Su = d + np.array([0, 0, self.p.camber * self.len[k] * 4 * (1 - 2 * u)])
        St = self.S(u, min(self.K, k + 1)) - self.S(u, max(0, k - 1))
        n = np.cross(Su, St)
        ln = np.linalg.norm(n)
        if ln < 1e-12:
            return np.array([0, 0, 1.0])
        return self.sign * n / ln

    def bricks(self, H):
        p, out = self.p, []
        for k in range(self.K):
            if min(self.len[k], self.len[k + 1]) < 0.22:      # solid tas-de-charge zone
                continue
            nb = max(1, round(0.5 * (self.len[k] + self.len[k + 1]) / p.brick))
            us = [i / nb for i in range(nb + 1)] if k % 2 == 0 else [0.0] + [(i + 0.5) / nb for i in range(nb)] + [1.0]
            for i in range(len(us) - 1):
                u0, u1 = us[i], us[i + 1]
                corners = [(u0, k), (u1, k), (u1, k + 1), (u0, k + 1)]
                intr = [self.S(u, kk) for u, kk in corners]
                extr = [q + p.t_web * self.N(u, kk) for q, (u, kk) in zip(intr, corners)]
                order = 2.0 + 0.999 * (self.zs[k + 1] / H) + 1e-4 * u0
                out.append(Block(np.array(intr + extr), HEX_F, "web", order, "brick", hex=True))
        return out
