# Gothic chain builder

Open `index.html`. Everything is generated in the browser; there is no build step.

| File | Contents |
| --- | --- |
| `core.js` | Generator, no DOM: grid, chain rules, bay geometry. |
| `tracery.js` | Bar tracery for a pointed opening, as lines and circular arcs. |
| `tracery.html` | The tracery drawn flat, with a tangency check under each scheme. |
| `app.js` | three.js viewer and the plan editor. |
| `test.js` | `node test.js` builds 72 grids and chains and checks them. |
| `test-tracery.js` | `node test-tracery.js` builds 96 windows and checks every tangency. |

## Method

1. **Grid.** A hexagon of triangles; interior edges are removed in random order, each removal fusing two free triangles into a quad; every face is split into quads through its centre and edge middles; then each quad pulls its corners towards its best-fitting square.
2. **Chain.** A path of quads. Consecutive quads share one edge and no other two quads of the chain share an edge, so every bay has exactly two wall edges.
3. **Bay.** Piers at the four corners and at the middle of the two wall edges. The keystone sits where the quad's diagonals cross. Each rib is a circular arc in a vertical plane from its pier to the keystone, `r = (L^2 + H^2) / 2L` for plan run `L`. One crown height `H` serves the whole grid: the longest run in the grid. Webs are level straight courses between the two ribs that leave the same pier.

4. **Windows.** Each wall arch gets bar tracery chosen by the clear width: a cusped lancet, two lancets under an oculus (after the Amiens north transept), or four lancets under three oculi (after the Amiens nave clerestory and the Sainte-Chapelle nave). A fourth scheme, two lancets under three circles, can be selected. Circles are placed first, tangent to the frame; the lancets are then lowered or steepened until they touch the circles.

`Rib` and the web cells are a port of `vault/geometry.py` from the sexpartite vault builder.

## Limits

- Single storey: the floors, roof and stair of the ring hall are not carried over.
- No thrust analysis.
- Tracery is bars only: no glass, no mouldings. Foil counts and the cusping are my choices, not surveys.
- The relaxation leaves the outline of the grid free.
