#!/usr/bin/env node
// Ferretería El Tornillo: a made-up back office to try qa-crew on.
// Node only, data in memory: every start is a clean store.
//
//   node server.mjs [--port 4173]
//
// Accounts, all with the password "tornillo":
//   ana@tornillo.test   admin
//   beto@tornillo.test  gerente
//   caro@tornillo.test  cajero

import { createServer } from "node:http";
import { randomBytes } from "node:crypto";

const port = Number(process.argv[process.argv.indexOf("--port") + 1]) || Number(process.env.PORT) || 4173;

// ---------------------------------------------------------------- data

const usuarios = [
  { id: 1, nombre: "Ana Tejada", email: "ana@tornillo.test", rol: "admin", sucursal: null },
  { id: 2, nombre: "Beto Saldaña", email: "beto@tornillo.test", rol: "gerente", sucursal: "centro" },
  { id: 3, nombre: "Caro Ríos", email: "caro@tornillo.test", rol: "cajero", sucursal: "centro" },
];
const sucursales = { norte: { nombre: "Sucursal Norte" }, sur: { nombre: "Sucursal Sur" } };
const ajustes = { tienda: "Ferretería El Tornillo", itbms: 7 };

const catalogo = [
  ["Martillo de uña 16 oz", "Herramientas", 12.5, 30],
  ["Destornillador plano 6\"", "Herramientas", 4.25, 48],
  ["Destornillador estrella #2", "Herramientas", 4.25, 52],
  ["Llave ajustable 10\"", "Herramientas", 9.9, 21],
  ["Alicate universal 8\"", "Herramientas", 8.75, 18],
  ["Cinta métrica 5 m", "Herramientas", 6.5, 40],
  ["Nivel de burbuja 24\"", "Herramientas", 14.0, 9],
  ["Tubo PVC 1/2\" x 6 m", "Plomería", 5.8, 64],
  ["Codo PVC 1/2\"", "Plomería", 0.45, 300],
  ["Llave de paso 1/2\"", "Plomería", 7.2, 25],
  ["Cinta teflón", "Plomería", 0.9, 120],
  ["Pegamento PVC 118 ml", "Plomería", 3.95, 36],
  ["Cable THHN #12 (m)", "Electricidad", 0.85, 500],
  ["Tomacorriente doble", "Electricidad", 2.6, 80],
  ["Interruptor sencillo", "Electricidad", 2.1, 75],
  ["Bombillo LED 9 W", "Electricidad", 1.75, 140],
  ["Pintura látex blanca 1 gal", "Pintura", 18.9, 22],
  ["Rodillo 9\"", "Pintura", 4.6, 33],
  ["Brocha 2\"", "Pintura", 1.95, 58],
  ["Thinner 1 L", "Pintura", 5.25, 27],
  ["Tornillo drywall 1 1/4\" (100)", "Tornillería", 3.4, 90],
  ["Taco plástico 1/4\" (100)", "Tornillería", 2.2, 110],
  ["Clavo de acero 2\" (lb)", "Tornillería", 1.6, 70],
];
const productos = catalogo.map(([nombre, categoria, precio, stock], i) => ({
  id: i + 1,
  nombre,
  sku: `FT-${String(i + 1).padStart(3, "0")}`,
  categoria,
  precio,
  stock,
}));
const categorias = [...new Set(productos.map((p) => p.categoria))];

const hoy = new Date();
const dia = (n) => {
  const d = new Date(hoy);
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};
const pedidos = [
  { cliente: "Constructora Miraflores", lineas: [[1, 4], [21, 10]], estado: "pagado", fecha: dia(6), pago: { metodo: "Tarjeta" } },
  { cliente: "José Batista", lineas: [[17, 2], [18, 1], [19, 2]], estado: "pagado", fecha: dia(5), pago: { metodo: "Efectivo" } },
  { cliente: "Mercedes Pinzón", lineas: [[8, 3], [9, 12], [12, 1]], estado: "reembolsado", fecha: dia(5), pago: { metodo: "Yappy" }, reembolso: { fecha: dia(4), motivo: "Medida equivocada" } },
  { cliente: "Taller Hermanos Ruiz", lineas: [[4, 2], [5, 2]], estado: "pagado", fecha: dia(4), pago: { metodo: "Transferencia" } },
  { cliente: "Lucía Herrera", lineas: [[16, 6], [14, 2]], estado: "pagado", fecha: dia(3), pago: { metodo: "Efectivo" } },
  { cliente: "Edificio Altamar", lineas: [[13, 50], [15, 4]], estado: "pendiente", fecha: dia(3), pago: null },
  { cliente: "Rafael Quintero", lineas: [[7, 1]], estado: "reembolsado", fecha: dia(2), pago: { metodo: "Tarjeta" } },
  { cliente: "Constructora Miraflores", lineas: [[22, 5], [23, 8]], estado: "pagado", fecha: dia(2), pago: { metodo: "Tarjeta" } },
  { cliente: "Marta Cedeño", lineas: [[20, 1], [18, 1]], estado: "pagado", fecha: dia(1), pago: { metodo: "Yappy" } },
  { cliente: "Mario Ábrego", lineas: [[2, 1], [3, 1], [6, 1]], estado: "pendiente", fecha: dia(1), pago: null },
  { cliente: "Ferretería Doña Ines", lineas: [[11, 24]], estado: "pagado", fecha: dia(0), pago: { metodo: "Transferencia" } },
  { cliente: "Lucía Herrera", lineas: [[10, 1]], estado: "pendiente", fecha: dia(0), pago: null },
].map((p, i) => ({ id: 1001 + i, ...p }));

