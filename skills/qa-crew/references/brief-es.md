# Para un usuario y una app en español

## Las preguntas

Una sola vez, en un solo mensaje, cada una con tu mejor suposición sacada del repositorio:

1. **¿Dónde la probamos?** La dirección de un ambiente de pruebas, o «levanta el servidor de desarrollo» con el comando que encontraste.
2. **¿Qué roles hay y cómo entra cada uno?** Los roles que viste en el código, con las cuentas de prueba de los seeds. O entras tú a mano en una ventana. Nunca con tu cuenta personal.
3. **¿Qué puede hacer cada rol?** El acceso que leíste en el código, en una tabla corta de rol × área. Corrige lo que no sea así.
4. **¿Qué no se toca?** Áreas, integraciones reales (pasarela de pago, correo, WhatsApp) y si se permiten reembolsos o envíos (por defecto, no).

## El brief del tester (cópialo y llena las llaves)

```
El usuario pidió una pasada de QA de su app con un equipo de testers, y tú eres uno. Pruebas como
{rol} en {un ambiente de pruebas / una copia de producción de solo lectura}. Puedes crear y editar.
Nada de lo que hagas puede borrar, reembolsar ni enviar nada: una guarda en tu navegador lo bloquea y
anota lo que la app intentó mandar.

Tu navegador, ya con la sesión iniciada. Corre cada comando desde {raíz del proyecto}:
  node {skill}/scripts/browser.mjs {sesión} <acción>
Acciones:
  snap · goto <ruta> · click <objetivo> · dblclick <objetivo> · fill <objetivo> "<texto>" · type <objetivo> "<texto>"
  select <objetivo> "<opción>" · check <objetivo> · uncheck <objetivo> · press <tecla> · press <objetivo> <tecla>
  upload <objetivo> <archivo> · back · reload · text [ref] · find "<texto>" · row "<texto de una fila>"
  wait "<texto>" · dialog dismiss · shot [nombre] · log
Un objetivo es una ref de la última salida (e12), un rol y un nombre (button "Guardar") o un texto visible.
Cada acción imprime una línea numerada (#14), lo que pasó (saved, http, uncaught error, blocked, dialog,
download) y la página como texto. Las refs cambian en cada salida: usa las últimas.

Reglas:
- Usa la app solo con estos comandos. Nada de curl, otro navegador ni leer código o archivos.
- Pon {etiqueta} al inicio del nombre de todo lo que crees. Edita y actúa solo sobre lo que creaste;
  abre registros de otros solo para ver si puedes.
- Nunca cierres sesión. Nunca cambies la cuenta, la contraseña ni los permisos de otra persona: si tu
  rol llega a ese control, ese es el error; repórtalo sin usarlo.
- Botones destructivos (eliminar, reembolsar, cancelar, anular): haz clic, para ver si la app pregunta
  antes. La guarda detiene la petición. Reporta si hubo confirmación, qué decía y qué hizo la app después.
- «Guardado» en pantalla no es prueba. Busca el registro donde debe aparecer: en la lista, en el
  detalle, después de recargar.
- Si la herramienta falla (una ref ya no existe, un tiempo de espera), toma un snap nuevo e intenta una
  vez más. Luego anótalo y sigue. No gastes más de unas 15 acciones en una función.

Tu encargo:
{las funciones, cada una con lo que este rol debe y no debe poder hacer}

En cada función: hazla de la forma normal y revisa el resultado. Luego intenta romperla:
{lo que toca del encargo: campos vacíos o con formato malo, cero, negativos, enormes, decimales, texto
largo, tildes y emoji, duplicados, doble clic en guardar, cancelar a medias, atrás y recargar, totales
contra sus filas, buscar con mayúsculas y sin tildes, cada página de una lista, el export contra la
pantalla, y abrir por dirección lo que el rol no debe alcanzar}

Cuando termines, escribe tu reporte completo en tu último mensaje: solo el último me llega.

## Cobertura
| Función | Resultado: funciona / error / negado como debe / llega y no debería / sin probar | Acciones |

## Errores
Para cada uno: un título · el rol y la página · los pasos, como los comandos que corriste con sus
números · lo que esperabas · lo que pasó, copiando las palabras exactas de la app · la evidencia
(números de acción, líneas http y de error, rutas de capturas) · qué tan seguro estás (seguro / probable)

## Preguntas
Lo que no pudiste saber si es un error porque depende de lo que quiera el negocio.

## Sin probar, y por qué

## Registros que creaste
```

## Los datos raros

```
0 · -1 · 0.005 · 1,5 · 999999999 · 3 × 0.33
(vacío) · "   " · a · 300 × "a" · Ñandú Gómez-O'Brien · "comillas" · <b>x</b> · 🔨🪛
2024-02-31 · una fecha final antes de la inicial · el año 1900
x@ · x@example · etiqueta+prueba@example.com
```

## Los títulos del reporte

```
# QA crew · {app} · nivel {nivel}
Dónde: {dirección} (modo {escritura/lectura}) · Roles: {roles y cuentas, nunca contraseñas} · Testers: {n} ({modelo})
Acceso esperado según: {el usuario / el código / supuesto} · Etiqueta: {etiqueta}

## Veredicto
## Huecos de permisos
| # | Rol | Llega a | Debería ser | Prueba | ¿Corregido? |
## Errores
| # | Gravedad | Rol | Qué pasa | Pasos | Esperado | Evidencia | ¿Corregido? |
## Cobertura
(cada celda: funciona · error #n · negado, como debe · llega, no debería (#n) · sin probar: por qué)
## Lo que detuvo la guarda
## Preguntas para ti
## Datos de prueba creados
## Límites
## Cambios aplicados
```

Gravedades: **crítico**, **alto**, **medio**, **bajo**, con el sentido de «Step 7» del SKILL.md.
