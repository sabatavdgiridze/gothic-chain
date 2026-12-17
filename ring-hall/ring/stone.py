"""Stone of the ring hall: one sexpartite bay on an annular (trapezoid) plan,
piers, arcades and walls.  Ribs, courses and bricks come from the sexpartite
vault builder (vault.geometry: Rib, Cell); only the plan is new.

Frames.  bay frame: bay centred on +x, corner piers at azimuth -+phi/2.
         pier-line frame: inner and outer pier on the +x axis.
         half-bay frame: centred on +x, pier lines at azimuth -+phi/4.
Heights are relative to the floor of the storey the module belongs to.
"""
import math
from dataclasses import dataclass
import numpy as np
from vault.geometry import Rib, Cell, Params, loft, earclip, HEX_F
from .common import MY, ngon, prism


@dataclass
class RP:
    Ri: float = 9.0          # radius of the inner pier circle
    Ro: float = 16.0         # radius of the outer pier circle
    phi_deg: float = 30.0    # angle of one sexpartite double bay
    D: float = 0.56          # thickness of every pier, rib and arch (across flats)
    nsides: int = 8          # polygon of the common section
    hs: float = 4.8          # storey height, floor to floor
    pier_h: float = 3.0      # top storey: floor to vault springing
    stilt: float = 2.2       # stilt of the wall arches
    key: float = 0.5         # keystone position between the two circles
    t_web: float = 0.20
    course: float = 0.26
    brick: float = 0.50
    vouss: float = 0.42
    drum: float = 0.40
    pitch_deg: float = 55.0  # roof pitch


def sweep(rib, theta_p, rp, s0=0.0):
    """voussoirs of a rib whose section is the pier polygon, turned so that it
    coincides with the pier (flat facing azimuth theta_p) where the rib springs"""
    n = rp.nsides
    W = np.c_[ngon(n, rp.D, theta_p, 0.97), np.zeros(n)]
    _, _, m0, n0 = rib.frame(0.0)
    a, b = W @ n0, W @ m0
    cap = earclip(np.c_[a, b])
    s1 = rib.len
    nv = max(2, round((s1 - s0) / rp.vouss))
    out = []
    for k in range(nv):
        rings = []
        for f in (k, k + 0.5, k + 1):
            P, T, m, nn = rib.frame(s0 + (s1 - s0) * f / nv)
            rings.append(P + np.outer(a, nn) + np.outer(b, m))
        V, F = loft(rings, cap)
        out.append((V, F, rib.z0 + rib.lz(s0 + (s1 - s0) * (k + 0.5) / nv)[1]))
    return out


def spandrel(A, B, ra, rb, ztop, tw):
    """wall above an arch (halves ra from A, rb from B) up to ztop"""
    e = (B - A) / np.linalg.norm(B - A)
    Lc = float(np.linalg.norm(B - A))
    pts = [(ra.lz(s)[0], ra.z0 + ra.lz(s)[1]) for s in np.linspace(ra.sig, ra.len, 14)]
    pts += [(Lc - rb.lz(s)[0], rb.z0 + rb.lz(s)[1]) for s in np.linspace(rb.len, rb.sig, 14)[1:]]
    pts += [(Lc, ztop), (0.0, ztop)]
    V, F = prism(pts, (A[0], A[1], 0), (e[0], e[1], 0), (0, 0, 1), (-e[1], e[0], 0), -tw / 2, tw / 2)
    return V, F, ztop


