"""Thrust analysis by the slicing technique (limit analysis, safe theorem).

Assumptions (Heyman): no tension, unlimited compressive strength, no sliding.
  1. Each web is cut into strips parallel to its boundary arch. A strip is a 2D arch
     whose voussoirs are the courses; it lands on the ribs.
  2. Strip reactions load the ribs. Each rib is a 2D arch in its own plane.
  3. Rib and arch reactions meet at the pier head and go down the pier.

A thrust line in a 2D arch is fixed by three numbers x = (Fx, Fz, M): the force on
joint 0 and its moment about the origin.  Across joint i the force is
R_i = F + sum of loads before i, and a point p lies on its line of action when
    f_i(p) = cross(p, R_i) - M_i = 0 .
f_i is linear in x, so "the line crosses joint i between intrados a_i and extrados b_i"
is two linear inequalities, f_i(a_i) >= 0 >= f_i(b_i).  Minimum thrust is a linear programme.
"""
import math

import numpy as np
from scipy.optimize import linprog


def poly_area_centroid(P):
    P = np.asarray(P, float)
    x, y = P[:, 0], P[:, 1]
    c = x * np.roll(y, -1) - np.roll(x, -1) * y
    A = c.sum() / 2
    if abs(A) < 1e-12:
        return 0.0, P.mean(axis=0)
    return abs(A), np.array([((x + np.roll(x, -1)) * c).sum(), ((y + np.roll(y, -1)) * c).sum()]) / (6 * A)


def solve_arch(joints, loads, fz0=None, fx=None, sense="min"):
    """joints: [(a, b)] 2D points, intrados a and extrados b, ordered left to right.
    loads[i]: [(point, force)] acting on the block between joint i and i+1.
    Returns dict with the force at joint 0, pressure points, joint forces, feasibility."""
    G, C, cum, cm = [], [], np.zeros(2), 0.0
    cums = []
    for i, (a, b) in enumerate(joints):
        if i > 0:
            for p, P in loads[i - 1]:
                cum = cum + P
                cm += p[0] * P[1] - p[1] * P[0]
        cums.append((cum.copy(), cm))
        for pt, sgn in ((a, 1.0), (b, -1.0)):
            g = np.array([-pt[1], pt[0], -1.0])
            c = pt[0] * cum[1] - pt[1] * cum[0] - cm
            G.append(sgn * g)
            C.append(sgn * c)                 # need  G x + C >= 0
    G, C = np.array(G), np.array(C)
    scale = max(1.0, np.abs(C).max())
    bx = (fx, fx) if fx is not None else (0.0, None)
    bz = (fz0, fz0) if fz0 is not None else (None, None)
    ok, x = False, None
    if fx is None:
        r = linprog([1.0 if sense == "min" else -1.0, 0, 0], A_ub=-G, b_ub=C, bounds=[bx, bz, (None, None)], method="highs")
        if r.status == 0:
            ok, x = True, r.x
    if x is None or fx is not None:
        # most central line (or, if nothing fits, the least-violating one)
        A = np.c_[-G, np.full(len(G), scale)]
        r = linprog([0, 0, 0, -1.0], A_ub=A, b_ub=C, bounds=[bx, bz, (None, None), (None, 1.0)], method="highs")
        if r.status != 0:
            return {"ok": False, "x": None}
        x, ok = r.x[:3], r.x[3] >= -1e-9
    pts, Rs, ecc = [], [], []
    for i, (a, b) in enumerate(joints):
        cum, cm = cums[i]
        R = np.array([x[0] + cum[0], x[1] + cum[1]])
        f = lambda p: p[0] * R[1] - p[1] * R[0] - (x[2] + cm)
        fa, fb = f(a), f(b)
        s = fa / (fa - fb) if abs(fa - fb) > 1e-12 else 0.5
        pts.append(np.asarray(a) + s * (np.asarray(b) - np.asarray(a)))
        Rs.append(R)
        ecc.append(s)
    return {"ok": ok, "x": x, "pts": pts, "R": Rs, "s": ecc}


def thrust_range(joints, loads, fz0=None):
    lo = solve_arch(joints, loads, fz0, sense="min")
    if not lo["ok"]:
        return None, None, lo
    hi = solve_arch(joints, loads, fz0, sense="max")
    return lo["x"][0], (hi["x"][0] if hi["ok"] else None), lo


# ------------------------------------------------------------------ strips
def _joint(q, n2, t):
    n2 = np.asarray(n2, float)
    ln = np.linalg.norm(n2)
    n2 = n2 / ln if ln > 1e-9 else np.array([0.0, 1.0])
    return np.asarray(q, float), np.asarray(q, float) + t * n2


