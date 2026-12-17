# Gothic chain builder

Open `index.html`. Everything is generated in the browser; there is no build step.

| File | Contents |
| --- | --- |
| `core.js` | Generator, no DOM: grid, chain rules, bay geometry. |
| `tracery.js` | Bar tracery for a pointed opening, as lines and circular arcs. |
| `tracery.html` | The tracery drawn flat, with a tangency check under each scheme. |
| `buttress.html` | Plan of thrusts and buttresses, a section with the line of thrust, and a check table. |
| `app.js` | three.js viewer and the plan editor. |
| `test.js` | `node test.js` builds 72 grids and chains and checks them. |
| `test-tracery.js` | `node test-tracery.js` builds 96 windows and checks every tangency. |

## Method

1. **Grid.** A hexagon of triangles; interior edges are removed in random order, each removal fusing two free triangles into a quad; every face is split into quads through its centre and edge middles; then each quad pulls its corners towards its best-fitting square.
2. **Chain.** A path of quads. Consecutive quads share one edge and no other two quads of the chain share an edge, so every bay has exactly two wall edges.
3. **Bay.** Piers at the four corners and at the middle of the two wall edges. The keystone sits where the quad's diagonals cross. Each rib is a circular arc in a vertical plane from its pier to the keystone, `r = (L^2 + H^2) / 2L` for plan run `L`. One crown height `H` serves the whole grid: the longest run in the grid. Webs are level straight courses between the two ribs that leave the same pier.

4. **Windows.** Each wall arch gets bar tracery chosen by the clear width: a cusped lancet, two lancets under an oculus (after the Amiens north transept), or four lancets under three oculi (after the Amiens nave clerestory and the Sainte-Chapelle nave). A fourth scheme, two lancets under three circles, can be selected. Circles are placed first, tangent to the frame; the lancets are then lowered or steepened until they touch the circles.

5. **Buttresses.** Each web course hands half its weight to each rib it spans. A half-rib is taken as half of a three-hinged arch, thrust = moment of its loads about the springing / rise, and the six thrusts of a bay are shifted by the least amounts that make them cancel at the keystone. Thrusts are summed per pier over every bay that shares it. The buttress stands on the bisector of the outward normals of the two walls at the pier, and its depth is the least that keeps the resultant of thrust, vault load and self-weight in the middle third of the base. Re-entrant corners narrower than 100 degrees get none; a buttress that would enter a bay or cross a stronger neighbour is shortened and flagged.

6. **Apse.** An open end of the chain can be closed by half a regular polygon of 3, 5 or 7 sides set on the end arch. Its keystone is the crown of that arch; a rib runs from every corner of the polygon to it, each side has a wall arch and a window, and every corner gets its buttress by the same rule as the bays.

7. **Roof.** A level ridge runs over the keystones, at a height set by the pitch (68 degrees by default) and the mean half-width of the chain. Each bay's slopes fan from its keystone down to the wall heads and are cut into slate bands. An open end gets a gable, an apse a pointed half-cone, and an octagonal spire stands on the middle bay.

`Rib` and the web cells are a port of `vault/geometry.py` from the sexpartite vault builder.

## Limits

- Single storey: the floors, roof and stair of the ring hall are not carried over.
- The thrust model is a three-hinge estimate per rib, not a limit analysis: it gives one admissible set of thrusts, not the range. Wind, flying buttresses and the weight of a roof are not included.
- The apse ribs all push towards the chain; that push is not balanced at the keystone and is not followed into the last bay.
- The roof is a skin only: no timber frame, and its weight is not in the buttress calculation.
- Tracery is bars only: no glass, no mouldings. Foil counts and the cusping are my choices, not surveys.
- The relaxation leaves the outline of the grid free.