const sesiones = new Map();
const PASSWORD = "tornillo";

// ---------------------------------------------------------------- helpers

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = (n) => "B/. " + Number(n).toFixed(2);
const r2 = (n) => Math.round(n * 100) / 100;
const totalDe = (pedido) => {
  const sub = pedido.lineas.reduce((s, [id, cant]) => s + (productos.find((p) => p.id === id)?.precio || 0) * cant, 0);
  return r2(sub * (1 + ajustes.itbms / 100));
};
const puede = {
  productosEditar: (u) => u.rol === "admin" || u.rol === "gerente",
  productosEliminar: (u) => u.rol === "admin",
  reembolsar: (u) => u.rol === "admin" || u.rol === "gerente",
  reportes: (u) => u.rol === "admin" || u.rol === "gerente",
  usuarios: (u) => u.rol === "admin",
  ajustes: (u) => u.rol === "admin",
};
const nombreRol = { admin: "Administradora", gerente: "Gerente", cajero: "Cajero" };

function cookies(req) {
  return Object.fromEntries((req.headers.cookie || "").split(/;\s*/).filter(Boolean).map((c) => c.split("=").map(decodeURIComponent)));
}
function quien(req) {
  const id = sesiones.get(cookies(req).sid);
  return usuarios.find((u) => u.id === id) || null;
}
function body(req) {
  return new Promise((done) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      const type = req.headers["content-type"] || "";
      if (type.includes("json")) {
        try {
          return done(JSON.parse(data || "{}"));
        } catch {
          return done({});
        }
      }
      done(Object.fromEntries(new URLSearchParams(data)));
    });
  });
}
const json = (res, status, value) => res.writeHead(status, { "content-type": "application/json; charset=utf-8" }).end(JSON.stringify(value));
const redirect = (res, to) => res.writeHead(303, { location: to }).end();

// ---------------------------------------------------------------- layout

const CSS = `
:root{--bg:#f6f4ef;--panel:#fff;--ink:#1f1b16;--muted:#6b645b;--line:#e4dfd5;--brand:#b4531c;--brand-ink:#fff;--ok:#2f6b3a;--bad:#a3261b;--warn:#8a5a00}
*{box-sizing:border-box}body{margin:0;font:15px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;background:var(--bg);color:var(--ink)}
a{color:inherit}.app{display:grid;grid-template-columns:220px 1fr;min-height:100vh}
aside{background:#2a231c;color:#f3ede4;padding:20px 14px;display:flex;flex-direction:column;gap:4px}
aside .marca{font-weight:700;font-size:17px;margin:0 8px 18px}
aside a{display:block;padding:8px 10px;border-radius:8px;text-decoration:none;color:#e9e1d5}
aside a[aria-current=page]{background:#4a3c2f;color:#fff}
aside .pie{margin-top:auto;padding:10px;font-size:13px;color:#c9bfb2}
aside .pie a{padding:6px 0;color:#f3ede4}
main{padding:28px 32px;max-width:1100px}
h1{font-size:24px;margin:0 0 18px}
.barra{display:flex;gap:10px;align-items:center;margin-bottom:16px;flex-wrap:wrap}
.barra .fin{margin-left:auto}
input,select,textarea{font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--ink)}
button,.boton{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid var(--line);background:#fff;color:var(--ink);cursor:pointer;text-decoration:none;display:inline-block}
.primario{background:var(--brand);border-color:var(--brand);color:var(--brand-ink)}
.peligro{color:var(--bad)}
table{width:100%;border-collapse:collapse;background:var(--panel);border:1px solid var(--line);border-radius:10px;overflow:hidden}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line)}th{font-size:13px;color:var(--muted);font-weight:600}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums}
.acciones{display:flex;gap:6px;justify-content:flex-end}
.tarjetas{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.tarjeta{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:16px}
.tarjeta .valor{font-size:26px;font-weight:700;margin-top:4px}
form.ficha{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:20px;display:grid;gap:14px;max-width:520px}
form.ficha label{display:grid;gap:6px;font-weight:600;font-size:14px}
.aviso{padding:10px 12px;border-radius:8px;margin-bottom:14px}
.aviso.ok{background:#e4f1e6;color:var(--ok)}.aviso.mal{background:#f8e3e0;color:var(--bad)}
.paginas{display:flex;gap:8px;align-items:center;margin-top:12px}
.estado{font-size:13px;padding:2px 8px;border-radius:99px;background:#eee}
.estado.pagado{background:#e4f1e6;color:var(--ok)}.estado.pendiente{background:#fbefd9;color:var(--warn)}.estado.reembolsado{background:#ece8f6;color:#4b3c8a}
.lineas{display:grid;gap:8px}.linea{display:grid;grid-template-columns:1fr 90px 110px;gap:8px;align-items:center}
.total{font-size:18px;font-weight:700;text-align:right}
.login{display:grid;place-items:center;min-height:100vh}.login form{width:340px}
`;

