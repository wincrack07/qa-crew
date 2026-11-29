# QA crew · Ferretería El Tornillo · level med

A made-up hardware store back office ([`app/server.mjs`](app/server.mjs), Node only, data in memory) with three roles and twelve bugs planted on purpose. Everything here is invented: the store, its people and its data.

Where: `http://127.0.0.1:4173` (write mode) · Roles: admin (`ana@tornillo.test`), gerente (`beto@tornillo.test`), cajero (`caro@tornillo.test`) · Testers: 4 on Claude Sonnet, launched in parallel with the Agent tool · Tag: `QA-B934`
Expected access from: the code, read by the lead ([`run/inventory.md`](run/inventory.md), [`run/expected.json`](run/expected.json)) · `--report-only`: the example keeps its bugs, so the crew can be run on it again

## Verdict

**Not ready.** A cashier can open Usuarios and make anyone an admin: the server only checks that someone is logged in. Money is counted wrong in two places: the week's total leaves out its last day, and "today" is the UTC date. Editing stock says «Producto guardado» and saves nothing. Fix the two permission holes and the four high bugs before anyone uses it.

## Permission holes

| # | Role | Reaches | Should be | Proof |
|---|---|---|---|---|
| 1 | cajero, gerente | `/usuarios`: every user's email, a role selector per person, and the invite form | admin only | map: `by address · should not`. The lead, as cajero, changed the role of a user the crew had created: `POST /api/usuarios/7/rol → 200`, «Rol actualizado» |
| 2 | cajero | `GET /api/reportes/ventas`: the sales of the last 7 days | admin, gerente | map: `200 · 7 items · should not`. cajero-1 #5 read the JSON while `/reportes` gave it 403 |

## Bugs

| # | Severity | Role | What happens | Evidence | Planted |
|---|---|---|---|---|---|
| 3 | high | admin, gerente | Editing a product's stock shows «Producto guardado», and the stock stays the same. Every other field saves | admin-1 #108, #113, #117 · gerente-1 #101 | yes |
| 4 | high | admin, gerente | The week's total leaves out the last day: «Total · 6 · B/. 232.14», while the rows add up to 10 orders and B/. 327.85 | admin-2, gerente-1 #155, both added the rows by hand | yes |
| 5 | high | gerente | «Exportar CSV» answers `500 {"error":"Error interno"}` for the manager. It works for the admin | map, gerente-1 #156, #158, #159 | yes |
| 6 | high | all | "Today" is the UTC date. In Panama after 7 pm, new orders are dated tomorrow and «Ventas de hoy» counts tomorrow's sales | admin-2, gerente-1, cajero-1 each asked about it; the server builds the date with `toISOString()` | no |
| 7 | medium | all | Pagination rounds down: «Página 1 de 2» with 23 products, and the last three (FT-021 to FT-023) are never listed | admin-1 #2, #77–#83 | yes |
| 8 | medium | all | The «Reembolsado» filter throws `Cannot read properties of undefined (reading 'fecha')` and leaves the previous rows on screen | admin-2 #9, gerente-1 #150, cajero-1 #73 | yes |
| 9 | medium | all | Search tells capitals and accents apart: «martillo», «MARTILLO» and «teflon» find nothing | all four testers | yes |
| 10 | medium | admin, gerente | A product can have a negative or zero price and a negative stock | admin-1 #76, gerente-1 #34, #40 | yes |
| 11 | medium | all | A double click on «Guardar pedido» saves two orders, and a double click on «Guardar» saves two products | admin-2 #27, cajero-1 #59 · admin-1 #99, gerente-1 #82 | orders only |
| 12 | medium | admin | «Eliminar» sends the delete at once, with no question. When it fails, the page says nothing | admin-1 #124, the guard stopped `DELETE /api/productos/31` | yes |
| 13 | medium | admin | A store name of only spaces is saved, and every title becomes «Ajustes ·» | admin-1 #172, reproduced by the lead | no |
| 14 | low | admin | The server takes `x@example` as an email, and `QA-B934-A@Example.com` as a new user next to `qa-b934-a@example.com` | admin-1 #130, #140 | no |
| 15 | low | all | An empty search shows the raw key `productos.vacio` | all four testers | yes |
| 16 | low | admin, gerente | The refund question shows `&#39;` for an apostrophe: «¿Reembolsar el pedido 1015 a QA-B934 Ñandú Gómez-O&#39;Brien?» | admin-2, reproduced by the lead | no |
| 17 | low | all | Typing -1 as a quantity shows «Total B/. -6.95 con ITBMS» (the browser does block the save) | cajero-1 #51 | no |