def _blocks(joints, gamma):
    loads, W = [], 0.0
    for (a0, b0), (a1, b1) in zip(joints[:-1], joints[1:]):
        A, c = poly_area_centroid([a0, a1, b1, b0])
        loads.append([(c, np.array([0.0, -gamma * A]))])
        W += gamma * A
    return loads, W


def strip_A(v, kj):
    """half strip in the plane y = -d_j, from the ridge (crown) to the diagonal rib.  2D = (x, z)."""
    c, t, h = v.cellA, v.p.t_web, v.h
    dj = c.b[kj][0]
    J, P3 = [], []
    for k in range(c.K, kj - 1, -1):
        dk = c.b[k][0]
        u = min(1.0, (h - dj) / (h - dk))
        q, n = c.S(u, k), c.N(u, k)
        J.append(_joint((q[0], q[2]), (0.0, 1.0) if k == c.K else (n[0], n[2]), t))
    return J, lambda p: np.array([p[0], -dj, p[1]])


def strip_B(v, kj):
    """full strip in the plane x = d_j, from the diagonal rib over the ridge to the intermediate rib.  2D = (y, z)."""
    cB, cC, t, h = v.cellB, v.cellC, v.p.t_web, v.h
    kb = kj - v.k_sig
    dj = cB.b[kb][0]
    J = []
    for k in range(kb, cB.K + 1):
        u = min(1.0, (h - dj) / (h - cB.b[k][0]))
        q, n = cB.S(u, k), cB.N(u, k)
        J.append(_joint((q[1], q[2]), (0.0, 1.0) if k == cB.K else (n[1], n[2]), t))
    last = None
    for k in range(cC.K - 1, -1, -1):
        ek = cC.b[k][0]
        if ek > dj - 1e-6:
            last = k
            break
        u = (h - dj) / (h - ek)
        q, n = cC.S(u, k), cC.N(u, k)
        J.append(_joint((q[1], q[2]), (n[1], n[2]), t))
    if last is None:
        return None, None
    rib = v.inter
    l = h - dj
    z = math.sqrt(max(0.0, rib.r ** 2 - (rib.r - l) ** 2))
    n = cC.N(1.0, min(cC.K, last + 1))
    J.append(_joint((0.0, rib.z0 + z), (n[1], n[2]), t))
    # keep joints strictly ordered along the strip
    out = [J[0]]
    for j in J[1:]:
        if j[0][0] > out[-1][0][0] + 1e-4:
            out.append(j)
    return out, lambda p: np.array([dj, p[0], p[1]])


