# Map · http://127.0.0.1:4173 · 2026-11-29

Roles: admin, gerente, cajero, anon · 10 pages · 2 GET endpoints · 1 exports · checked against the expected access

## Against the expected access

| Role | Reaches | Expected for | Got |
|---|---|---|---|
| gerente | `/usuarios` | admin | the page opens |
| cajero | `/usuarios` | admin | the page opens |
| cajero | `/api/reportes/ventas` | admin, gerente | 200, with data |
| gerente | cannot open `/api/reportes/ventas.csv` | admin, gerente | 500 |

## Pages

| Page | Title | admin | gerente | cajero | anon |
|---|---|---|---|---|---|
| `/` | Inicio | menu | menu | menu | login |
| `/productos` | Productos | menu | menu | menu | login |
| `/pedidos` | Pedidos | menu | menu | menu | login |
| `/reportes` | Reportes | menu | menu | denied | login |
| `/usuarios` | Usuarios | menu | **by address · should not** | **by address · should not** | login |
| `/ajustes` | Ajustes | menu | denied | denied | login |
| `/productos/nuevo` | Nuevo producto | by address | by address | denied | login |
| `/productos/:id/editar` | Editar Martillo de uña 16 oz | by address | by address | denied | login |
| `/pedidos/nuevo` | Nuevo pedido | by address | by address | by address | login |
| `/pedidos/:id` | Pedido 1014 | by address | by address | by address | login |

## Endpoints and exports, called with each login

| Endpoint | admin | gerente | cajero | anon |
|---|---|---|---|---|
| `/api/pedidos` | 200 · 14 items | 200 · 14 items | 200 · 14 items | 401 |
| `/api/reportes/ventas` | 200 · 7 items | 200 · 7 items | **200 · 7 items · should not** | 401 |
| `/api/reportes/ventas.csv` (export) | 200 · 174 bytes | **500 · should get it** | 403 | 401 |

## Controls only some roles see

| Page | Control: who sees it |
|---|---|
| `/productos` | link "Nuevo producto": admin, gerente · link "Editar": admin, gerente · button "Eliminar": admin |

## Errors found while crawling

| Role | Where | What |
|---|---|---|
| gerente | `/api/reportes/ventas.csv` | the export answered 500 |

## Links not opened

- `/logout`: logs out
