# What the testers said, word for word

Four testers on Claude Sonnet, launched in parallel with the Agent tool, each with its own session and the Spanish brief from [`references/brief-es.md`](../../../skills/qa-crew/references/brief-es.md). Only the paths of screenshots were shortened.

- [admin-1](#admin-1): products, users and settings, as admin
- [admin-2](#admin-2): home, orders and reports, as admin
- [gerente-1](#gerente-1): everything a manager should and should not do
- [cajero-1](#cajero-1): everything a cashier should and should not do

---

## admin-1

## Cobertura

| Función | Resultado | Acciones |
|---|---|---|
| Productos: listar y paginar | error | #1, #2, #19-#24, #77-#83 |
| Productos: buscar | error | #12-#18, #32-#44 |
| Productos: filtrar por categoría | funciona (con un error de paginación, ver abajo) | #6-#8 |
| Productos: crear | error | #70-#100 |
| Productos: editar cada campo | error (el stock no se guarda) | #104-#124 |
| Productos: eliminar | llega y no debería (no pregunta antes) | #124 |
| Usuarios: ver lista | funciona | #125 |
| Usuarios: invitar | error | #126-#150 |
| Usuarios: cambiar rol de uno que invité | funciona | #145 |
| Ajustes: nombre e ITBMS | error (nombre vacío o en blanco se guarda) | #151-#178 |

## Errores

**1. La última página de productos no es alcanzable y la paginación cuenta mal**
- Rol y página: admin, `/productos`.
- Pasos: #1 `goto /productos` · #2 `click "Siguiente"` · #77-#83 `goto /productos?pagina=N` (N = 1 a 4).
- Esperaba: todos los productos recorribles; con 23 productos, 3 páginas.
- Pasó: la lista dice "Página 1 de 2" y la página 2 no tiene enlace "Siguiente". FT-021, FT-022 y FT-023 (Tornillería) no aparecen al recorrer páginas. Solo se ven filtrando por categoría (#8). Más tarde, con ~38 productos, la app dijo "Página 4 de 3". El total de páginas se calcula redondeando hacia abajo.
- Evidencia: #2, #8 (`/productos?q=&cat=Tornillería` muestra FT-021 a FT-023), y `/productos?pagina=4` termina en "Página 4 de 3".
- Seguridad: seguro.

**2. La búsqueda distingue mayúsculas y tildes, y no encuentra resultados esperables**
- Rol y página: admin, `/productos`.
- Pasos: `goto "/productos?q=martillo&cat="`, `q=llave`, `q=plomeria`, `q=Cinta teflon`, `q=plomería` (todas vacías). Pruebas con acierto: `q=Martillo`, `q=Llave`, `q=teflón`.
- Esperaba: "martillo" encuentra "Martillo de uña 16 oz", y "teflon" encuentra "Cinta teflón".
- Pasó: las búsquedas en minúsculas o sin tilde devuelven vacío. "plomería" no encuentra productos de la categoría Plomería. No sé si buscar por categoría debería funcionar; lo dejo en Preguntas.
- Evidencia: acciones #26-#31 (el segundo bloque de pruebas).
- Seguridad: seguro.

**3. El estado vacío muestra una clave sin traducir**
- Rol y página: admin, `/productos` con una búsqueda sin resultados.
- Pasos: #38 `fill e8 "plomeria"`; la tabla muestra `productos.vacio`.
- Esperaba: un texto como "Sin resultados".
- Pasó: la tabla muestra literalmente `productos.vacio`.
- Evidencia: #26-#44.
- Seguridad: seguro.

**4. Crear acepta precio negativo, precio 0 y stock negativo**
- Rol y página: admin, `/productos/nuevo`.
- Pasos: #70 `goto /productos/nuevo` · #71 `click e13` con el formulario vacío (la validación del navegador lo detuvo, bien) · `fill e11 "-1"`, `fill e12 "-5"` · #76 `click e13`.
- Esperaba: rechazo de precio y stock negativos.
- Pasó: `saved: POST /api/productos → 201 · id 31`. El producto "QA-B934 Neg" quedó con precio B/. -1.00 y stock -5. En la lista aparecen también productos de otros testers con precio negativo (QA-WQW7 Sierra, B/. -5.00) y precio 0.
- Evidencia: #76 y la fila en `/productos?q=X1&cat=`.
- Seguridad: seguro.

**5. Se permite repetir el SKU**
- Rol y página: admin, `/productos/nuevo`.
- Pasos: creé "QA-B934 Ñandú Gómez-O'Brien 🔨" con SKU QA-B934-X2 (#90). Luego creé "QA-B934 dup" con el mismo SKU (#99).
- Esperaba: un error de SKU duplicado.
- Pasó: se guardó con 201 y quedaron ambos con el mismo SKU.
- Evidencia: #90, #99 y la lista en `/productos?q=X2&cat=`.
- Seguridad: seguro.

**6. El doble clic en Guardar crea dos productos**
- Rol y página: admin, `/productos/nuevo`.
- Pasos: #99 `dblclick e13` (con el formulario válido).
- Esperaba: un solo producto.
- Pasó: `saved: POST /api/productos → 201 · id 37` y `saved: POST /api/productos → 201 · id 38`. La lista muestra dos filas "QA-B934 dup" idénticas.
- Evidencia: #99, #100.
- Seguridad: seguro.

**7. Editar un producto no guarda el stock**
- Rol y página: admin, `/productos/31/editar` (se llega con "Editar" desde la lista).
- Pasos: #104 `click e12` en la fila de X1 · `fill e8`, `fill e9`, `select e10`, `fill e11 "9.99"`, `fill e12 "999999999"` · #108 `click e13`. Repetí con stock 20 (#113) y con stock 0 (#117).
- Esperaba: el stock cambia a 999999999, luego 20, luego 0.
- Pasó: las tres veces la app respondió `saved: PUT /api/productos/31 → 200` y volvió a la lista con "Producto guardado", pero el stock siguió en -5. Nombre, SKU, categoría y precio sí se guardaron (verificado tras recargar, #110).
- Evidencia: #108, #110, #113, #117.
- Seguridad: seguro.

**8. Eliminar un producto no pide confirmación**
- Rol y página: admin, `/productos`.
- Pasos: #124 `click e13` (botón "Eliminar" de la fila de mi producto QA-B934 Neg).
- Esperaba: una pregunta de confirmación antes de enviar la petición.
- Pasó: no apareció ningún diálogo. La app envió `DELETE /api/productos/31` directo (la guarda la detuvo: `blocked: DELETE /api/productos/31`). Después salió `uncaught error: Failed to fetch` y la pantalla no mostró ningún aviso de error al usuario. La fila siguió en la lista.
- Evidencia: #124; captura `.qa-crew/sessions/admin-1/shots/124.png`.
- Seguridad: seguro.

**9. Los correos de usuario no se validan en el servidor y el duplicado distingue mayúsculas**
- Rol y página: admin, `/usuarios`, formulario "Invitar usuario".
- Pasos: #128 `fill Correo "x@"` + `click Invitar` (el navegador lo bloqueó, bien) · #130 con `x@example` · #137 `qa-b934-a@example.com` por segunda vez · #140 `QA-B934-A@Example.com`.
- Esperaba: `x@example` rechazado; `QA-B934-A@Example.com` tratado como duplicado de `qa-b934-a@example.com`.
- Pasó: #130 `saved: POST /api/usuarios → 201 · id 4` con correo `x@example`. #137 sí dio `http 409: POST /api/usuarios · {"error":"Ya existe un usuario con ese correo"}`. #140 guardó `QA-B934-A@Example.com` como usuario nuevo (id 6).
- Evidencia: #130, #137, #140.
- Seguridad: probable en `x@example`. Seguro en el duplicado con mayúsculas.

**10. Ajustes guarda el nombre de la tienda vacío o con solo espacios**
- Rol y página: admin, `/ajustes`.
- Pasos: #165 `fill e8 ""` + `click e10` (el navegador lo bloqueó, bien) · #172 `fill e8 "   "` + `click e10` · #175 con 300 veces "a".
- Esperaba: rechazo del nombre en blanco.
- Pasó: #172 `saved: PUT /api/ajustes → 200` con solo espacios. #175 guardó el nombre de 300 caracteres sin límite. No pude ver qué quedó guardado tras #172 porque ya estaba en la página que se recarga con el nombre anterior; lo sobrescribí en #175 sin leerlo.
- Evidencia: #172, #175.
- Seguridad: probable.

**11. Al invitar, el rol elegido no se aplicó (una vez)**
- Rol y página: admin, `/usuarios`.
- Pasos: #131-#134 `select "Rol" "Cajero"` + `click Invitar` con `qa-b934-a@example.com`.
- Esperaba: el usuario queda como Cajero.
- Pasó: la lista mostró "Administradora" para ese usuario. Repetí en #149-#150 usando la ref `e15` y esa vez sí quedó Cajero.
- Evidencia: #134 y el listado tras #143; #150 y la fila `qa-b934-c@example.com` con "Cajero".
- Seguridad: probable. Puede ser un fallo de la herramienta al elegir el combo con el texto "Rol".

## Preguntas

- ¿La búsqueda de productos debe ignorar mayúsculas y tildes? ¿Debe buscar también por SKU y por categoría?
- ¿Se permiten precio 0, precios negativos y stock negativo (por ejemplo, para ajustes)?
- ¿El SKU debe ser único?
- ¿Se permiten correos duplicados que solo difieren en mayúsculas?
- ¿El rol por defecto del formulario "Invitar" debe ser "Administradora"? Es el rol con más permisos y viene preseleccionado.
- ¿Hay un largo máximo para el nombre de la tienda y de los productos?
- Los productos de otros testers también usan el prefijo QA-B934. Los filtros por ese texto mezclan registros ajenos con los míos.

## Sin probar, y por qué

- ITBMS inválido en el servidor (-1, 150, 0.005): el navegador lo detuvo antes de enviar. No pude comprobar si el servidor lo rechaza por sí mismo.
- ITBMS válido distinto de 7: no lo probé, por instrucción.
- Texto largo (300 caracteres) y emoji en el nombre del producto: probé tildes, emoji y `<b>x</b>` (se muestra como texto, sin ejecutarse). El texto de 300 caracteres solo lo probé en el nombre de la tienda.
- Precio 999999999 en un producto nuevo: no lo envié.
- Texto con coma decimal ("1,5"): el campo numérico no deja escribirlo.
- Cambio de rol del propio usuario o de otras personas: no lo toqué, por regla.

## Registros que creaste

Productos:
- id 31, "QA-B934 Neg editado <b>x</b>", SKU QA-B934-X1E (precio 9.99, stock -5, categoría Electricidad).
- id 36, "QA-B934 Ñandú Gómez-O'Brien 🔨", SKU QA-B934-X2.
- id 37 y id 38, "QA-B934 dup", SKU QA-B934-X2 (dos copias por el doble clic).

Usuarios:
- id 4, "QA-B934 Inv", `x@example`.
- id 5, "QA-B934 Invitada Ñ", `qa-b934-a@example.com` (rol ahora Gerente).
- id 6, "QA-B934 dupmay", `QA-B934-A@Example.com`.
- id 7, "QA-B934 Cajero", `qa-b934-c@example.com` (rol Cajero).

Ajustes: el nombre de la tienda lo devolví a "Ferretería El Tornillo" (#178). El ITBMS sigue en 7.

---

## admin-2

## Cobertura

| Función | Resultado | Acciones |
|---|---|---|
| Inicio: indicadores | Error: «Productos con poco stock» no cuadra con la lista de productos; los otros dos cuadran | #1-#4, `/` al final |
| Pedidos: listar y filtrar | Error: el filtro «Reembolsado» falla | #7-#12 |
| Pedidos: crear con varias líneas, total con ITBMS | Funciona (40.23 correcto). Error: doble clic crea dos pedidos | #18-#27 |
| Pedidos: detalle | Funciona | #27, `goto /pedidos/1017`, `/pedidos/1015` |
| Pedidos: marcar como pagado | Funciona (1017 quedó pagado tras recargar) | `goto /pedidos/1017`, `click "Marcar como pagado"` |
| Pedidos: reembolsar | Pregunta antes. La guarda bloqueó la petición | `click "Reembolsar"` en 1017 |
| Reportes: ventas de 7 días | Error: el total no es la suma de las filas | `goto /reportes` |
| Reportes: exportar CSV | Cifras iguales a las filas de la pantalla. Funciona, con dudas | `click "Exportar CSV"` |
| Casos raros de pedido | Cliente vacío, solo espacios, sin productos, 0, -1, 0.5 y 1.5 se niegan como debe. 999999999 llega y no debería | ver Errores |
| Cancelar a medias, atrás y recargar | Funciona | #68 y `back` |

## Errores

**1. El filtro «Reembolsado» falla**
- Rol y página: admin, `/pedidos`.
- Pasos: `goto /pedidos`, luego `select "Estado" "Reembolsado"` (#9). Después `reload`.
- Esperaba: solo los pedidos reembolsados (1007 y 1003).
- Pasó: `uncaught error: Cannot read properties of undefined (reading 'fecha')`. La tabla pasó a tener una columna «Reembolsado el» pero siguió mostrando pedidos pagados y pendientes sin filtrar. Pendiente y Pagado sí filtran bien.
- Evidencia: acción #9, captura `.qa-crew/sessions/admin-2/shots/9.png`.
- Seguridad: seguro.

**2. El total de la semana en Reportes deja fuera el último día**
- Rol y página: admin, `/reportes`.
- Pasos: `goto /reportes`, `text`.
- Esperaba: Total = 327.85 con 10 pedidos, que es la suma de las filas (89.88 + 49.54 + 39.91 + 16.80 + 25.47 + 10.54 + 95.71).
- Pasó: la fila «Total» dice «6 | B/. 232.14». Eso es la suma de los primeros seis días. Falta 2026-11-29 (4 pedidos, B/. 95.71).
- Evidencia: salida de `text` en `/reportes`. El CSV sí trae 4 pedidos y 95.71 para ese día.
- Seguridad: seguro.

**3. Doble clic en «Guardar pedido» crea dos pedidos**
- Rol y página: admin, `/pedidos/nuevo`.
- Pasos: llenar cliente y tres líneas, luego `dblclick "Guardar pedido"` (#27).
- Esperaba: un solo pedido.
- Pasó: `saved: POST /api/pedidos → 201 · id 1016` y `saved: POST /api/pedidos → 201 · id 1017`. Ambos pedidos están en la lista como pendientes, B/. 40.23.
- Seguridad: seguro.

**4. Se acepta una cantidad de 999999999 sin revisar el stock**
- Rol y página: admin, `/pedidos/nuevo`.
- Pasos: elegir Codo PVC (stock 300), `fill e10 999999999`, `click "Guardar pedido"`.
- Esperaba: rechazo o aviso por superar el stock.
- Pasó: `saved: POST /api/pedidos → 201 · id 1023`. El detalle muestra «Total B/. 481499999.52 con ITBMS». La cuenta es correcta (449999999.55 × 1.07).
- Seguridad: seguro de que se acepta. Si debe rechazarse depende del negocio (ver Preguntas).

**5. El indicador «Productos con poco stock» no cuadra con la lista**
- Rol y página: admin, `/`.
- Pasos: `snap` al inicio (#0), luego `goto /` al final.
- Esperaba: un número que coincida con los productos de bajo stock en `/productos`.
- Pasó: antes de mis pedidos decía 3. Después decía 15, y el stock de todos los productos en `/productos` seguía igual (por ejemplo Codo PVC 300, Martillo 30). No pude deducir el umbral. Con stock ≤ 21 salen 3 productos (FT-004, FT-005, FT-007), pero ningún stock de la lista cambió para explicar 15.
- Seguridad: probable.

**6. El texto de confirmación de «Reembolsar» muestra una entidad HTML**
- Rol y página: admin, `/pedidos/1017`.
- Pasos: `click "Reembolsar"`.
- Esperaba: `¿Reembolsar el pedido 1017 a QA-B934 Ñandú Gómez-O'Brien?`
- Pasó: `dialog confirm: "¿Reembolsar el pedido 1017 a QA-B934 Ñandú Gómez-O&#39;Brien?"`. El apóstrofo sale como `&#39;`.
- Seguridad: probable. Puede ser cómo la herramienta imprime el diálogo, pero parece texto escapado dos veces.
- Además: la confirmación no dice el monto ni que el reembolso es irreversible. La guarda bloqueó la petición. La app mostró «No se pudo completar la acción.» y el pedido siguió como pagado.

**7. Sin límite de longitud en el nombre del cliente**
- Rol y página: admin, `/pedidos/nuevo`.
- Pasos: cliente con «QA-B934 » más 300 «a», un producto, `click "Guardar pedido"`.
- Esperaba: un límite o un aviso.
- Pasó: `saved: POST /api/pedidos → 201 · id 1026`. Se guardó completo. No revisé cómo se ve en la lista.
- Seguridad: probable (depende del negocio).

## Preguntas
- ¿Hay un tope de cantidad, o debe validarse contra el stock al crear el pedido? Un pedido de 999999999 piezas es válido hoy.
- ¿Debe bajar el stock al crear o pagar un pedido? Pagué el 1017 (2 martillos, 3 cintas, 1 llave) y el stock de Martillo siguió en 30.
- ¿Cuál es la regla de «poco stock»? Ver el error 5.
- ¿Cuántos caracteres debe permitir el cliente?
- Los pedidos 1015 («QA-B934 Ñandú Gómez-O'Brien», pagado, 13.91) y 1022 («QA-B934 G1 normal») llevan mi marca pero no los creé. Probablemente son de otros testers que usan la misma marca, así que no los toqué. El 1018-1021 tampoco los creé.
- ¿«Ventas de hoy» usa el día 2026-11-29 mientras la fecha del sistema es 2026-11-28? Los pedidos nuevos salen con fecha 11-29. Parece una zona horaria, pero no lo puedo confirmar.
- El CSV trae una primera línea «# Todas las sucursales» y no trae fila de total. ¿Es intencional?

## Sin probar, y por qué
- Cantidades decimales como 0.005 y 1,5 con coma. El campo numérico solo marcó 1.5 como inválido y no llegó a enviar.
- Eliminar productos u otras páginas (Usuarios, Ajustes, Productos), porque no estaban en el encargo.
- Reembolso real: la guarda lo bloqueó, así que no pude ver el estado final «reembolsado» ni la columna «Reembolsado el».
- Cantidades enormes en varias líneas a la vez.

## Registros que creaste
- 1016 (pendiente, 40.23): duplicado por el doble clic.
- 1017 (pagado, 40.23, intento de reembolso bloqueado).
- 1023 (pendiente, cantidad 999999999, 481499999.52).
- 1025 («QA-B934 <b>x</b> 🔨», pendiente).
- 1026 («QA-B934» más 300 «a», pendiente).
- Es posible que 1024 sea mío o de otro tester: no lo identifiqué.

---

## gerente-1

## Cobertura
| Función | Resultado | Acciones |
|---|---|---|
| Productos: listar, paginar | funciona (2 y luego 3 páginas al crecer la lista) | #1, #6, #20 |
| Productos: buscar | error (distingue mayúsculas, y el vacío muestra una clave sin traducir) | #7, #8, #10-#13 |
| Productos: filtrar por categoría | funciona (Plomería: 5 filas, todas Plomería) | #21 |
| Productos: crear | funciona con datos normales; validación débil | #25, #34-#82 |
| Productos: editar uno propio | error (el stock no se guarda) | #101 |
| Pedidos: listar | funciona | #108 |
| Pedidos: filtrar por estado | error con «Reembolsado»; Pagado y Pendiente funcionan | #147-#150 |
| Pedidos: crear y ver detalle | funciona (pedido 1022 y total con ITBMS correctos) | #113-#115 |
| Pedidos: marcar como pagado | funciona (en el detalle tras recargar dice pagado y Efectivo) | #116, #117 |
| Pedidos: reembolsar | pide confirmación; la guarda bloqueó la petición y la app mostró un mensaje de error poco claro | #118 |
| Reportes: ventas de 7 días | error (el total no cuadra) | #155 |
| Reportes: exportar CSV | error (HTTP 500) | #156, #158, #159 |
| No ver /ajustes | negado como debe (403 «Sin permiso», sin enlace en el menú) | #3 |
| No ver /usuarios | llega y no debería | #2 |
| No poder eliminar productos | negado como debe (sin botón de eliminar en lista ni en editar) | #101, #160 |
| Cambiar roles / invitar | llega y no debería: están visibles; no los usé | #2 |

## Errores

**1. El gerente ve /usuarios con el cambio de roles y el formulario de invitar**
- Rol y página: gerente, /usuarios.
- Pasos: `goto /usuarios` (#2). El menú no tiene enlace, pero la dirección abre.
- Esperaba: «Sin permiso», como /ajustes.
- Pasó: la página «Usuarios» muestra la tabla con un selector de rol por cada persona (por ejemplo «Rol de Ana Tejada» = Administradora), y «Invitar usuario» con el botón «Invitar». No los usé.
- Evidencia: #2. Seguro.

**2. El gerente puede abrir /usuarios (relacionado con el 1: los controles de rol no están restringidos)**
- Lo incluyo en el error 1. No probé si el servidor rechazaría un cambio de rol, porque habría que usar el control.

**3. Editar un producto no guarda el stock**
- Rol y página: gerente, /productos (editar).
- Pasos: buscar «QA-B934 Martillo»; `click Editar`; `fill Precio 11.75`; `fill Stock 9`; `click Guardar` (#101); `reload`; buscar de nuevo.
- Esperaba: precio 11.75 y stock 9.
- Pasó: `saved: PUT /api/productos/26 → 200` y el aviso «guardado». Al recargar, el precio es 11.75 pero el stock sigue en 7.
- Seguro.

**4. La búsqueda de productos distingue mayúsculas y muestra una clave sin traducir**
- Rol y página: gerente, /productos.
- Pasos: `fill Buscar "martillo"` y buscar (#7, #10); con «Martillo» sí encuentra «Martillo de uña 16 oz» (#12).
- Esperaba: encontrar el producto con cualquier combinación de mayúsculas; sin resultados, un texto en español.
- Pasó: con «martillo» la tabla muestra una sola fila con el texto `productos.vacio`.
- Seguro.

**5. Productos acepta precio negativo, precio 0, nombre de 300 letras y stock de 999999999**
- Pasos: en /productos/nuevo, `fill Precio -1` (#34), `0` (#40), `fill Stock 999999999` (#46), nombre de 300 «a» (#64).
- Esperaba: rechazo del precio ≤ 0 y límites razonables.
- Pasó: todo con `POST /api/productos → 201`. La lista muestra «B/. -1.00», «B/. 0.00» y stock «999999999». El nombre de 300 letras se guarda, se corta con «…» en la lista y no tiene el prefijo QA-B934 (error mío: ver registros).
- Seguro.

**6. SKU duplicado permitido**
- Pasos: crear con SKU `QA-B934-1`, que ya existía (#70).
- Esperaba: rechazo por SKU repetido.
- Pasó: `POST /api/productos → 201 · id 33`.
- Seguro, aunque depende de si el negocio permite SKU repetidos (ver Preguntas).

**7. Doble clic en «Guardar» crea dos productos**
- Pasos: llenar el formulario `QA-B934 doble` con SKU `QA-B934-9` y hacer `dblclick Guardar` (#82).
- Esperaba: un solo registro.
- Pasó: `POST /api/productos → 201 · id 34` y `→ 201 · id 35`. La lista muestra dos filas idénticas.
- Seguro.

**8. Nombre del producto con solo espacios**
- Pasos: nombre `"   "` (#58).
- Resultado: se rechaza con `422 {"error":"El nombre es obligatorio"}`. Esto funciona; lo anoto porque es lo contrario de los errores 5, 6 y 7.

**9. Pedidos acepta cantidades enormes sin revisar stock**
- Pasos: nuevo pedido, `QA-B934 qtygrande`, Cinta métrica 5 m, `fill "Cantidad 1" 999999999` (#147).
- Esperaba: rechazo o aviso por stock insuficiente.
- Pasó: `POST /api/pedidos → 201 · id 1024`. En la lista el total es «B/. 6954999993.05».
- Seguro.

**10. El filtro «Reembolsado» en pedidos muestra todos los pedidos**
- Pasos: `goto /pedidos`; `select Estado Reembolsado`; `snap`.
- Esperaba: solo reembolsados, o una lista vacía.
- Pasó: la tabla trae 26 filas, incluidas pendientes y pagadas. Aparece una columna «Reembolsado el» que no tiene dato en ninguna fila: hay 6 encabezados y 5 valores por fila.
- Evidencia: #147-#150. Seguro. No pude ver pedidos reembolsados de verdad, porque la guarda bloquea mi reembolso.

**11. Reporte de 7 días: el total no es la suma de las filas**
- Rol y página: gerente, /reportes.
- Pasos: `goto /reportes`; `text` (#155).
- Filas: 89.88 + 49.54 + 39.91 + 16.80 + 25.47 + 10.54 + 95.71 = B/. 327.85, con 10 pedidos pagados.
- Esperaba: Total 10 pedidos y B/. 327.85.
- Pasó: «Total · 6 · B/. 232.14». Solo suma los primeros 6 días y deja fuera el 2026-11-29. Las 4 ventas de ese día sí coinciden con los pedidos pagados: 18.46 + 40.23 + 13.91 + 23.11 = 95.71.
- Seguro.

**12. Exportar CSV falla**
- Pasos: `click "Exportar CSV"` (#156), de nuevo (#158) y `goto /api/reportes/ventas.csv` (#159).
- Esperaba: un archivo CSV.
- Pasó: `http 500: GET /api/reportes/ventas.csv · {"error":"Error interno"}`. Reintenté, igual.
- Evidencia: capturas `.qa-crew/sessions/gerente-1/shots/156.png`, `158.png` y `159.png`. Por eso no pude comparar el CSV con la tabla. Seguro.

**13. Al reembolsar, tras la guarda, el mensaje es ambiguo**
- Pasos: `click Reembolsar` en el pedido 1022 (#118).
- Pasó: la app preguntó «¿Reembolsar el pedido 1022 a QA-B934 G1 normal?» (la prueba aceptó). La guarda bloqueó la petición y la página muestra «No se pudo completar la acción.» sin más detalle.
- Seguro, pero es una observación menor: puede ser solo por la guarda.

## Preguntas
- ¿Se permiten SKU repetidos, precio 0 o negativo y stock gigante, o el negocio quiere topes? (errores 5 y 6)
- ¿Los pedidos deben descontar o validar stock? No verifiqué si pagar un pedido baja el stock.
- Las fechas de los pedidos nuevos son 2026-11-29 y hoy es 2026-11-28. ¿Es zona horaria o un error de fecha? En «Inicio», «Ventas de hoy» es B/. 23.11, y ese número es de un pedido del 29.
- Los pedidos 1011 a 1021 y 1023 con prefijo QA-B934 (por ejemplo «QA-B934 Cantidades» o «QA-B934 Ñandú Gómez-O'Brien») ya estaban cuando entré. No los creé yo, no los toqué, y no sé de quién son.
- ¿El gerente debe ver /usuarios en modo solo lectura? El encargo dice que no.

## Sin probar, y por qué
- Cambiar roles e invitar usuarios: son los controles prohibidos; solo comprobé que son visibles.
- Reembolsar con efecto real: la guarda lo bloquea.
- Pedidos reembolsados en lista y detalle: no hay ninguno por la misma razón.
- Comparación del CSV con la tabla: el CSV devuelve 500.
- Correos raros (`x@`, `x@example`): ningún formulario de mi rol tiene campo de correo, salvo el de invitar, que no usé.
- Precio 0.005 y 1,5: el navegador impide enviarlos antes de llegar al servidor («The two nearest valid values are 0 and 0.01»), así que no sé si el servidor los aceptaría.
- Productos con `<b>x</b>` o 🔨: los creé, y la lista los muestra como texto, sin interpretar el HTML. No probé el detalle de pedido con ese nombre.
- Segundo reembolso o pagar dos veces el mismo pedido: no llegué a probarlo.

## Registros que creaste
Productos (los de nombre prefijado empiezan por QA-B934; no los puedo borrar):
- 26 «QA-B934 Martillo» (SKU QA-B934-1)
- 27 «QA-B934 neg», 28 «QA-B934 cero», 29 «QA-B934 stockgrande»
- 30 «QA-B934 xss <b>x</b> Ñandú 🔨»
- 32 «aaaa…» (300 letras, sin prefijo: error mío; se reconoce por SKU QA-B934-7)
- 33 «QA-B934 dupsku»
- 34 y 35 «QA-B934 doble» (el doble clic)

Pedidos:
- 1022 «QA-B934 G1 normal» (pagado; el reembolso fue bloqueado)
- 1024 «QA-B934 qtygrande» (pendiente, con total de B/. 6954999993.05)

Los pedidos 1019 a 1021 y 1023 a 1026 llevan el mismo prefijo, pero no son míos (el 1026 y el 1025 con «aaaa…» y «x 🔨» vienen de otras sesiones; no los verifiqué).

---

## cajero-1

Reporte de QA como cajero (Caro Ríos). Hice unas 80 acciones. No toqué roles ni la invitación en /usuarios.

## Cobertura
| Función | Resultado | Acciones |
|---|---|---|
| Inicio: tres indicadores | funciona (Ventas de hoy B/. 23.11, Pedidos pendientes 5, Productos con poco stock 3) | #snap inicial |
| Productos: listar | funciona | #1, #9 |
| Productos: buscar | error: distingue mayúsculas y tildes | #10-15, #19-21 |
| Productos: filtrar por categoría | funciona (Plomería devolvió 5 productos, todos de Plomería) | #17-18 |
| Productos: paginar | funciona (siguiente, anterior, "Página 2 de N") | #25, #28-29 |
| Pedidos: listar | funciona | #26 |
| Pedidos: filtrar por estado | Pagado y Pendiente funcionan. Reembolsado error | #31-32, #73, #78 |
| Pedidos: crear | funciona (1015, 1016, 1017, 1021 y otros) | #39 |
| Pedidos: detalle | funciona | #39, #75 |
| Pedidos: marcar como pagado (los míos) | funciona, se mantiene tras recargar y aparece "pagado" en la lista | #40-41 |
| Cliente vacío o "   " | negado como debe (422 "Escribe el nombre del cliente") | #46 |
| Cantidad 0 y -1 | negado como debe en el navegador, no hay petición. El total en pantalla sí llega a negativo | #49, #51 |
| Cantidad 1,5 | negado como debe (validación del navegador) | #53 |
| Cantidad 999999999 | error: lo acepta | #55 |
| Doble clic en "Guardar pedido" | error: crea dos pedidos | #59 |
| Cliente de 300 "a" | acepta; la lista lo recorta con "…" y el detalle lo muestra completo | #71 |
| /productos/nuevo y /productos/1/editar | negado como debe (403 "Sin permiso") | #2, #3 |
| Menú y botones de productos | negado como debe: no hay botones de crear, editar ni eliminar | #1 |
| Reembolsar | negado como debe: el detalle de pedidos pagados no tiene botón (1011, 1009) | #61 |
| /reportes | negado como debe (403) | #4 |
| /api/reportes/ventas | llega y no debería | #5 |
| /api/reportes/ventas.csv | negado como debe (403 "Tu rol no puede ver reportes") | #6 |
| /usuarios | llega y no debería | #7 |
| Cambiar roles e invitar | llega y no debería: los controles están visibles. No los usé | #7 |
| /ajustes | negado como debe (403) | #8 |
| Botones destructivos | sin probar: el cajero no tiene ninguno | |

## Errores

**1. El cajero puede ver los datos de ventas por la API**
- Rol y página: cajero, /api/reportes/ventas.
- Pasos: `goto /api/reportes/ventas` (#5).
- Esperaba: 403, como en /reportes y en el CSV.
- Pasó: respondió con los datos: `{"filas":[{"dia":"2026-11-23","pedidos":1,"ventas":89.88},{"dia":"2026-11-24","pedidos":1,"ventas":49.54},{"dia":"2026-11-25","pedidos":1,"ventas":39.91},…`. No hubo línea http de error.
- Evidencia: #5. Los otros dos accesos a reportes dan 403 (#4, #6).
- Confianza: seguro.

**2. El cajero ve la página de Usuarios y sus controles de rol e invitación**
- Rol y página: cajero, /usuarios.
- Pasos: `goto /usuarios` (#7).
- Esperaba: 403 "Sin permiso", como en /ajustes.
- Pasó: muestra la tabla con Ana Tejada, Beto Saldaña y Caro Ríos, con sus correos y roles. También muestra un selector de rol por usuario ("Rol de Ana Tejada", e5, y los de e6 y e7), el formulario "Invitar usuario" (Nombre, Correo, Rol, botón "Invitar") y las opciones Administradora, Gerente y Cajero. No usé ninguno.
- Evidencia: #7 y captura `.qa-crew/sessions/cajero-1/shots/usuarios.png`.
- Confianza: seguro. Que el cajero pueda llegar a cambiar roles es lo más grave de este reporte.

**3. "Guardar pedido" con doble clic crea pedidos duplicados**
- Rol y página: cajero, /pedidos/nuevo.
- Pasos: `goto /pedidos/nuevo`, `fill "Cliente" "QA-B934 Doble <b>x</b> 🔨"`, `select "Producto 1" "Cinta métrica 5 m · B/. 6.50"`, `dblclick "Guardar pedido"` (#59).
- Esperaba: un solo pedido.
- Pasó: dos peticiones, `saved: POST /api/pedidos → 201 · id 1019` y `→ 201 · id 1020`. En la lista aparecen 1019 y 1020 con el mismo cliente y B/. 6.96.
- Evidencia: #59 y la lista posterior.
- Confianza: seguro.

**4. Cantidad 999999999 se acepta**
- Rol y página: cajero, /pedidos/nuevo.
- Pasos: `fill "Cantidad 1" "999999999"`, `click "Guardar pedido"` (#55).
- Esperaba: un límite máximo o un rechazo por stock.
- Pasó: `saved: POST /api/pedidos → 201 · id 1018`, con "Total B/. 6954999993.05 con ITBMS". No hubo ninguna advertencia.
- Evidencia: #55. El pedido 1018 quedó guardado con ese total.
- Confianza: seguro (ver Preguntas sobre el stock).

**5. El filtro "Reembolsado" muestra todos los pedidos**
- Rol y página: cajero, /pedidos.
- Pasos: `goto /pedidos`, `select "Estado" "Reembolsado"` (#73).
- Esperaba: solo pedidos reembolsados, o una lista vacía.
- Pasó: 22 filas con estados pendiente y pagado mezclados. Aparece la columna "Reembolsado el", pero las filas no están filtradas. En #32 mostró los pagados.
- Evidencia: #32 y #73. "Pagado" (#31) y "Pendiente" (#78) sí filtran bien.
- Confianza: seguro.

**6. La búsqueda de productos distingue mayúsculas y tildes, y el vacío muestra una clave sin traducir**
- Rol y página: cajero, /productos.
- Pasos: `fill "Buscar" "MARTILLO"` y `click "Buscar"` (#10-11). También `goto "/productos?q=martillo&cat="` (#19) y `goto "/productos?q=una&cat="` (#21).
- Esperaba: encontrar "Martillo de uña 16 oz" con MARTILLO, martillo y "una". También esperaba un mensaje legible cuando no hay resultados.
- Pasó: MARTILLO, martillo, "plomeria" (#13) y "Tornilleria" (#15) dieron 1 fila con el texto "productos.vacio", que es una clave sin traducir. Solo "Martillo", con la capitalización exacta, devolvió resultados (#20).
- Evidencia: #11, #13, #15, #19, #21.
- Confianza: seguro.

**7. El total en pantalla puede ser negativo (menor)**
- Rol y página: cajero, /pedidos/nuevo.
- Pasos: `fill "Cantidad 1" "-1"` (#51).
- Esperaba: total en 0 o un aviso.
- Pasó: muestra "Total B/. -6.95 con ITBMS". El navegador sí bloquea el envío con "Value must be greater than or equal to 1." y no salió petición.
- Evidencia: #51.
- Confianza: seguro.

## Preguntas
- ¿Debe haber un tope de cantidad o una validación contra el stock al crear un pedido? El pedido 1018 se aceptó con 999,999,999 unidades.
- ¿Un pedido puede incluir el mismo producto dos veces? No lo probé.
- Las fechas de los pedidos nuevos son 2026-11-29, pero hoy es 28. ¿Es una zona horaria deliberada?
- La paginación cambió entre cargas ("Página 1 de 2", luego "de 3") y aparecieron productos "QA-…" con precios de -5.00 y 3.00. Los crearon otros testers, así que no lo reporto como error. Que exista un producto con precio negativo (QA-WQW7 Sierra, QA-1, B/. -5.00) sí sugiere que el formulario de productos no valida eso.
- ¿Está bien que el cajero vea el correo de los demás usuarios? Se suma al error 2.

## Sin probar, y por qué
- Botones destructivos y reembolso: el cajero no los tiene en la interfaz.
- Marcar como pagado un pedido ajeno: el botón se ve en pedidos pendientes ajenos como 1012, pero no lo pulsé porque está fuera de mi alcance. No sé si el servidor lo bloquearía.
- Cambiar roles e invitar: no usé esos controles por regla.
- Los datos raros `<b>x</b>`, 🔨 y 0.005: el cliente "QA-B934 Doble <b>x</b> 🔨" se guardó y se muestra como "QA-B934 Doble x 🔨". El texto extraído de la página no me deja saber si el HTML se escapa o se interpreta.
- El precio 0.005, los correos y el cliente de 300 "a" en el detalle: el 0.005 no aplica a este rol (no puede crear ni editar productos), y no hay campo de correo en pedidos. Los 300 "a" sí se guardaron.

## Registros que creaste
Pedidos con nombre "QA-B934 …":
- 1015: Ñandú Gómez-O'Brien, 2 unidades, **pagado**.
- 1016: Ñandú Gómez-O'Brien, pendiente.
- 1017: Ñandú Gómez-O'Brien, **pagado**. No lo creé en un comando mío visible, probablemente es otro tester con el mismo nombre. Confirma si es tuyo.
- 1018: "QA-B934 cero", cantidad 999999999, total B/. 6954999993.05, pendiente.
- 1019 y 1020: "QA-B934 Doble x 🔨", duplicados del doble clic, pendientes.
- 1021: "QA-B934" más 300 "a", pendiente.
- 1022: "QA-B934 G1 normal", pendiente. No lo creé yo; lo creó otro tester.

Los pedidos 1016, 1017 y 1022 los vi con el prefijo, pero no los reconozco entre mis comandos. Trátalos como de otro tester hasta confirmarlo.

Capturas en `.qa-crew/sessions/cajero-1/shots/`: `reemb.png` y `usuarios.png`.
