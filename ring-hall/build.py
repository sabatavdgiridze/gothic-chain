"""Generate the block data for the ring-hall viewer (web/data/*.js)."""
import argparse, json, math, os, time
import numpy as np
from ring.stone import RP, Ring
from ring import timber, stair

SECTIONS = (6, 8, 12)


def pack(parts):
    parts = sorted(parts, key=lambda p: p[2])
    v, idx, bv, bi = [], [], [], []
    for V, F, *_ in parts:
        off = len(v) // 3
        v += np.rint(np.asarray(V) * 1000).astype(int).ravel().tolist()
        idx += (np.asarray(F) + off).ravel().tolist()
        bv.append(len(v) // 3)
        bi.append(len(idx))
    return {"v": v, "i": idx, "bv": bv, "bi": bi}


def write(out, key, obj):
    with open(os.path.join(out, key + ".js"), "w") as f:
        f.write('window.RING=window.RING||{};RING["%s"]=%s;' % (key, json.dumps(obj, separators=(",", ":"))))


def main():
    ap = argparse.ArgumentParser()
    for k, v in RP().__dict__.items():
        if k != "nsides":
            ap.add_argument("--" + k.replace("_", "-"), type=type(v), default=v)
    ap.add_argument("--cambers", type=float, nargs="+", default=[0.0, 0.04, 0.08])
    a = ap.parse_args()
    cambers = a.cambers
    kw = {k: getattr(a, k) for k in RP().__dict__ if k != "nsides"}
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web", "data")
    os.makedirs(out, exist_ok=True)
    t0, counts = time.time(), {}
    for n in SECTIONS:
        rp = RP(nsides=n, **kw)
        R = Ring(rp)
        beam, zb = timber.floor_beam(rp)
        vous, wall = R.arcade()
        g = {"plinth": R.plinths(), "pier": R.piers(rp.hs), "pier_top": R.piers(rp.pier_h + R.sig),
             "trans": R.transverse(), "ribs": R.ribs(), "arcade": vous, "corbel": R.corbels(zb)}
        write(out, "stone_%d" % n, {k: pack(v) for k, v in g.items()})
        counts["stone_%d" % n] = {k: len(v) for k, v in g.items()}
    rp = RP(**kw)
    R = Ring(rp)
    for i, c in enumerate(cambers):
        w = Ring(rp, c).webs()
        write(out, "webs_%d" % i, {"webs": pack(w)})
        counts["webs"] = len(w)
    joists, boards = timber.floor_fill(rp, R.phi)
    truss, half, roof_h = timber.roof(rp, R.phi)
    S, top, seg, cap, sinfo = stair.stair(rp)
    g = {"top_wall": R.top_walls(), "arc_wall": R.arcade()[1], "beam": beam, "joists": joists, "boards": boards,
         "truss": truss, "roof_half": half}
    for nm, d in (("stair", S), ("stair_top", top), ("pylon", seg), ("pylon_cap", cap)):
        for m, parts in d.items():
            if parts:
                g[nm + "_" + m] = parts
    write(out, "fixed", {k: pack(v) for k, v in g.items()})
    counts["fixed"] = {k: len(v) for k, v in g.items()}
    meta = {"params": rp.__dict__, "H": R.H, "sig": R.sig, "zwh": R.zwh, "roof_h": roof_h, "sections": SECTIONS,
            "cambers": cambers, "stair": sinfo, "counts": counts, "courses": len(R.zs) - 1}
    write(out, "meta", meta)
    size = sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out))
    print(json.dumps(counts))
    print("H %.2f sig %.2f zwh %.2f roof %.2f | %.1f MB in %.1f s" % (R.H, R.sig, R.zwh, roof_h, size / 1e6, time.time() - t0))


if __name__ == "__main__":
    main()