class Ring:
    def __init__(self, rp: RP, camber=0.0):
        self.rp = rp
        self.phi = phi = math.radians(rp.phi_deg)
        c, s = math.cos(phi / 2), math.sin(phi / 2)
        Ri, Ro, z0 = rp.Ri, rp.Ro, rp.pier_h
        Ci, Co = np.array([Ri * c, -Ri * s]), np.array([Ro * c, -Ro * s])
        Ii, Io = np.array([Ri, 0.0]), np.array([Ro, 0.0])
        K = np.array([Ri + rp.key * (Ro - Ri), 0.0])
        dist = lambda a, b: float(np.linalg.norm(b - a))
        half = (Ro - Ri) / 2
        # every half-rib runs straight in plan from its pier to the keystone and
        # reaches the same crown; the longest one is a quarter circle
        H = self.H = max(dist(Ci, K), dist(Co, K), K[0] - Ri, Ro - K[0], half)
        mk = lambda A, B, L, nm, sig=0.0, rise=H: Rib(A, B - A, L, rise, sig, z0, nm)
        self.d_i, self.d_o = mk(Ci, K, dist(Ci, K), "diagonal"), mk(Co, K, dist(Co, K), "diagonal")
        self.it_i, self.it_o = mk(Ii, K, K[0] - Ri, "intermediate"), mk(Io, K, Ro - K[0], "intermediate")
        self.tr_i, self.tr_o = mk(Ci, Co, half, "transverse"), mk(Co, Ci, half, "transverse")
        long = max((self.d_i, self.d_o, self.it_i, self.it_o, self.tr_i), key=lambda r: r.len)
        nc = max(8, round(long.len / rp.course))
        zs = [long.lz(long.len * k / nc)[1] for k in range(nc + 1)]
        zs[-1] = H
        Lwi, Lwo = dist(Ci, Ii) / 2, dist(Co, Io) / 2
        ok = [k for k in range(1, nc - 3) if zs[k] <= H - Lwo - 0.02]
        ks = min(ok, key=lambda k: abs(zs[k] - rp.stilt))
        sig = zs[ks]
        self.zs, self.ks, self.sig = zs, ks, sig
        wr = H - sig
        self.w_ic, self.w_ii = mk(Ci, Ii, Lwi, "wall", sig, wr), mk(Ii, Ci, Lwi, "wall", sig, wr)
        self.w_oc, self.w_oi = mk(Co, Io, Lwo, "wall", sig, wr), mk(Io, Co, Lwo, "wall", sig, wr)
        p = Params(t_web=rp.t_web, brick=rp.brick, camber=camber)
        # six half-cells; the other six are their mirror images
        self.cells = [Cell(self.tr_i, self.d_i, zs, p), Cell(self.tr_o, self.d_o, zs, p),
                      Cell(self.w_ic, self.d_i, zs[ks:], p), Cell(self.w_oc, self.d_o, zs[ks:], p),
                      Cell(self.w_ii, self.it_i, zs[ks:], p), Cell(self.w_oi, self.it_o, zs[ks:], p)]
        self.zwh = z0 + H + rp.t_web + 0.45          # wall head over the vault
        self.P = dict(Ci=Ci, Co=Co, Ii=Ii, Io=Io, K=K)

    # ---- bay frame
    def ribs(self):
        rp, hp, out = self.rp, self.phi / 2, []
        for rib, th, mir in [(self.d_i, -hp, 1), (self.d_o, -hp, 1), (self.it_i, 0, 0), (self.it_o, 0, 0),
                             (self.w_ic, -hp, 1), (self.w_ii, 0, 1), (self.w_oc, -hp, 1), (self.w_oi, 0, 1)]:
            for V, F, z in sweep(rib, th, rp, rib.sig):
                out.append((V, F, z))
                if mir:
                    out.append((V * MY, F, z))
        K, zt = self.P["K"], rp.pier_h + self.H
        poly = ngon(rp.nsides, 1.7 * rp.D) + K
        V, F = loft([np.c_[poly, np.full(len(poly), zt - 0.62 * rp.D)], np.c_[poly, np.full(len(poly), zt + 0.5 * rp.D)]],
                    earclip(poly))
        out.append((V, F, zt + 1))
        return out

    def webs(self):
        out = []
        for cell in self.cells:
            for b in cell.bricks(self.H):
                out += [(b.V, HEX_F, b.order), (b.V * MY, HEX_F, b.order)]
        return out

    def top_walls(self):
        P, tw, out = self.P, 0.6 * self.rp.D, []
        for A, B, ra, rb in [(P["Ci"], P["Ii"], self.w_ic, self.w_ii), (P["Co"], P["Io"], self.w_oc, self.w_oi)]:
            V, F, z = spandrel(A, B, ra, rb, self.zwh, tw)
            out += [(V, F, z), (V * MY, F, z)]
        return out

    # ---- pier-line frame
    def piers(self, h):
        rp, out = self.rp, []
        nd = max(2, round(h / rp.drum))
        for x in (rp.Ri, rp.Ro):
            poly = ngon(rp.nsides, rp.D) + (x, 0)
            cap = earclip(poly)
            for k in range(nd):
                za, zb = h * k / nd, h * (k + 1) / nd
                V, F = loft([np.c_[poly, np.full(len(poly), za)], np.c_[poly, np.full(len(poly), zb)]], cap)
                out.append((V, F, zb))
        return out

    def plinths(self):
        rp, out = self.rp, []
        for x in (rp.Ri, rp.Ro):
            for sc, za, zb in ((1.32, 0.0, 0.32), (1.16, 0.32, 0.46)):
                poly = ngon(rp.nsides, rp.D * sc) + (x, 0)
                V, F = loft([np.c_[poly, np.full(len(poly), za)], np.c_[poly, np.full(len(poly), zb)]], earclip(poly))
                out.append((V, F, zb))
        return out

    def transverse(self):
        rp, half, out = self.rp, (self.rp.Ro - self.rp.Ri) / 2, []
        for A, e in (((rp.Ri, 0), (1, 0)), ((rp.Ro, 0), (-1, 0))):
            out += sweep(Rib(A, e, half, self.H, 0, rp.pier_h, "transverse"), 0.0, rp)
        return out

    def corbels(self, zb):
        """stone corbels under the ends of a main floor beam (underside at zb)"""
        rp, p = self.rp, 0.42
        poly = [(0, 0), (p, 0), (p, -0.12), (0.14, -p), (0, -p)]
        return [prism(poly, (rp.Ri + rp.D / 2 - 0.04, 0, zb), (1, 0, 0), (0, 0, 1), (0, 1, 0), -0.17, 0.17) + (zb,),
                prism(poly, (rp.Ro - rp.D / 2 + 0.04, 0, zb), (-1, 0, 0), (0, 0, 1), (0, 1, 0), -0.17, 0.17) + (zb,)]

    # ---- half-bay frame
    def arcade(self):
        """pointed arcade of a lower storey on both circles, and the wall over it"""
        rp, q = self.rp, self.phi / 4
        Ha = rp.Ro * math.sin(q) + 0.15
        zas = rp.hs - 0.75 - Ha
        vous, wall = [], []
        for R in (rp.Ri, rp.Ro):
            A = np.array([R * math.cos(q), -R * math.sin(q)])
            B = A * (1, -1)
            ra, rb = Rib(A, B - A, R * math.sin(q), Ha, 0, zas), Rib(B, A - B, R * math.sin(q), Ha, 0, zas)
            for V, F, z in sweep(ra, -q, rp):
                vous += [(V, F, z), (V * MY, F, z)]
            wall.append(spandrel(A, B, ra, rb, rp.hs - 0.05, 0.6 * rp.D))
        return vous, wall