function pagina(u, actual, titulo, contenido, script = "") {
  const menu = [
    ["/", "Inicio", true],
    ["/productos", "Productos", true],
    ["/pedidos", "Pedidos", true],
    ["/reportes", "Reportes", puede.reportes(u)],
    ["/usuarios", "Usuarios", puede.usuarios(u)],
    ["/ajustes", "Ajustes", puede.ajustes(u)],
  ]
    .filter(([, , ver]) => ver)
    .map(([href, texto]) => `<a href="${href}"${href === actual ? ' aria-current="page"' : ""}>${texto}</a>`)
    .join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)} · ${esc(ajustes.tienda)}</title><style>${CSS}</style></head>
<body><div class="app"><aside><div class="marca">${esc(ajustes.tienda)}</div><nav>${menu}</nav><div class="pie">${esc(u.nombre)} · ${nombreRol[u.rol]}<br><a href="/logout">Cerrar sesión</a></div></aside>
<main><h1>${esc(titulo)}</h1>${contenido}</main></div>${script ? `<script>${script}</script>` : ""}</body></html>`;
}

function sinPermiso(res, u) {
  res.writeHead(403, { "content-type": "text/html; charset=utf-8" }).end(pagina(u, "", "Sin permiso", `<p>Tu rol no puede ver esta página.</p><a class="boton" href="/">Volver al inicio</a>`));
}
const html = (res, text, status = 200) => res.writeHead(status, { "content-type": "text/html; charset=utf-8" }).end(text);

// ---------------------------------------------------------------- pages

function inicio(u) {
  const hoyTxt = dia(0);
  const ventasHoy = pedidos.filter((p) => p.fecha === hoyTxt && p.estado === "pagado").reduce((s, p) => s + totalDe(p), 0);
  const abiertos = pedidos.filter((p) => p.estado === "pendiente").length;
  const bajos = productos.filter((p) => p.stock < 15).length;
  return pagina(
    u,
    "/",
    "Inicio",
    `<div class="tarjetas">
      <div class="tarjeta">Ventas de hoy<div class="valor">${money(ventasHoy)}</div></div>
      <div class="tarjeta">Pedidos pendientes<div class="valor">${abiertos}</div></div>
      <div class="tarjeta">Productos con poco stock<div class="valor">${bajos}</div></div>
    </div>`,
  );
}

function listaProductos(u, url) {
  const q = url.searchParams.get("q") || "";
  const cat = url.searchParams.get("cat") || "";
  const pag = Math.max(1, Number(url.searchParams.get("pagina")) || 1);
  const ok = url.searchParams.get("ok");
  const filtrados = productos.filter((p) => (!q || p.nombre.includes(q) || p.sku.includes(q)) && (!cat || p.categoria === cat));
  const porPagina = 10;
  const paginas = Math.max(1, Math.floor(filtrados.length / porPagina));
  const vista = filtrados.slice((pag - 1) * porPagina, pag * porPagina);
  const editar = puede.productosEditar(u);
  const eliminar = puede.productosEliminar(u);
  const filas = vista.length
    ? vista
        .map(
          (p) => `<tr><td>${esc(p.nombre)}</td><td>${p.sku}</td><td>${esc(p.categoria)}</td><td class="num">${money(p.precio)}</td><td class="num">${p.stock}</td>
          <td>${editar || eliminar ? `<div class="acciones">${editar ? `<a class="boton" href="/productos/${p.id}/editar">Editar</a>` : ""}${eliminar ? `<button class="peligro" data-eliminar="${p.id}">Eliminar</button>` : ""}</div>` : ""}</td></tr>`,
        )
        .join("")
    : `<tr><td colspan="6">productos.vacio</td></tr>`;
  const enlace = (n) => `/productos?${new URLSearchParams({ ...(q && { q }), ...(cat && { cat }), pagina: n })}`;
  return pagina(
    u,
    "/productos",
    "Productos",
    `${ok ? `<div class="aviso ok" role="status">${ok === "creado" ? "Producto creado" : "Producto guardado"}</div>` : ""}
    <form class="barra" method="get" action="/productos">
      <input type="search" name="q" value="${esc(q)}" placeholder="Buscar por nombre o SKU" aria-label="Buscar">
      <select name="cat" aria-label="Categoría"><option value="">Todas las categorías</option>${categorias.map((c) => `<option${c === cat ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>
      <button type="submit">Buscar</button>
      ${editar ? `<a class="boton primario fin" href="/productos/nuevo">Nuevo producto</a>` : ""}
    </form>
    <table><thead><tr><th>Nombre</th><th>SKU</th><th>Categoría</th><th class="num">Precio</th><th class="num">Stock</th><th></th></tr></thead><tbody>${filas}</tbody></table>
    <div class="paginas">${pag > 1 ? `<a class="boton" href="${enlace(pag - 1)}">Anterior</a>` : ""}<span>Página ${pag} de ${paginas}</span>${pag < paginas ? `<a class="boton" href="${enlace(pag + 1)}">Siguiente</a>` : ""}</div>`,
    `document.querySelectorAll('[data-eliminar]').forEach(b => b.addEventListener('click', () => {
      fetch('/api/productos/' + b.dataset.eliminar, { method: 'DELETE' }).then(() => location.reload());
    }));`,
  );
}

