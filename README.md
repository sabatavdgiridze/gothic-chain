# Gothic vault builders

Three small generators for Gothic rib vaults, each with a three.js viewer. Open the `index.html` named below in a browser; nothing needs a server.

| Folder | What it builds | Open |
| --- | --- | --- |
| `sexpartite-vault/` | One sexpartite double bay, block by block, with thrust lines from a strip analysis. Python generator. | `sexpartite-vault/web/index.html` |
| `ring-hall/` | Sexpartite bays round a circular arc, with storeys, timber floors, a trussed-rafter roof and a stair. Python generator. | `ring-hall/web/index.html` |
| `gothic-chain/` | A Townscaper-style irregular quad grid and a chain of sexpartite bays fitted to the quads you pick, with bar tracery in the wall arches and buttresses sized by thrust. Generated in the browser. | `gothic-chain/index.html`; flat tracery schemes in `gothic-chain/tracery.html`, buttress plan in `gothic-chain/buttress.html` |

Each folder has its own README with the method, the commands and the limits of the model.

three.js r128 is vendored in each viewer under its MIT licence (`vendor/THREE-LICENSE.txt`).
