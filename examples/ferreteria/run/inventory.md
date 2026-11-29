# Inventario · Ferretería El Tornillo

| Área | Función | admin | gerente | cajero | Dónde se controla |
|---|---|---|---|---|---|
| Inicio | Ver ventas de hoy, pedidos pendientes y poco stock | sí | sí | sí | sesión |
| Productos | Listar, buscar, filtrar por categoría, paginar | sí | sí | sí | sesión |
| Productos | Crear un producto | sí | sí | no | servidor (`puede.productosEditar`) |
| Productos | Editar un producto | sí | sí | no | servidor |
| Productos | Eliminar un producto | sí | no | no | servidor (`puede.productosEliminar`) |
| Pedidos | Listar y filtrar por estado | sí | sí | sí | sesión |
| Pedidos | Crear un pedido con varias líneas | sí | sí | sí | sesión |
| Pedidos | Ver el detalle de un pedido | sí | sí | sí | sesión |
| Pedidos | Marcar como pagado | sí | sí | sí | sesión |
| Pedidos | Reembolsar | sí | sí | no | servidor (`puede.reembolsar`) |
| Reportes | Ver ventas de los últimos 7 días | sí | sí | no | página: servidor · `/api/reportes/ventas`: **solo sesión** |
| Reportes | Exportar CSV | sí | sí | no | servidor |
| Usuarios | Ver usuarios | sí | no | no | **solo la interfaz (menú)** |
| Usuarios | Cambiar el rol de un usuario | sí | no | no | **solo sesión** (`/api/usuarios/:id/rol`) |
| Usuarios | Invitar un usuario | sí | no | no | servidor |
| Ajustes | Cambiar nombre de la tienda e ITBMS | sí | no | no | servidor |