def analyse(v, rib_blocks, pier_sets=None):
    """returns a dict of thrust lines and reactions for the current vault"""
    p, h, g = v.p, v.h, v.p.gamma
    out = {"lines": [], "notes": [], "ribs": {}, "piers": {}}
    # ---------------- stations along the diagonal
    cand = [k for k in range(v.k_sig + 2, v.cellA.K - 1)
            if v.cellA.b[k][0] <= 0.9 * h and math.sqrt(max(0, v.inter.r ** 2 - (v.inter.r - (h - v.cellA.b[k][0])) ** 2)) > v.sig + 0.15]
    # keep the stations where a thrust line fits in both webs; below them the webs sit on haunch fill
    solved = {}
    for kj in cand[::2]:
        JA, toA = strip_A(v, kj)
        LA, WA = _blocks(JA, g)
        loA, hiA, solA = thrust_range(JA, LA, fz0=0.0)
        JB, toB = strip_B(v, kj)
        if JB is None:
            continue
        LB, WB = _blocks(JB, g)
        loB, hiB, solB = thrust_range(JB, LB)
        if loA is None or loB is None:
            solved = {}                                  # restart above an unsupported strip
            continue
        solved[kj] = (JA, toA, WA, loA, hiA, solA, JB, toB, WB, loB, hiB, solB)
    stations = sorted(solved)
    ds = [v.cellA.b[k][0] for k in stations]
    out["fill_z"] = float(v.cellA.zs[stations[0]]) if stations else None
    edges = [h] + [0.5 * (ds[i] + ds[i + 1]) for i in range(len(ds) - 1)] + [0.0]
    diag_loads, inter_loads, strips, table = [], [], [], []
    nrm = np.array([1.0, 1.0, 0.0]) / math.sqrt(2)       # plan normal of the diagonal plane, towards the lateral web
    resid_total = 0.0
    for i, kj in enumerate(stations):
        JA, toA, WA, HA, hiA, solA, JB, toB, WB, loB, hiB, solB = solved[kj]
        width = edges[i] - edges[i + 1]
        # Any thrust inside a strip's range is admissible (safe theorem).  The big web is taken at its
        # minimum thrust and the lateral web as close to it as its own range allows.
        HB = min(max(loB, HA), hiB if hiB is not None else loB)
        if abs(HB - loB) > 1e-9:
            solB = solve_arch(JB, _blocks(JB, g)[0], fx=HB)
        FzB = solB["x"][1]
        P = v.cellA.b[kj]
        fA = np.array([HA, 0.0, -WA]) * width
        fB = np.array([0.0, -HB, -FzB]) * width
        tot = fA + fB
        side = float(tot @ nrm)                          # part that is not in the plane of the rib
        resid_total += side
        diag_loads.append((P.copy(), tot))
        z_i = JB[-1][0][1]
        inter_loads.append((np.array([ds[i], 0.0, z_i]), np.array([0.0, 0.0, -2 * (WB - FzB) * width])))
        strips.append({"kind": "stripA", "pts": [toA(q) for q in solA["pts"]], "H": HA * width})
        strips.append({"kind": "stripB", "pts": [toB(q) for q in solB["pts"]], "H": HB * width})
        if abs(side) > 0.05:
            strips.append({"kind": "resid", "pts": [P.copy(), P + nrm * side * 0.08], "H": abs(side)})
        table.append({"d": float(ds[i]), "z": float(P[2] - p.pier_h), "w": float(width), "HA": float(HA),
                      "HBmin": float(loB), "HBmax": float(hiB if hiB is not None else loB), "HB": float(HB), "side": side})
    for s in strips:
        for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
            pts = [q * np.array([sx, sy, 1]) for q in s["pts"]]
            if s["kind"] == "stripA":
                if sx != 1:
                    continue
                pts = [q * np.array([-1, 1, 1]) for q in reversed(pts)] + pts
            out["lines"].append({"kind": s["kind"], "pts": pts, "H": s["H"], "ok": True})
    out["stations"] = table
    out["resid"] = float(resid_total)

    # ---------------- ribs and arches, each a half arch from its crown down to the tas-de-charge
    def half_arch(meta, ext_loads, crown_extra=0.0, t_top=None):
        rib, depth = meta["rib"], meta["depth"]
        t_top = p.t_web if t_top is None else t_top
        e, A = rib.e, rib.A
        Ltot = rib.L
        xi = lambda P: Ltot - ((P[0] - A[0]) * e[0] + (P[1] - A[1]) * e[1])      # distance from the crown
        scut = rib.s_of_z(v.sig)
        vs = [w for w in meta["vouss"] if w[1] > scut + 1e-6]                    # above the solid springer
        vs = vs[::-1]                                                            # crown first
        Ptop, _, m, _ = rib.frame(rib.len)
        zc = Ptop[2]
        J = [(np.array([0.0, zc - depth]), np.array([0.0, zc + t_top]))]
        loads = []
        for s0, s1, blk in vs:
            Pj, T, m, _ = rib.frame(max(s0, scut))
            a3, b3 = Pj + depth * m, Pj - t_top * m
            J.append((np.array([xi(a3), a3[2]]), np.array([xi(b3), b3[2]])))
            loads.append([(np.array([xi(blk.cen), blk.cen[2]]), np.array([0.0, -g * blk.vol]))])
        if crown_extra:
            loads[0].append((np.array([0.0, zc]), np.array([0.0, -crown_extra])))
        for P3, F3 in ext_loads:
            x2 = np.array([xi(P3), P3[2]])
            # horizontal part in the rib plane, positive away from the crown
            fh = -(F3[0] * e[0] + F3[1] * e[1])
            k = max(0, min(len(loads) - 1, next((i for i in range(len(J) - 1) if J[i][0][0] <= x2[0] <= J[i + 1][0][0] + 1e-9), len(loads) - 1)))
            loads[k].append((x2, np.array([fh, F3[2]])))
        lo, hi, sol = thrust_range(J, loads, fz0=0.0)
        to3 = lambda q: np.array([A[0] + (Ltot - q[0]) * e[0], A[1] + (Ltot - q[0]) * e[1], q[1]])
        res = {"ok": lo is not None, "Hmin": lo, "Hmax": hi}
        if sol["x"] is None:
            return res, None, None
        pts3 = [to3(q) for q in sol["pts"]]
        Rend = sol["R"][-1]                                   # force passed down, 2D (away from crown, z)
        F3 = np.array([-Rend[0] * e[0], -Rend[0] * e[1], Rend[1]])
        res["H"] = float(sol["x"][0])
        return res, pts3, (pts3[-1], F3)

    boss_w = g * v.boss.vol / 6.0
    results = {}
    md = v.rib_meta["diagonal"][0]
    results["diagonal"] = half_arch(md, diag_loads, boss_w)
    results["intermediate"] = half_arch(v.rib_meta["intermediate"][0], inter_loads, boss_w)
    results["transverse"] = half_arch(v.rib_meta["transverse"][0], [])
    results["wall1"] = half_arch(v.rib_meta["wall"][0], [])
    results["wall2"] = half_arch(v.rib_meta["wall"][1], [])
    mirrors = {"diagonal": md["mirrors"], "intermediate": [(1, 1), (-1, 1)], "transverse": md["mirrors"],
               "wall1": md["mirrors"], "wall2": md["mirrors"]}
    for name, (res, pts3, end) in results.items():
        out["ribs"][name] = {k: (None if val is None else float(val) if not isinstance(val, bool) else val) for k, val in res.items()}
        if pts3 is None:
            out["notes"].append(f"{name}: no thrust line found")
            continue
        if not res["ok"]:
            out["notes"].append(f"{name}: no thrust line fits inside the section; the closest one is drawn")
        for sx, sy in mirrors[name]:
            out["lines"].append({"kind": "rib" if name in ("diagonal", "intermediate") else "arch",
                                 "pts": [q * np.array([sx, sy, 1]) for q in pts3], "H": res.get("H", 0.0), "ok": res["ok"]})

    # ---------------- pier heads: sum what arrives, then follow the line down the pier
    z0 = p.pier_h
    below = {}                                                  # weight of the solid springers, per pier
    for b in rib_blocks:
        if b.tag == "keystone" or b.cen[2] > z0 + v.sig:
            continue
        key = (round(float(np.sign(b.cen[0])) * h, 3), round(float(min((-h, 0.0, h), key=lambda y: abs(y - b.cen[1]))), 3))
        below.setdefault(key, []).append((b.cen, g * b.vol))

    def pier_sum(x, y, contributions):
        V, Hv, mom = 0.0, np.zeros(2), np.zeros(2)
        for P3, F3 in contributions:
            if F3[2] >= 0:
                continue
            tt = (z0 - P3[2]) / F3[2]
            q = P3[:2] + tt * F3[:2]                            # where this force crosses the pier head plane
            V += -F3[2]
            Hv += F3[:2]
            mom += -F3[2] * q
        for cen, w in below.get((round(x, 3), round(y, 3)), []):
            V += w
            mom += w * cen[:2]
        return V, Hv, mom / V

    pier_sets = pier_sets or {v.p.pier: v.pier_meta}
    out["piers"] = {}
    for pname, pmeta in pier_sets.items():
      total_V = 0.0
      plist = out["piers"].setdefault(pname, [])
      for (x, y), meta in pmeta.items():
          sx, sy = (1 if x > 0 else -1), (1 if y > 0 else -1)
          cont = []
          if meta["kind"] == "corner":
              for name in ("diagonal", "transverse", "wall1"):
                  end = results[name][2]
                  if end:
                      P3, F3 = end
                      cont.append((P3 * np.array([sx, -sy, 1]), F3 * np.array([sx, -sy, 1])))
          else:
              end = results["intermediate"][2]
              if end:
                  cont.append((end[0] * np.array([sx, 1, 1]), end[1] * np.array([sx, 1, 1])))
              end = results["wall2"][2]
              if end:
                  for s in (1, -1):
                      cont.append((end[0] * np.array([sx, s, 1]), end[1] * np.array([sx, s, 1])))
          V, Hv, e0 = pier_sum(x, y, cont)
          total_V += V
          line, exit_z = [], None
          for hh in np.linspace(0, z0, 25):
              N = V + g * meta["area"] * hh
              q = (V * e0 + Hv * hh + g * meta["area"] * hh * np.array([x, y])) / N
              line.append(np.array([q[0], q[1], z0 - hh]))
              if exit_z is None and np.linalg.norm(q - np.array([x, y])) > meta["rin"]:
                  exit_z = float(z0 - hh)
          plist.append({"pier": pname, "xy": [x, y], "kind": meta["kind"], "V": float(V), "H": [float(Hv[0]), float(Hv[1])],
                               "Hmag": float(np.linalg.norm(Hv)), "exit_z": exit_z, "line": line})
    out["sumV"] = float(total_V)
    return out
