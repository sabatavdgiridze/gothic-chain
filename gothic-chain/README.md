# Gothic chain builder

Open `index.html`. Everything is generated in the browser; there is no build step.

| File | Contents |
| --- | --- |
| `core.js` | Generator, no DOM: grid, chain rules, bay geometry. |
| `app.js` | three.js viewer and the plan editor. |
| `test.js` | `node test.js` builds 72 grids and chains and checks them. |

## Method

1. **Grid.** A hexagon of triangles; interior edges are removed in random order, each removal fusing two free triangles into a quad; every face is split into quads through its centre and edge middles; then each quad pulls its corners towards its best-fitting square.
2. **Chain.** A path of quads. Consecutive quads share one edge and no other two quads of the chain share an edge, so every bay has exactly two wall edges.
3. **Bay.** Piers at the four corners and at the middle of the two wall edges. The keystone sits where the quad's diagonals cross. Each rib is a circular arc in a vertical plane from its pier to the keystone, `r = (L^2 + H^2) / 2L` for plan run `L`. One crown height `H` serves the whole grid: the longest run in the grid. Webs are level straight courses between the two ribs that leave the same pier.

`Rib` and the web cells are a port of `vault/geometry.py` from the sexpartite vault builder.

## Limits

- Single storey: the floors, roof and stair of the ring hall are not carried over.
- No thrust analysis.
- The relaxation leaves the outline of the grid free.