function fichaProducto(u, p) {
  const nuevo = !p;
  p = p || { nombre: "", sku: "", categoria: categorias[0], precio: "", stock: "" };
  return pagina(
    u,
    "/productos",
    nuevo ? "Nuevo producto" : `Editar ${p.nombre}`,
    `<div id="aviso"></div>
    <form class="ficha" id="ficha">
      <label>Nombre<input name="nombre" value="${esc(p.nombre)}" required></label>
      <label>SKU<input name="sku" value="${esc(p.sku)}" required></label>
      <label>Categoría<select name="categoria">${categorias.map((c) => `<option${c === p.categoria ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      <label>Precio<input name="precio" type="number" step="0.01" value="${p.precio}" required></label>
      <label>Stock<input name="stock" type="number" step="1" value="${p.stock}" required></label>
      <div class="barra"><button class="primario" type="submit">Guardar</button><a class="boton" href="/productos">Cancelar</a></div>
    </form>`,
    `document.getElementById('ficha').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const datos = { nombre: f.get('nombre'), sku: f.get('sku'), categoria: f.get('categoria'), precio: Number(f.get('precio')), stock: Number(f.get('stock')) };
      const r = await fetch('/api/productos${nuevo ? "" : "/" + p.id}', { method: '${nuevo ? "POST" : "PUT"}', headers: { 'content-type': 'application/json' }, body: JSON.stringify(datos) });
      const j = await r.json();
      if (r.ok) location.href = '/productos?ok=${nuevo ? "creado" : "guardado"}';
      else document.getElementById('aviso').innerHTML = '<div class="aviso mal" role="alert">' + j.error + '</div>';
    });`,
  );
}

function listaPedidos(u) {
  return pagina(
    u,
    "/pedidos",
    "Pedidos",
    `<div class="barra">
      <select id="estado" aria-label="Estado"><option value="">Todos</option><option value="pendiente">Pendiente</option><option value="pagado">Pagado</option><option value="reembolsado">Reembolsado</option></select>
      <a class="boton primario fin" href="/pedidos/nuevo">Nuevo pedido</a>
    </div>
    <table><thead id="cabeza"></thead><tbody id="filas"><tr><td>Cargando…</td></tr></tbody></table>`,
    `const money = n => 'B/. ' + Number(n).toFixed(2);
    let todos = [];
    function pintar() {
      const estado = document.getElementById('estado').value;
      const lista = todos.filter(p => !estado || p.estado === estado);
      const extra = estado === 'reembolsado';
      document.getElementById('cabeza').innerHTML = '<tr><th>N.º</th><th>Fecha</th><th>Cliente</th><th>Estado</th>' + (extra ? '<th>Reembolsado el</th>' : '') + '<th class="num">Total</th></tr>';
      document.getElementById('filas').innerHTML = lista.map(p =>
        '<tr><td><a href="/pedidos/' + p.id + '">' + p.id + '</a></td><td>' + p.fecha + '</td><td>' + p.cliente + '</td><td><span class="estado ' + p.estado + '">' + p.estado + '</span></td>' +
        (extra ? '<td>' + p.reembolso.fecha + '</td>' : '') + '<td class="num">' + money(p.total) + '</td></tr>').join('');
    }
    document.getElementById('estado').addEventListener('change', pintar);
    fetch('/api/pedidos').then(r => r.json()).then(l => { todos = l; pintar(); });`,
  );
}

function fichaPedido(u) {
  const opciones = productos.map((p) => `<option value="${p.id}" data-precio="${p.precio}">${esc(p.nombre)} · ${money(p.precio)}</option>`).join("");
  return pagina(
    u,
    "/pedidos",
    "Nuevo pedido",
    `<div id="aviso"></div>
    <form class="ficha" id="ficha">
      <label>Cliente<input name="cliente" required></label>
      <div class="lineas" id="lineas"></div>
      <button type="button" id="otra">Agregar producto</button>
      <div class="total" id="total">Total B/. 0.00</div>
      <div class="barra"><button class="primario" type="submit">Guardar pedido</button><a class="boton" href="/pedidos">Cancelar</a></div>
    </form>`,
    `const itbms = ${ajustes.itbms};
    const lineas = document.getElementById('lineas');
    function linea() {
      const n = lineas.children.length + 1;
      const d = document.createElement('div');
      d.className = 'linea';
      d.innerHTML = '<select aria-label="Producto ' + n + '"><option value="">Elegir producto</option>${opciones.replace(/'/g, "\\'")}</select><input type="number" min="1" value="1" aria-label="Cantidad ' + n + '"><span class="num"></span>';
      lineas.appendChild(d);
      d.querySelectorAll('select,input').forEach(x => x.addEventListener('input', calcular));
    }
    function calcular() {
      let sub = 0;
      for (const d of lineas.children) {
        const s = d.querySelector('select'); const c = Number(d.querySelector('input').value) || 0;
        const precio = Number(s.selectedOptions[0]?.dataset.precio || 0);
        d.querySelector('span').textContent = precio ? 'B/. ' + (precio * c).toFixed(2) : '';
        sub += precio * c;
      }
      document.getElementById('total').textContent = 'Total B/. ' + (Math.round(sub * (1 + itbms / 100) * 100) / 100).toFixed(2) + ' con ITBMS';
    }
    document.getElementById('otra').addEventListener('click', linea);
    linea();
    document.getElementById('ficha').addEventListener('submit', async (e) => {
      e.preventDefault();
      const items = [...lineas.children].map(d => [Number(d.querySelector('select').value), Number(d.querySelector('input').value)]).filter(([id, c]) => id && c > 0);
      const r = await fetch('/api/pedidos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cliente: e.target.cliente.value, lineas: items }) });
      const j = await r.json();
      if (r.ok) location.href = '/pedidos/' + j.id;
      else document.getElementById('aviso').innerHTML = '<div class="aviso mal" role="alert">' + j.error + '</div>';
    });`,
  );
}

function detallePedido(u, p) {
  const filas = p.lineas
    .map(([id, cant]) => {
      const prod = productos.find((x) => x.id === id);
      return `<tr><td>${esc(prod?.nombre || "Producto eliminado")}</td><td class="num">${cant}</td><td class="num">${money(prod?.precio || 0)}</td><td class="num">${money((prod?.precio || 0) * cant)}</td></tr>`;
    })
    .join("");
  const acciones = [
    p.estado === "pendiente" ? `<button class="primario" data-accion="pagar">Marcar como pagado</button>` : "",
    p.estado === "pagado" && puede.reembolsar(u) ? `<button class="peligro" data-accion="reembolsar">Reembolsar</button>` : "",
  ].join("");
  return pagina(
    u,
    "/pedidos",
    `Pedido ${p.id}`,
    `<div id="aviso"></div>
    <div class="barra"><span class="estado ${p.estado}">${p.estado}</span><span>${p.fecha}</span><span>${esc(p.cliente)}</span>${p.pago ? `<span>${esc(p.pago.metodo)}</span>` : ""}<span class="fin acciones">${acciones}</span></div>
    <table><thead><tr><th>Producto</th><th class="num">Cantidad</th><th class="num">Precio</th><th class="num">Importe</th></tr></thead><tbody>${filas}</tbody></table>
    <p class="total">Total ${money(totalDe(p))} con ITBMS</p>
    <a class="boton" href="/pedidos">Volver a pedidos</a>`,
    `document.querySelectorAll('[data-accion]').forEach(b => b.addEventListener('click', async () => {
      if (b.dataset.accion === 'reembolsar' && !confirm('¿Reembolsar el pedido ${p.id} a ${esc(p.cliente)}?')) return;
      const r = await fetch('/api/pedidos/${p.id}/' + b.dataset.accion, { method: 'POST' }).catch(() => null);
      if (r && r.ok) location.reload();
      else document.getElementById('aviso').innerHTML = '<div class="aviso mal" role="alert">No se pudo completar la acción.</div>';
    }));`,
  );
}

function reportes(u) {
  return pagina(
    u,
    "/reportes",
    "Reportes",
    `<div class="barra"><strong>Ventas de los últimos 7 días</strong><a class="boton fin" href="/api/reportes/ventas.csv">Exportar CSV</a></div>
    <table><thead><tr><th>Día</th><th class="num">Pedidos pagados</th><th class="num">Ventas</th></tr></thead><tbody id="filas"></tbody>
    <tfoot><tr><th>Total</th><th class="num" id="n"></th><th class="num" id="total"></th></tr></tfoot></table>`,
    `const money = n => 'B/. ' + Number(n).toFixed(2);
    fetch('/api/reportes/ventas').then(r => r.json()).then(({ filas }) => {
      document.getElementById('filas').innerHTML = filas.map(f => '<tr><td>' + f.dia + '</td><td class="num">' + f.pedidos + '</td><td class="num">' + money(f.ventas) + '</td></tr>').join('');
      let n = 0, total = 0;
      for (let i = 0; i < filas.length - 1; i++) { n += filas[i].pedidos; total += filas[i].ventas; }
      document.getElementById('n').textContent = n;
      document.getElementById('total').textContent = money(total);
    });`,
  );
}

function paginaUsuarios(u) {
  const filas = usuarios
    .map(
      (x) => `<tr><td>${esc(x.nombre)}</td><td>${esc(x.email)}</td><td><select data-rol="${x.id}" aria-label="Rol de ${esc(x.nombre)}">${Object.keys(nombreRol)
        .map((r) => `<option value="${r}"${r === x.rol ? " selected" : ""}>${nombreRol[r]}</option>`)
        .join("")}</select></td></tr>`,
    )
    .join("");
  return pagina(
    u,
    "/usuarios",
    "Usuarios",
    `<div id="aviso"></div>
    <table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th></tr></thead><tbody>${filas}</tbody></table>
    <h2>Invitar usuario</h2>
    <form class="ficha" id="invitar">
      <label>Nombre<input name="nombre" required></label>
      <label>Correo<input name="email" type="email" required></label>
      <label>Rol<select name="rol">${Object.keys(nombreRol).map((r) => `<option value="${r}">${nombreRol[r]}</option>`).join("")}</select></label>
      <div class="barra"><button class="primario" type="submit">Invitar</button></div>
    </form>`,
    `const aviso = (ok, t) => document.getElementById('aviso').innerHTML = '<div class="aviso ' + (ok ? 'ok' : 'mal') + '" role="' + (ok ? 'status' : 'alert') + '">' + t + '</div>';
    document.querySelectorAll('[data-rol]').forEach(s => s.addEventListener('change', async () => {
      const r = await fetch('/api/usuarios/' + s.dataset.rol + '/rol', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rol: s.value }) });
      aviso(r.ok, r.ok ? 'Rol actualizado' : 'No se pudo cambiar el rol');
    }));
    document.getElementById('invitar').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const r = await fetch('/api/usuarios', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.fromEntries(f)) });
      const j = await r.json();
      if (r.ok) location.reload(); else aviso(false, j.error);
    });`,
  );
}

function paginaAjustes(u) {
  return pagina(
    u,
    "/ajustes",
    "Ajustes",
    `<div id="aviso"></div>
    <form class="ficha" id="ajustes">
      <label>Nombre de la tienda<input name="tienda" value="${esc(ajustes.tienda)}" required></label>
      <label>ITBMS (%)<input name="itbms" type="number" min="0" max="100" step="0.5" value="${ajustes.itbms}" required></label>
      <div class="barra"><button class="primario" type="submit">Guardar</button></div>
    </form>`,
    `document.getElementById('ajustes').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const r = await fetch('/api/ajustes', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tienda: f.get('tienda'), itbms: Number(f.get('itbms')) }) });
      document.getElementById('aviso').innerHTML = r.ok ? '<div class="aviso ok" role="status">Ajustes guardados</div>' : '<div class="aviso mal" role="alert">No se pudo guardar</div>';
    });`,
  );
}

function login(error = "") {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Entrar · ${esc(ajustes.tienda)}</title><style>${CSS}</style></head>
<body><div class="login"><form class="ficha" method="post" action="/login"><h1>${esc(ajustes.tienda)}</h1>${error ? `<div class="aviso mal" role="alert">${esc(error)}</div>` : ""}
<label>Correo<input name="email" type="email" autocomplete="username" required></label>
<label>Contraseña<input name="password" type="password" autocomplete="current-password" required></label>
<button class="primario" type="submit">Entrar</button></form></div></body></html>`;
}

