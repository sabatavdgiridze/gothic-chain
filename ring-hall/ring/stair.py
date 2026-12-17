"""Dog-leg stair at one end of the arc, in a modernist Art Deco manner:
folded-plate flights (a zig-zag in section), stepped parapets with brass
caps, and two set-back pylons.  World frame: the end pier line of the ring is
the +x axis, the stair stands on the y < 0 side of it.
One module climbs one storey; materials: c concrete, m metal panel, g brass."""
import numpy as np
from vault.geometry import loft, earclip
from .common import box, bar


def stair(rp):
    D, hs = rp.D, rp.hs
    g, wf, well = D / 2 + 0.04, 1.35, 0.30
    Ws = 2 * wf + well
    xa, xb = rp.Ri - D / 2 - 0.05, rp.Ro + D / 2 + 0.05
    nr = 2 * round(hs / 2 / 0.172)
    rise, go, tp = hs / nr, 0.29, 0.08
    nt = nr // 2 - 1
    Ll = (xb - xa - nt * go) / 2
    yF0, yF1, yN0, yN1 = -g - Ws, -g - Ws + wf, -g - wf, -g
    S = {"c": [], "m": [], "g": []}

    def panel(x0, x1, y, z0, z1, along_x=True, o=0, cap=True):
        x0, x1 = sorted((x0, x1))
        if along_x:
            S["m"].append(box(x0, x1, y - 0.025, y + 0.025, z0, z1) + (o,))
            if cap:
                S["g"].append(box(x0 - 0.01, x1 + 0.01, y - 0.05, y + 0.05, z1, z1 + 0.04) + (o,))
        else:                                    # runs along y between x0 = y0 and x1 = y1 at x = y
            S["m"].append(box(y - 0.025, y + 0.025, x0, x1, z0, z1) + (o,))
            S["g"].append(box(y - 0.05, y + 0.05, x0 - 0.01, x1 + 0.01, z1, z1 + 0.04) + (o,))

    def crest(x, y0, y1, z, o):                  # stepped ziggurat crest on an end parapet
        ym, w = (y0 + y1) / 2, (y1 - y0)
        for i, f in enumerate((0.6, 0.36, 0.16)):
            S["m"].append(box(x - 0.025, x + 0.025, ym - f * w / 2, ym + f * w / 2, z + 0.04 + 0.13 * i, z + 0.17 + 0.13 * i) + (o,))
        S["g"].append(box(x - 0.05, x + 0.05, ym - 0.08 * w, ym + 0.08 * w, z + 0.43, z + 0.47) + (o,))

    def flight(xs, zs, d, y0, y1, o0):
        for i in range(nt + 1):
            x, z = xs + d * i * go, zs + i * rise
            if i < nt:
                P = [(0, -tp), (tp, -tp), (tp, rise - tp), (go, rise - tp), (go, rise), (0, rise)]
            else:
                P = [(0, -tp), (tp, -tp), (tp, rise), (0, rise)]
            P = np.array(P)
            ring = lambda y: np.c_[x + d * P[:, 0], np.full(len(P), y), z + P[:, 1]]
            V, F = loft([ring(y0), ring(y1)], earclip(P))
            S["c"].append((V, F, o0 + z))
            if i < nt:                           # stepped panels clear of the step ends
                for y in (y0 - 0.032, y1 + 0.032):
                    panel(x, x + d * go, y, z + rise - 0.26, z + rise + 0.95, True, o0 + z, False)
        for y in (y0 - 0.032, y1 + 0.032):       # one straight brass rail over the saw-tooth of panels
            S["g"].append(bar((xs - d * 0.05, y, zs + rise + 0.975 - 0.05 * rise / go), (xs + d * nt * go, y, zs + (nt + 1) * rise + 0.975),
                              0.07, 0.05) + (o0 + zs + hs / 2,))

    flight(xa + Ll, 0.0, 1, yF0, yF1, 0)                       # up, away from the centre
    S["c"].append(box(xb - Ll, xb, yF0, yN1, hs / 2 - 0.16, hs / 2) + (hs / 2,))
    panel(yF0, yN1, xb - 0.025, hs / 2, hs / 2 + 1.0, False, hs / 2)
    crest(xb - 0.025, yF0, yN1, hs / 2 + 1.0, hs / 2)
    panel(xb - Ll, xb, yF0 + 0.025, hs / 2, hs / 2 + 1.0, True, hs / 2)
    panel(xb - Ll, xb, yN1 - 0.025, hs / 2, hs / 2 + 1.0, True, hs / 2)
    flight(xb - Ll, hs / 2, -1, yN0, yN1, 0.01)                # back, towards the centre
    S["c"].append(box(xa, xa + Ll, yF0, 0.0, hs - 0.16, hs - 0.002) + (hs,))
    panel(yF0, -g, xa + 0.025, hs, hs + 1.0, False, hs)
    crest(xa + 0.025, yF0, -g, hs + 1.0, hs)
    panel(xa, xa + Ll, yF0 + 0.025, hs, hs + 1.0, True, hs)

    # closing parapet for the far lane at the top landing (placed at the top floor level)
    top = {"c": [], "m": [], "g": []}
    top["m"].append(box(xa + Ll - 0.05, xa + Ll, yF0, yF1 + well, 0, 1.0) + (0,))
    top["g"].append(box(xa + Ll - 0.075, xa + Ll + 0.025, yF0, yF1 + well, 1.0, 1.04) + (0,))

    # pylons: a storey segment and the set-back cap
    seg = {"c": [], "m": [], "g": []}
    cap = {"c": [], "m": [], "g": []}
    for xc in (xa + D / 2, xb - D / 2):
        yc = yF0 - D / 2 + 0.04
        seg["c"].append(box(xc - D / 2, xc + D / 2, yc - D / 2, yc + D / 2, 0, hs) + (0,))
        seg["c"].append(box(xc - 0.1, xc + 0.1, yc - D / 2 - 0.08, yc - D / 2, 0, hs) + (0,))
        for z in (hs / 2, hs):
            seg["g"].append(box(xc - D / 2 - 0.03, xc + D / 2 + 0.03, yc - D / 2 - 0.11, yc + D / 2 + 0.03, z - 0.05, z) + (z,))
        z = 0.0
        for f, h in ((1.0, 1.5), (0.76, 0.55), (0.52, 0.55), (0.28, 0.7)):
            cap["c"].append(box(xc - f * D / 2, xc + f * D / 2, yc - f * D / 2, yc + f * D / 2, z, z + h) + (z,))
            cap["g"].append(box(xc - f * D / 2 - 0.02, xc + f * D / 2 + 0.02, yc - f * D / 2 - 0.02, yc + f * D / 2 + 0.02,
                                z + h - 0.04, z + h) + (z,))
            z += h
        cap["g"].append(box(xc - 0.035, xc + 0.035, yc - 0.035, yc + 0.035, z, z + 0.6) + (z,))
    info = dict(risers=nr, rise=rise, going=go, landing=Ll, width=wf, y_far=yF0)
    return S, top, seg, cap, info
