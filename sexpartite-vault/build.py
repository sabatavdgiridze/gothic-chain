#!/usr/bin/env python3
"""Generate every block of the vault and its thrust analysis, as data for the three.js viewer.

    python build.py                     # all rib sections, pier sections and camber levels
    python build.py --span 10 --pier-height 9 --web 0.30 --cambers 0 0.05 0.1
    python build.py --glb               # also write export/vault.glb for the first preset

Output goes to web/data/*.js (plain script files, so web/index.html opens without a server).
"""
import argparse
import json
import os
import time

import numpy as np

from vault import profiles as PF
from vault import statics
from vault.geometry import Params, Vault

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "web", "data")
GROUPS = ["pier", "rib", "arch", "web"]


def mm(a):
    return np.round(np.asarray(a, float) * 1000).astype(int).ravel().tolist()


def pack(blocks, hexa=False):
    blocks = sorted(blocks, key=lambda b: b.order)
    tags = sorted({b.tag for b in blocks})
    d = {"hex": hexa, "v": [], "nv": [], "order": [], "cen": [], "g": [], "tag": [], "tags": tags, "vol": []}
    if not hexa:
        d["f"], d["nf"] = [], []
    for b in blocks:
        d["v"] += mm(b.V)
        d["nv"].append(len(b.V))
        d["order"].append(round(float(b.order), 5))
        d["cen"] += mm(b.cen)
        d["g"].append(GROUPS.index(b.group))
        d["tag"].append(tags.index(b.tag))
        d["vol"].append(round(float(b.vol), 4))
        if not hexa:
            d["f"] += np.asarray(b.F).ravel().tolist()
            d["nf"].append(len(b.F))
    return d


def write(key, obj):
    with open(os.path.join(DATA, key + ".js"), "w") as fh:
        fh.write("window.VAULT=window.VAULT||{};VAULT[%s]=%s;\n" % (json.dumps(key), json.dumps(obj, separators=(",", ":"))))
    return os.path.getsize(os.path.join(DATA, key + ".js"))


def line(l):
    return {"k": l["kind"], "ok": bool(l["ok"]), "H": round(float(l["H"]), 2), "p": mm(np.array(l["pts"]))}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--span", type=float, default=12.0)
    ap.add_argument("--pier-height", type=float, default=8.0)
    ap.add_argument("--stilt", type=float, default=3.0)
    ap.add_argument("--web", type=float, default=0.25, help="web thickness, m")
    ap.add_argument("--course", type=float, default=0.28)
    ap.add_argument("--brick", type=float, default=0.56)
    ap.add_argument("--gamma", type=float, default=22.0, help="unit weight, kN/m3")
    ap.add_argument("--cambers", type=float, nargs="+", default=[0.0, 0.02, 0.04, 0.06, 0.08, 0.10])
    ap.add_argument("--glb", action="store_true")
    a = ap.parse_args()
    os.makedirs(DATA, exist_ok=True)
    base = dict(span=a.span, pier_h=a.pier_height, stilt=a.stilt, t_web=a.web, course=a.course, brick=a.brick, gamma=a.gamma)
    t0, size = time.time(), 0

    pier_sets, pier_blocks = {}, {}
    for pn in PF.PIERS:
        v = Vault(Params(pier=pn, **base))
        pier_blocks[pn] = v.pier_blocks()
        pier_sets[pn] = v.pier_meta
        size += write("piers_" + pn, pack(pier_blocks[pn]))

    rib_blocks = {}
    for rn in PF.RIBS:
        v = Vault(Params(rib=rn, **base))
        rib_blocks[rn] = v.rib_blocks()
        size += write("ribs_" + rn, pack(rib_blocks[rn]))

    for ci, cam in enumerate(a.cambers):
        v = Vault(Params(camber=cam, **base))
        webs = v.web_blocks()
        size += write("webs_%d" % ci, pack(webs, hexa=True))
        w_web = a.gamma * sum(b.vol for b in webs)
        th = {"strips": None, "ribs": {}}
        for rn in PF.RIBS:
            vv = Vault(Params(camber=cam, rib=rn, **base))
            rb = vv.rib_blocks()
            r = statics.analyse(vv, rb, pier_sets)
            if th["strips"] is None:
                th["strips"] = [line(l) for l in r["lines"] if l["kind"] in ("stripA", "stripB", "resid")]
                th["stations"] = r["stations"]
                th["resid"] = round(r["resid"], 2)
                th["fill_z"] = r["fill_z"]
            w_rib = a.gamma * sum(b.vol for b in rb)
            th["ribs"][rn] = {
                "lines": [line(l) for l in r["lines"] if l["kind"] in ("rib", "arch")],
                "res": r["ribs"], "notes": r["notes"], "w_rib": round(w_rib, 1), "w_web": round(w_web, 1),
                "piers": {pn: [{"xy": q["xy"], "kind": q["kind"], "V": round(q["V"], 1), "H": [round(q["H"][0], 1), round(q["H"][1], 1)],
                                "exit": q["exit_z"], "p": mm(np.array(q["line"]))} for q in lst] for pn, lst in r["piers"].items()},
            }
        size += write("thrust_%d" % ci, th)
        print("camber %.2f: %d bricks, web %.0f kN" % (cam, len(webs), w_web))

    v = Vault(Params(**base))
    meta = {"params": dict(base, H=round(v.H, 3), stilt=round(v.sig, 3)), "cambers": a.cambers, "regions": PF.REGIONS,
            "labels": PF.LABELS, "ribs": list(PF.RIBS), "piers": list(PF.PIERS),
            "ribSections": {k: {"pts": [[round(x, 4), round(y, 4)] for x, y in d["pts"]], "depth": d["depth"]} for k, d in PF.RIBS.items()},
            "pierSections": {k: {"pts": [[round(x, 4), round(y, 4)] for x, y in d["pts"]]} for k, d in PF.PIERS.items()}}
    size += write("meta", meta)
    print("data written: %.1f MB in %.1f s" % (size / 1e6, time.time() - t0))

    if a.glb:
        import trimesh
        os.makedirs(os.path.join(HERE, "export"), exist_ok=True)
        v = Vault(Params(camber=a.cambers[0], **base))
        scene = trimesh.Scene()
        for name, blocks, col in (("piers", v.pier_blocks(), [200, 194, 182, 255]), ("ribs", v.rib_blocks(), [160, 140, 120, 255]),
                                  ("webs", v.web_blocks(), [226, 214, 196, 255])):
            m = trimesh.util.concatenate([trimesh.Trimesh(b.V, b.F, process=False) for b in blocks])
            m.visual.face_colors = col
            scene.add_geometry(m, node_name=name)
        scene.export(os.path.join(HERE, "export", "vault.glb"))
        print("export/vault.glb written")


if __name__ == "__main__":
    main()