Not bugs, after checking:

- «Productos con poco stock» went from 3 to 15 for admin-2. The other testers had created products with little stock, and the card counts every product under 15.
- The invite that kept «Administradora» (admin-1 #134) was the tool: `select "Rol"` matched eight controls and failed, and the tester did not see it. Targets now match names the way `snap` prints them, and a failed action starts with `FAILED`.

## Coverage

| Area · function | admin | gerente | cajero |
|---|---|---|---|
| Inicio · the three cards | works | not tested | works |
| Productos · list, search, filter, pages | bugs #7, #9, #15 | bugs #9, #15 | bugs #9, #15 |
| Productos · create | bugs #10, #11 | bugs #10, #11 | denied, as it should |
| Productos · edit | bug #3 | bug #3 | denied, as it should |
| Productos · delete | bug #12 | denied, as it should | denied, as it should |
| Pedidos · list and filter | bug #8 | bug #8 | bug #8 |
| Pedidos · create | works, bug #11 | works | works, bug #11 |
| Pedidos · detail, mark paid | works | works | works |
| Pedidos · refund | asks first; stopped by the guard | asks first; stopped by the guard | denied, as it should |
| Reportes · sales of 7 days | bug #4 | bug #4 | page denied; data reached, should not (#2) |
| Reportes · export CSV | works | bug #5 | denied, as it should |
| Usuarios · view, change a role | works | reached, should not (#1) | reached, should not (#1) |
| Usuarios · invite | bug #14 | form reached (#1), not used | form reached (#1), not used |
| Ajustes | bug #13 | denied, as it should | denied, as it should |

## Stopped by the guard

- «Eliminar», admin-1 #123 and #124: `DELETE /api/productos/31`, sent with no question.
- «Reembolsar», admin-2 #36 and gerente-1 #118: the app asked «¿Reembolsar el pedido 1017 a …?», then sent `POST /api/pedidos/1017/reembolsar`. Refunds run only with `--allow refund`.
- gerente-1 #160 tried `GET /productos/26/eliminar` by address.

A person runs these, if they should run at all.

## Questions for you

- Should an order check the stock, and should paying it lower the stock? Today an order of 999,999,999 units is accepted, and stock never changes.
- Must a SKU be unique? Today two products can share one.
- Should «Invitar usuario» start on «Administradora»? Starting on the role with the least access is safer.
- How long can a product, customer or store name be?

## Test data created

From `browser.mjs report`: products 26 to 38, orders 1015 to 1026 and users 4 to 8, all named with `QA-B934` but one (product 32, three hundred «a», SKU `QA-B934-7`). The example keeps its data in memory, so a restart clears them.

## Planted against found

The app hides 12 bugs. The crew found all 12, and 6 that nobody planted: #6, #11 for products, #13, #14, #16 and #17. The map alone found three of them (#1, #2 and #5) in 24 seconds, before any tester ran.

## Limits

- Four testers on one model. Only admin-1 caught the pagination: for the others a third page appeared, because other testers had added products.
- All the testers shared one tag, so none could tell its own records from the others'. Each session now gets its own (`QA-B934-3`).
- Level `med`: no intruder, no phone width, no two tabs at once.
- The roles and their access were read from the code and assumed, not asked.

## Files

- [`run/map.md`](run/map.md): what each role reaches, by menu and by address, with every endpoint and export called with every login
- [`run/testers.md`](run/testers.md): the four testers' reports, word for word
- [`run/sessions.md`](run/sessions.md): what the browsers really sent and got, from `browser.mjs report`
- [`run/inventory.md`](run/inventory.md) and [`run/expected.json`](run/expected.json): the functions and the expected access, from the code