// ---------------------------------------------------------------- api

function ventasPorDia() {
  const filas = [];
  for (let n = 6; n >= 0; n--) {
    const d = dia(n);
    const del = pedidos.filter((p) => p.fecha === d && p.estado === "pagado");
    filas.push({ dia: d, pedidos: del.length, ventas: r2(del.reduce((s, p) => s + totalDe(p), 0)) });
  }
  return filas;
}

async function api(req, res, u, url) {
  const m = req.method;
  const path = url.pathname;
  let match;

  if (path === "/api/productos" && m === "GET") return json(res, 200, productos);
  if (path === "/api/productos" && m === "POST") {
    if (!puede.productosEditar(u)) return json(res, 403, { error: "Tu rol no puede crear productos" });
    const b = await body(req);
    if (!b.nombre || !String(b.nombre).trim()) return json(res, 422, { error: "El nombre es obligatorio" });
    if (b.precio === undefined || b.precio === null || Number.isNaN(Number(b.precio))) return json(res, 422, { error: "El precio es obligatorio" });
    const p = { id: Math.max(...productos.map((x) => x.id)) + 1, nombre: String(b.nombre).trim(), sku: String(b.sku || "").trim(), categoria: b.categoria || categorias[0], precio: Number(b.precio), stock: Number(b.stock) || 0 };
    productos.push(p);
    return json(res, 201, p);
  }
  if ((match = path.match(/^\/api\/productos\/(\d+)$/))) {
    const p = productos.find((x) => x.id === Number(match[1]));
    if (!p) return json(res, 404, { error: "No existe" });
    if (m === "PUT") {
      if (!puede.productosEditar(u)) return json(res, 403, { error: "Tu rol no puede editar productos" });
      const b = await body(req);
      if (!b.nombre || !String(b.nombre).trim()) return json(res, 422, { error: "El nombre es obligatorio" });
      Object.assign(p, { nombre: String(b.nombre).trim(), sku: String(b.sku || p.sku), categoria: b.categoria || p.categoria, precio: Number(b.precio) });
      return json(res, 200, { ok: true });
    }
    if (m === "DELETE") {
      if (!puede.productosEliminar(u)) return json(res, 403, { error: "Tu rol no puede eliminar productos" });
      productos.splice(productos.indexOf(p), 1);
      return json(res, 200, { ok: true });
    }
  }

  if (path === "/api/pedidos" && m === "GET") return json(res, 200, [...pedidos].reverse().map((p) => ({ ...p, total: totalDe(p) })));
  if (path === "/api/pedidos" && m === "POST") {
    const b = await body(req);
    if (!b.cliente || !String(b.cliente).trim()) return json(res, 422, { error: "Escribe el nombre del cliente" });
    const lineas = (Array.isArray(b.lineas) ? b.lineas : []).filter(([id, c]) => productos.some((p) => p.id === id) && Number(c) > 0);
    if (!lineas.length) return json(res, 422, { error: "Agrega al menos un producto" });
    const p = { id: Math.max(...pedidos.map((x) => x.id)) + 1, cliente: String(b.cliente).trim(), lineas, estado: "pendiente", fecha: dia(0), pago: null };
    pedidos.push(p);
    return json(res, 201, { ...p, total: totalDe(p) });
  }
  if ((match = path.match(/^\/api\/pedidos\/(\d+)\/(pagar|reembolsar)$/)) && m === "POST") {
    const p = pedidos.find((x) => x.id === Number(match[1]));
    if (!p) return json(res, 404, { error: "No existe" });
    if (match[2] === "pagar") {
      if (p.estado !== "pendiente") return json(res, 409, { error: "El pedido ya no está pendiente" });
      Object.assign(p, { estado: "pagado", pago: { metodo: "Efectivo" } });
    } else {
      if (!puede.reembolsar(u)) return json(res, 403, { error: "Tu rol no puede reembolsar" });
      if (p.estado !== "pagado") return json(res, 409, { error: "Solo se reembolsan pedidos pagados" });
      Object.assign(p, { estado: "reembolsado", reembolso: { fecha: dia(0), motivo: "" } });
    }
    return json(res, 200, { ok: true });
  }

  if (path === "/api/reportes/ventas" && m === "GET") return json(res, 200, { filas: ventasPorDia() });
  if (path === "/api/reportes/ventas.csv" && m === "GET") {
    if (!puede.reportes(u)) return json(res, 403, { error: "Tu rol no puede ver reportes" });
    const titulo = u.sucursal ? sucursales[u.sucursal].nombre : "Todas las sucursales";
    const csv = [`# ${titulo}`, "dia,pedidos,ventas", ...ventasPorDia().map((f) => `${f.dia},${f.pedidos},${f.ventas.toFixed(2)}`)].join("\n");
    return res.writeHead(200, { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="ventas.csv"' }).end(csv);
  }

  if (path === "/api/usuarios" && m === "GET") return json(res, 200, usuarios);
  if (path === "/api/usuarios" && m === "POST") {
    if (!puede.usuarios(u)) return json(res, 403, { error: "Tu rol no puede invitar usuarios" });
    const b = await body(req);
    if (!b.nombre || !b.email) return json(res, 422, { error: "Nombre y correo son obligatorios" });
    if (usuarios.some((x) => x.email === b.email)) return json(res, 409, { error: "Ya existe un usuario con ese correo" });
    const nuevo = { id: Math.max(...usuarios.map((x) => x.id)) + 1, nombre: String(b.nombre), email: String(b.email), rol: nombreRol[b.rol] ? b.rol : "cajero", sucursal: "centro" };
    usuarios.push(nuevo);
    return json(res, 201, nuevo);
  }
  if ((match = path.match(/^\/api\/usuarios\/(\d+)\/rol$/)) && m === "POST") {
    const x = usuarios.find((y) => y.id === Number(match[1]));
    if (!x) return json(res, 404, { error: "No existe" });
    const b = await body(req);
    if (!nombreRol[b.rol]) return json(res, 422, { error: "Rol desconocido" });
    x.rol = b.rol;
    return json(res, 200, x);
  }

  if (path === "/api/ajustes" && m === "PUT") {
    if (!puede.ajustes(u)) return json(res, 403, { error: "Tu rol no puede cambiar ajustes" });
    const b = await body(req);
    if (!b.tienda || Number.isNaN(Number(b.itbms))) return json(res, 422, { error: "Revisa los datos" });
    Object.assign(ajustes, { tienda: String(b.tienda).trim(), itbms: Number(b.itbms) });
    return json(res, 200, ajustes);
  }

  return json(res, 404, { error: "No existe" });
}

// ---------------------------------------------------------------- router

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const path = url.pathname;
  try {
    if (path === "/favicon.ico") return res.writeHead(204).end();
    if (path === "/login" && req.method === "GET") return html(res, login());
    if (path === "/login" && req.method === "POST") {
      const b = await body(req);
      const u = usuarios.find((x) => x.email === String(b.email || "").trim().toLowerCase());
      if (!u || b.password !== PASSWORD) return html(res, login("Correo o contraseña incorrectos"), 401);
      const sid = randomBytes(16).toString("hex");
      sesiones.set(sid, u.id);
      return res.writeHead(303, { location: "/", "set-cookie": `sid=${sid}; HttpOnly; SameSite=Lax; Path=/` }).end();
    }
    if (path === "/logout") {
      sesiones.delete(cookies(req).sid);
      return res.writeHead(303, { location: "/login", "set-cookie": "sid=; Max-Age=0; Path=/" }).end();
    }

    const u = quien(req);
    if (!u) return path.startsWith("/api/") ? json(res, 401, { error: "Inicia sesión" }) : redirect(res, "/login");
    if (path.startsWith("/api/")) return await api(req, res, u, url);
    if (req.method !== "GET") return html(res, "Método no permitido", 405);

    let match;
    if (path === "/") return html(res, inicio(u));
    if (path === "/productos") return html(res, listaProductos(u, url));
    if (path === "/productos/nuevo") return puede.productosEditar(u) ? html(res, fichaProducto(u, null)) : sinPermiso(res, u);
    if ((match = path.match(/^\/productos\/(\d+)\/editar$/))) {
      if (!puede.productosEditar(u)) return sinPermiso(res, u);
      const p = productos.find((x) => x.id === Number(match[1]));
      return p ? html(res, fichaProducto(u, p)) : html(res, pagina(u, "/productos", "No existe", `<a class="boton" href="/productos">Volver a productos</a>`), 404);
    }
    if (path === "/pedidos") return html(res, listaPedidos(u));
    if (path === "/pedidos/nuevo") return html(res, fichaPedido(u));
    if ((match = path.match(/^\/pedidos\/(\d+)$/))) {
      const p = pedidos.find((x) => x.id === Number(match[1]));
      return p ? html(res, detallePedido(u, p)) : html(res, pagina(u, "/pedidos", "No existe", `<a class="boton" href="/pedidos">Volver a pedidos</a>`), 404);
    }
    if (path === "/reportes") return puede.reportes(u) ? html(res, reportes(u)) : sinPermiso(res, u);
    if (path === "/usuarios") return html(res, paginaUsuarios(u));
    if (path === "/ajustes") return puede.ajustes(u) ? html(res, paginaAjustes(u)) : sinPermiso(res, u);
    return html(res, pagina(u, "", "No existe", `<a class="boton" href="/">Volver al inicio</a>`), 404);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) json(res, 500, { error: "Error interno" });
  }
});

server.listen(port, "127.0.0.1", () => console.log(`Ferretería El Tornillo on http://127.0.0.1:${port}`));
