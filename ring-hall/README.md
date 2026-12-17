# Ring hall builder

A Gothic hall on a circular plan: sexpartite rib vaults on annular bays, timber floors, a trussed-rafter roof and an Art Deco stair at one end. Python generates every block; a three.js page places them.

## Run it

Open `web/index.html`. The data is already built.

    pip install -r requirements.txt
    python build.py                                  # default hall
    python build.py --Ri 7 --Ro 13 --phi-deg 22.5    # other radii and bay angle
    python build.py --hs 4.4 --D 0.48 --pitch-deg 60 --cambers 0 0.05 0.1

## Layout

| Path | Contents |
| --- | --- |
| `vault/geometry.py` | The sexpartite vault builder, unchanged: `Rib`, `Cell`, `loft`. |
| `ring/stone.py` | The annular bay, piers, arcades and walls. |
| `ring/timber.py` | Floors and roof. |
| `ring/stair.py` | The stair and its pylons. |
| `build.py` | Writes `web/data/*.js`. |
| `web/` | Viewer. It repeats three modules round the arc: a bay, a pier line, a half bay. |

## Design choices

- **Plan.** Each double bay is a trapezoid between two pier circles. Every half-rib runs straight in plan from its pier to the keystone, so the diagonals are broken at the keystone, the usual way to vault a trapezoid. All ribs reach one crown height; the longest is a quarter circle and the others are pointed.
- **One section.** Piers, ribs and arches use the same regular polygon. Each rib leaves the pier as that polygon, turned to coincide with it, with no capital.
- **Floors** follow Viollet-le-Duc's articles Plafond, Lambourde and Solive: main beams on stone corbels, lambourdes on the flanks of each beam, square joists spaced as wide as they are thick, boards of an inch and a half.
- **Roof** follows his article Charpente: every rafter couple is a truss with collars, braces and ashlar pieces on twin wall plates; every fifth couple has a tie beam and king post. The 55 degree pitch and the member sizes are my choices.
- **Stair.** Dog-leg flights as folded plates, stepped parapet panels under a straight brass rail, two set-back pylons.

## Limits

- The arc grows by whole double bays, up to 330 degrees.
- No thrust analysis in this model; the strip analysis of the single-bay builder assumes a square bay.
- Timber joints, roof covering, windows and foundations are not modelled.
