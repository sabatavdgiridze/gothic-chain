# Sexpartite vault builder

A Gothic sexpartite rib vault generated block by block in Python, with a three.js viewer.

## Run it

Open `web/index.html` in a browser. The data is already built and nothing needs a server.

To regenerate or change the vault:

    pip install -r requirements.txt
    python build.py                 # all rib sections, pier sections and camber levels
    python build.py --span 10 --pier-height 9 --web 0.30 --cambers 0 0.05 0.1
    python build.py --glb           # also writes export/vault.glb

## What is in here

| Path | Contents |
| --- | --- |
| `vault/geometry.py` | Ribs as circular arcs, voussoirs and pier drums as lofts, webs as ruled cells cut into bricks. Volumes and centroids come from `trimesh`. |
| `vault/profiles.py` | Rib and pier cross-sections and the five regional presets. |
| `vault/statics.py` | Thrust analysis: strips, ribs, piers. Linear programming with `scipy`. |
| `build.py` | Writes `web/data/*.js` and the optional GLB. |
| `web/` | Viewer: `index.html`, `app.js`, three.js r128 in `vendor/`. |
| `export/vault.glb` | The default vault as one mesh file (piers, ribs, webs). |

## Geometry

- One square double bay, 12 m by 12 m, six piers. Diagonals are quarter circles, so the crown rises half the diagonal, 8.49 m.
- The intermediate rib and the transverse arches are pointed to reach the same crown. Wall arches are stilted by about 3 m.
- Each web is a ruled surface between a boundary arch and a rib: one straight, level course per height. Camber bows each course upward by a fraction of its length.
- Bricks follow the courses in running bond. Bed joints contain the course line and the surface normal, so a cut across the courses is a voussoir arch.
- The construction order is piers by height, then ribs and arches up to the keystone, then webs course by course. Centring is not modelled.

## Thrust analysis

The method is the slicing technique used in the MIT masonry group's papers (Block, Ciblac and Ochsendorf, "Real-time limit analysis of vaulted masonry buildings"), with Heyman's assumptions: no tension, unlimited compressive strength, no sliding. That paper describes the approach but not a step-by-step algorithm, so the implementation here is mine:

1. Each web is cut into strips parallel to its boundary arch. A strip is a 2D arch whose blocks are the courses.
2. A thrust line in a 2D arch is fixed by three numbers. "The line crosses every joint inside the stone" is a set of linear inequalities, so minimum and maximum thrust are linear programmes.
3. Strip reactions load the ribs, and each rib is solved the same way in its own plane.
4. Rib and arch reactions are summed at each pier head and followed down the pier.

## Limits you should know

- **The diagonals do not carry everything.** In a sexpartite vault the two big webs push about three times harder than the four lateral webs. In this strip model about 37 kN per diagonal is left over sideways, out of the rib plane. The viewer shows it as pink arrows. A full 3D thrust network would be needed to trace where it goes.
- **Piers alone are not stable.** With no buttress and no neighbouring bay, the resultant leaves each pier. The viewer marks the exit with a red ball.
- **Haunch fill is assumed.** Low strips do not hold a thrust line in a 0.25 m web, so the webs are analysed from about 4.7 m above the springing and taken as resting on fill below.
- The summed pier loads come to about 94% of the vault weight; the rest is lost in the strip bookkeeping near the springers.
- The regional sections are stylised type-forms, not surveys.

three.js is MIT licensed; see `web/vendor/THREE-LICENSE.txt`.
