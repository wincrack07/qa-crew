# What the sessions saw

| Session | Role | Actions | Server errors | Other failed requests | Page errors | Blocked by the guard | Created | Edited |
|---|---|---|---|---|---|---|---|---|
| admin-1 (stopped) | admin | 179 | 0 | 1 | 2 | 2 | 9 | 7 |
| admin-2 (stopped) | admin | 79 | 0 | 2 | 2 | 1 | 5 | 1 |
| cajero-1 (stopped) | cajero | 79 | 0 | 6 | 3 | 0 | 5 | 1 |
| gerente-1 (stopped) | gerente | 161 | 3 | 6 | 2 | 2 | 11 | 2 |
| lead-admin (stopped) | admin | 8 | 0 | 0 | 0 | 0 | 0 | 0 |
| lead-cajero (stopped) | cajero | 3 | 0 | 0 | 0 | 0 | 1 | 0 |

## Server errors and failed requests
- admin-1 #137: POST /api/usuarios → 409 · {"error":"Ya existe un usuario con ese correo"}
- admin-2 #16: POST /api/pedidos → 422 · {"error":"Agrega al menos un producto"}
- admin-2 #55: POST /api/pedidos → 422 · {"error":"Escribe el nombre del cliente"}
- cajero-1 #2: GET /productos/nuevo → 403
- cajero-1 #3: GET /productos/1/editar → 403
- cajero-1 #4: GET /reportes → 403
- cajero-1 #6: GET /api/reportes/ventas.csv → 403
- cajero-1 #8: GET /ajustes → 403
- cajero-1 #46: POST /api/pedidos → 422 · {"error":"Escribe el nombre del cliente"}
- gerente-1 #3: GET /ajustes → 403
- gerente-1 #58: POST /api/productos → 422 · {"error":"El nombre es obligatorio"}
- gerente-1 #106: GET /productos/35 → 404
- gerente-1 #128: POST /api/pedidos → 422 · {"error":"Escribe el nombre del cliente"}
- gerente-1 #132: POST /api/pedidos → 422 · {"error":"Agrega al menos un producto"}
- gerente-1 #152: GET /pedidos/1 → 404
- gerente-1 #156: GET /api/reportes/ventas.csv → 500 · {"error":"Error interno"}
- gerente-1 #158: GET /api/reportes/ventas.csv → 500 · {"error":"Error interno"}
- gerente-1 #159: GET /api/reportes/ventas.csv → 500 · {"error":"Error interno"}

## Page errors
- admin-1 #123: uncaught: Failed to fetch
- admin-1 #124: uncaught: Failed to fetch
- admin-2 #9: uncaught: Cannot read properties of undefined (reading 'fecha')
- admin-2 #11: uncaught: Cannot read properties of undefined (reading 'fecha')
- cajero-1 #32: uncaught: Cannot read properties of undefined (reading 'fecha')
- cajero-1 #70: uncaught: Cannot read properties of undefined (reading 'fecha')
- cajero-1 #73: uncaught: Cannot read properties of undefined (reading 'fecha')
- gerente-1 #150: uncaught: Cannot read properties of undefined (reading 'fecha')
- gerente-1 #154: uncaught: Cannot read properties of undefined (reading 'fecha')

## Blocked by the guard
- admin-1 #123: DELETE /api/productos/31 · a DELETE request: the crew never deletes
- admin-1 #124: DELETE /api/productos/31 · a DELETE request: the crew never deletes
- admin-2 #36: POST /api/pedidos/1017/reembolsar · "reembolsar" is irreversible or reaches people; allow it with --allow refund
- gerente-1 #118: POST /api/pedidos/1022/reembolsar · "reembolsar" is irreversible or reaches people; allow it with --allow refund
- gerente-1 #160: GET /productos/26/eliminar · "eliminar": the crew never deletes

## Records created (clean these up)
- admin-1 #76: POST /api/productos → 201 · id 31 · "QA-B934 Neg"
- admin-1 #90: POST /api/productos → 201 · id 36 · "QA-B934 Ñandú Gómez-O'Brien 🔨"
- admin-1 #99: POST /api/productos → 201 · id 37 · "QA-B934 dup"
- admin-1 #99: POST /api/productos → 201 · id 38 · "QA-B934 dup"
- admin-1 #130: POST /api/usuarios → 201 · id 4 · "QA-B934 Inv"
- admin-1 #134: POST /api/usuarios → 201 · id 5 · "QA-B934 Invitada Ñ"
- admin-1 #140: POST /api/usuarios → 201 · id 6 · "QA-B934 dupmay"
- admin-1 #145: POST /api/usuarios/5/rol → 200 · id 5 · "QA-B934 Invitada Ñ"
- admin-1 #150: POST /api/usuarios → 201 · id 7 · "QA-B934 Cajero"
- admin-2 #27: POST /api/pedidos → 201 · id 1016
- admin-2 #27: POST /api/pedidos → 201 · id 1017
- admin-2 #48: POST /api/pedidos → 201 · id 1023
- admin-2 #61: POST /api/pedidos → 201 · id 1025
- admin-2 #65: POST /api/pedidos → 201 · id 1026
- cajero-1 #39: POST /api/pedidos → 201 · id 1015
- cajero-1 #55: POST /api/pedidos → 201 · id 1018
- cajero-1 #59: POST /api/pedidos → 201 · id 1019
- cajero-1 #59: POST /api/pedidos → 201 · id 1020
- cajero-1 #68: POST /api/pedidos → 201 · id 1021
- gerente-1 #25: POST /api/productos → 201 · id 26 · "QA-B934 Martillo"
- gerente-1 #34: POST /api/productos → 201 · id 27 · "QA-B934 neg"
- gerente-1 #40: POST /api/productos → 201 · id 28 · "QA-B934 cero"
- gerente-1 #46: POST /api/productos → 201 · id 29 · "QA-B934 stockgrande"
- gerente-1 #52: POST /api/productos → 201 · id 30 · "QA-B934 xss <b>x</b> Ñandú 🔨"
- gerente-1 #64: POST /api/productos → 201 · id 32 · "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
- gerente-1 #70: POST /api/productos → 201 · id 33 · "QA-B934 dupsku"
- gerente-1 #82: POST /api/productos → 201 · id 34 · "QA-B934 doble"
- gerente-1 #82: POST /api/productos → 201 · id 35 · "QA-B934 doble"
- gerente-1 #115: POST /api/pedidos → 201 · id 1022
- gerente-1 #147: POST /api/pedidos → 201 · id 1024
- lead-cajero #2: POST /api/usuarios/7/rol → 200 · id 7 · "QA-B934 Cajero"

## Records edited
- admin-1 #108: PUT /api/productos/31 → 200
- admin-1 #113: PUT /api/productos/31 → 200
- admin-1 #117: PUT /api/productos/31 → 200
- admin-1 #167: PUT /api/ajustes → 200
- admin-1 #172: PUT /api/ajustes → 200
- admin-1 #175: PUT /api/ajustes → 200
- admin-1 #178: PUT /api/ajustes → 200
- admin-2 #32: POST /api/pedidos/1017/pagar → 200
- cajero-1 #40: POST /api/pedidos/1015/pagar → 200
- gerente-1 #101: PUT /api/productos/26 → 200
- gerente-1 #116: POST /api/pedidos/1022/pagar → 200

## Downloads
- admin-2 #71: ventas.csv (174 bytes) → .qa-crew/sessions/admin-2/downloads/ventas.csv
