<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark-es.png">
    <img alt="qa-crew: prueba cada función con cada rol, y nunca borra nada." src="assets/banner-light-es.png" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://skills.sh"><img alt="Agent skill" src="https://img.shields.io/badge/agent%20skill-QA%20y%20roles-f1b82d?style=flat-square&labelColor=2b1b0f"></a>
  <img alt="Funciona con Claude Code, Codex y T3 Code" src="https://img.shields.io/badge/funciona%20con-Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20T3%20Code-dce7f5?style=flat-square&labelColor=2b1b0f">
  <img alt="Niveles: light, med y high" src="https://img.shields.io/badge/niveles-light%20%C2%B7%20med%20%C2%B7%20high-fdfcfa?style=flat-square&labelColor=2b1b0f">
  <a href="LICENSE"><img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-f1b82d?style=flat-square&labelColor=2b1b0f"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Español</b>
</p>

<p align="center">
  <b>Un dashboard se rompe en la función que nadie tocó desde que se escribió, y en el rol con el que nadie entró.</b>
</p>

```bash
npx skills add wincrack07/qa-crew
```

Luego, en [Claude Code](https://claude.com/claude-code), Codex o un hilo de [T3 Code](https://github.com/pingdotgg/t3code): **«prueba todas las funciones de esta app con cada rol»**, o `/qa-crew`.

---

## ✦ Qué hace

|   |   |
|---|---|
| **Mapea cada rol** | Recorre la app una vez por rol, abre cada página que encontró cualquier rol con cada uno de los otros, y llama cada endpoint y cada export con cada sesión. Un cajero que llega a `/usuarios` escribiendo la dirección aparece antes de que arranque ningún tester. |
| **Pregunta qué puede hacer cada rol** | Lee el acceso en tu código (rutas, middleware, políticas, el menú) y te lo muestra en una tabla de rol × área. Corriges una palabra, y contra eso prueba el equipo. |
| **Lanza un tester por rol** | Subagentes en un modelo intermedio, cada uno con la sesión de su rol en su propio navegador. Prueban cada función de la forma normal y luego la rompen: campos vacíos, precios negativos, doble clic, mayúsculas y tildes, cada página de una lista, totales contra sus filas, y lo que el rol no debería alcanzar. |
| **Nunca borra** | Una guarda entre la página y el servidor bloquea todo borrado, reembolso, anulación y envío, y anota lo que la app intentó mandar. Ninguna opción habilita borrar. Si el host no es local ni de pruebas, solo lee. |
| **Revisa antes de creer** | Compara cada reporte con lo que el navegador mandó y recibió de verdad, reproduce cada error en una sesión nueva y descarta lo que fue la herramienta o los datos de otro tester. |
| **Corrige y vuelve a probar** | Los huecos de permisos en el servidor, nunca escondiendo un botón. Luego sesiones nuevas repiten los pasos de cada error. |

## ✦ Una prueba real

El back office inventado de una ferretería, con tres roles (admin, gerente, cajero) y doce errores sembrados a propósito. Nivel `med`: el mapa, y luego cuatro testers en paralelo.

<img src="examples/ferreteria/cajero-usuarios.png" alt="La sesión del cajero: el menú solo tiene Inicio, Productos y Pedidos, pero la página Usuarios está abierta, con el correo de cada usuario, un selector de rol por persona y un formulario de invitar que empieza en Administradora">

El menú del cajero no tiene Usuarios, pero escribir la dirección la abre, con sus selectores de rol y todo. El mapa lo marcó en 24 segundos. Después el líder, como cajero, le cambió el rol a un usuario de prueba, y el servidor respondió `200`.

| | |
|---|---|
| Errores sembrados encontrados | **12 de 12** |
| Errores reales que nadie sembró | **6**: «hoy» era la fecha UTC, el nombre de la tienda con solo espacios, un doble clic que guardaba dos productos, un apóstrofo que salía como `&#39;`... |
| Encontrados solo por el mapa, antes de los testers | 3: dos huecos de permisos y un export que le falla al gerente |
| Reportes descartados tras revisarlos | 2: un conteo que cambió por los datos de otros testers, y un error de un tester con la herramienta |
| Borrados y reembolsos que detuvo la guarda | 5, cada uno con la petición que la app habría mandado |

> *«La fila «Total» dice «6 \| B/. 232.14». Eso es la suma de los primeros seis días. Falta 2026-11-29 (4 pedidos, B/. 95.71).»* La tester admin, que sumó las filas a mano.

El reporte, el mapa, los reportes de los cuatro testers palabra por palabra y lo que los navegadores mandaron de verdad están en [`examples/ferreteria`](examples/ferreteria). La app es un solo archivo de Node: córrele el equipo tú mismo.

## ✦ Cómo va una pasada

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#fdfcfa','primaryTextColor':'#2b1b0f','primaryBorderColor':'#2b1b0f','lineColor':'#6f6259','edgeLabelBackground':'#fdfcfa','fontFamily':'Figtree, ui-sans-serif, system-ui, sans-serif','fontSize':'16px'}}}%%
flowchart TB
  subgraph prep [" "]
    direction LR
    A([1 · Preguntar<br/>dónde · roles · acceso]) --> B([2 · Preparar<br/>una sesión por rol]) --> C([3 · Inventario<br/>funciones del código]) --> D([4 · Mapa<br/>cada página con cada rol])
  end
  subgraph crew [" "]
    direction LR
    E{{5 · Equipo<br/>un tester por rol}} --> F([6 · Revisar<br/>registro · reproducir]) --> G([7 · Corregir<br/>en el servidor]) --> H([8 · Reprobar]) -.-> I([Reporte<br/>huecos · errores · cobertura])
  end
  prep --> crew

  classDef base fill:#fdfcfa,stroke:#2b1b0f,stroke-width:2px,color:#2b1b0f;
  classDef lead fill:#f1b82d,stroke:#2b1b0f,stroke-width:2px,color:#2b1b0f;
  classDef sky fill:#dce7f5,stroke:#2b1b0f,stroke-width:2px,color:#2b1b0f;
  class A,B,C,F,G,H,I base;
  class E lead;
  class D sky;
  style prep fill:none,stroke:none;
  style crew fill:none,stroke:none;
```

## ✦ Niveles y modos

| | `light` | `med` (por defecto) | `high` |
|---|---|---|---|
| Mapa | cada página y endpoint con cada rol | lo mismo | lo mismo |
| Testers | ninguno | uno por rol, hasta 4 | uno por rol y área, hasta 8, más un intruso |
| Qué prueban | | cada función, de la forma normal y rota | además, dos pestañas, atrás y recargar a medias, ancho de teléfono |
| Qué corrige | nada | errores confirmados que no piden una decisión de negocio | lo mismo, cada uno con su prueba de regresión |

```text
/qa-crew                                  nivel med, toda la app de este repositorio
/qa-crew leve                             solo el mapa: quién llega a qué, y qué errores hay
/qa-crew high pedidos                     el área de pedidos, con el intruso
/qa-crew permisos                         solo el acceso: el mapa y el acceso esperado
/qa-crew cambios                          solo las funciones que toca la rama actual
/qa-crew reprobar                         otra vez los pasos de los errores del último reporte
```

En Codex es `$qa-crew`. Otras opciones: `--roles admin,cajero`, `--allow refund`, `--solo-reporte`, `--sin-preguntas`.

## ✦ El navegador que manejan los testers

Cada tester recibe una sesión que abriste tú, ya con el login hecho. Actúa un comando a la vez y responde con lo que pasó y la página como texto:

```text
$ node browser.mjs admin-1 click e13
#2 click e13 (button "Eliminar") · 465 ms
blocked: DELETE /api/productos/1 · a DELETE request: the crew never deletes
uncaught error: Failed to fetch
note: the guard stopped a request, so the errors after it show how the app handles a failed request.
shot: .qa-crew/sessions/admin-1/shots/2.png

/productos · "Productos · Ferretería El Tornillo" · admin · write · tag QA-B934-3
Ferretería El Tornillo
e1 link "Inicio"
e2 link "Productos" [current]
…
# Productos
e8 searchbox "Buscar" = ""
e9 combobox "Categoría" = "Todas las categorías" (Todas las categorías, Herramientas, Plomería, Electricidad, Pintura, Tornillería)
e10 button "Buscar"
e11 link "Nuevo producto"
[table · 10 rows · Nombre | SKU | Categoría | Precio | Stock | ]
  · Martillo de uña 16 oz | FT-001 | Herramientas | B/. 12.50 | 30 | e12 link "Editar" e13 button "Eliminar"
  · Destornillador plano 6" | FT-002 | Herramientas | B/. 4.25 | 48 | e14 link "Editar" e15 button "Eliminar"
  …
  … 5 more rows: row "<a text in the row>" shows one
Página 1 de 2
e22 link "Siguiente"
```

Cada acción queda registrada con lo que mandó y recibió, así el líder puede comparar «guardado» con un `201` de verdad.

## ✦ La guarda

| Se bloquea | Cómo se reconoce | ¿Lo puede permitir el usuario? |
|---|---|---|
| Borrar | el método DELETE, una ruta o acción que dice delete, remove, destroy, eliminar o borrar, `_method=delete`, un encabezado que cambia el método, un `remove` de JSON Patch, una mutación GraphQL de borrado, un lote de escritura con una clave `delete` | nunca |
| Reembolsos, anulaciones, cancelaciones, reinicios | esas mismas palabras en la ruta, la acción o la mutación | `--allow refund`, `void`, `cancel`, `reset` |
| Mensajes y cobros | send, notify, campaign, SMS, WhatsApp, charge, payout | `--allow send`, `charge` |
| Cerrar sesión | logout, sign-out, cerrar sesión | nunca |
| Lo que mande un control peligroso | un clic en Eliminar, en un control sin nombre o dentro de un diálogo que pregunta si borrar | no: ese clic solo comprueba si la app pregunta antes |
| Todo guardado, en producción | un host que no es local, privado ni con nombre de ambiente de pruebas | solo si el usuario dice que ese host es de pruebas |

Los service workers quedan bloqueados para que nada pase por un lado, y los mensajes de WebSocket pasan por las mismas reglas. En modo lectura, por un socket solo salen pings, saludos y suscripciones.

## ✦ Los scripts

Necesitan Node 18 o superior, y Playwright para el navegador.

```bash
node skills/qa-crew/scripts/browser.mjs init --url http://localhost:3000
node skills/qa-crew/scripts/browser.mjs login --role admin --user admin@example.test --password-file pass.txt
node skills/qa-crew/scripts/browser.mjs login --role cajero         # se abre una ventana; entras tú
node skills/qa-crew/scripts/map.mjs --expect .qa-crew/expected.json
node skills/qa-crew/scripts/browser.mjs start --role cajero --name cajero-1
node skills/qa-crew/scripts/browser.mjs report                       # lo que cada sesión mandó y recibió
```

Todo va en `.qa-crew/` en la raíz del proyecto, que se ignora a sí misma en git. Las contraseñas nunca van en la línea de comandos, y las sesiones guardadas no salen de esa carpeta.

## ✦ Instalación

<table>
<tr><td><b>CLI de skills</b></td><td>

```bash
npx skills add wincrack07/qa-crew
```

</td></tr>
<tr><td><b>A mano</b></td><td>

Copia la carpeta `skills/qa-crew` en la carpeta de skills de tu agente: `~/.claude/skills/`, `~/.codex/skills/` o `~/.agents/skills/`. Para compartirla con un repositorio, en su `.claude/skills/` o `.agents/skills/`.

</td></tr>
<tr><td><b>Playwright</b></td><td>

```bash
npm install --prefix ~/.cache/qa-crew playwright-core
npx --prefix ~/.cache/qa-crew playwright-core install chromium   # solo si no hay Chrome
```

</td></tr>
</table>

**También se activa con frases como:**

> - *«Haz QA del dashboard.»*
> - *«¿Un cajero puede hacer cosas que solo debería hacer un admin?»*
> - *«Prueba el área de pedidos con cada rol.»*
> - *«Pásale los testers.»*
> - *"Test every function as every role."*

La skill está escrita en inglés y trabaja en tu idioma: con un usuario y una app en español, las preguntas, los briefs y el reporte van en español.

<details>
<summary><b>Notas y límites</b></summary>

- El equipo prueba apps web a través de un navegador. Las apps móviles nativas quedan fuera.
- El mapa solo llama endpoints GET. Los guardados y las acciones los prueban los testers, desde la interfaz.
- Un tester es un modelo, no tus usuarios. Encuentra funciones rotas, números mal y huecos; si un comportamiento es lo que quiere el negocio va a «Preguntas para ti».
- Los registros que crea el equipo se quedan, con la etiqueta de la pasada en el nombre, para que una persona los limpie. El equipo nunca los borra.
- Los testers en paralelo comparten los datos de la app. Cada uno solo edita lo que creó, y cada sesión tiene su propia etiqueta.

</details>

<details>
<summary><b>Archivos</b></summary>

```text
skills/qa-crew/
├── SKILL.md                  el flujo, las reglas de seguridad, el brief y el reporte
├── agents/openai.yaml        nombre y descripción para Codex
├── scripts/
│   ├── browser.mjs           sesiones por rol, la guarda y los comandos que manejan los testers
│   ├── map.mjs               cada página y endpoint con cada rol, contra el acceso esperado
│   ├── page.mjs              la página como texto, con una ref por control
│   └── lib.mjs               las reglas de la guarda, los hosts, los patrones
└── references/
    ├── charters.md           qué probar en formularios, listas, números, archivos y permisos; el intruso
    ├── inventory.md          dónde viven las funciones y los controles de rol, por framework
    ├── environments.md       cómo lanzar testers en Claude Code, Codex, T3 Code y otros
    └── brief-es.md           las preguntas, el brief y el reporte en español
examples/ferreteria/          la prueba real de arriba: la app, el mapa, las palabras de los testers y el reporte
test/                         node --test test/
```

</details>

---

<p align="center">
  <a href="https://juliosaldana.com"><img src="assets/made-by.png" width="56" alt="Logo de Julio Saldaña"></a><br>
  <sub>Hecho por <a href="https://juliosaldana.com"><b>Julio Saldaña</b></a> · <a href="LICENSE">MIT</a></sub>
</p>
