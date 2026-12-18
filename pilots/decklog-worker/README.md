# HOCG-006B · Consulta privada de Deck Log EN

Piloto aislado para medir si un Worker recupera las impresiones de [3WACT](https://decklog-en.bushiroad.com/view/3WACT). No usa Firebase, la colección, credenciales del jugador ni el catálogo. No llamar desde la web. La configuración normal deshabilita las rutas de publicación.

## Contrato y límites

- Solo `POST /check` JSON desde `http://127.0.0.1:8787` con `Authorization: Bearer <clave efímera>`. El origen restringe el navegador. La clave controla el acceso. `OPTIONS` valida el preflight sin consultar al proveedor.
- Entrada `{"codeOrUrl":"3WACT","region":"en"}` o la URL completa oficial HTTPS en el mismo campo. Región opcional. JP y la ruta internacional `/ja/view/` devuelven errores diferenciados. Se deniegan otros códigos, rutas, parámetros y destinos.
- Entrada máxima de 512 bytes y 3 s de lectura. Una consulta POST de formulario vacío a la ruta fija de Bushiroad, 10 s incluida la lectura y 256 KiB de JSON como máximo. Sin redirecciones, reintentos ni cabeceras del solicitante. Si el proveedor deniega la petición, detener la prueba.
- Salida privada con `title`, `code`, `region`, `gameTitleId` y `lines`. Cada fila conserva `zone` (oshi/main/cheer), `cardNumber`, `quantity`, `manage_id` textual, `rare` e `img`. La imagen es solo una referencia. No agrupar, resolver productos ni simplificar. Se rechazan juegos distintos de 8, zonas vacías, cantidades inválidas e impresiones incompletas.
- Errores JSON con código estable. `502` señala un rechazo o respuesta inutilizable de la fuente y `504` el vencimiento de la espera. No se copian errores ni cuerpos del proveedor.
- La prueba mide HTTP, bytes del JSON recibido y normalizado, tiempo transcurrido y número de consultas al origen con `X-Pilot-*`. La duración incluye red. No mide CPU ni demuestra que el procesamiento esté dentro de los [10 ms de CPU del plan Free](https://developers.cloudflare.com/workers/platform/limits/). El preflight y los rechazos también consumen invocaciones. No hay cuotas, autenticación de jugadores ni caché.

## Reproducir en local

Desde la raíz del repositorio, con Node 24, npm y Python 3. Las herramientas y resultados se mantienen fuera del árbol de trabajo.

```bash
node --test --test-isolation=none pilots/decklog-worker/worker.test.mjs
P="$PWD/pilots/decklog-worker"
D="$(mktemp -d)"
umask 077
npm install --prefix "$D/tools" --no-save --no-fund --no-audit wrangler@4.176.0
W="$D/tools/node_modules/.bin/wrangler"
mkdir "$D/local" "$D/remote"
cp "$P"/*.mjs "$P/wrangler.toml" "$D/local/"
cd "$D/local"
node -e "console.log('PILOT_TOKEN='+require('node:crypto').randomBytes(32).toString('hex'))" > .dev.vars
XDG_CONFIG_HOME="$D/cfg" WRANGLER_SEND_METRICS=false "$W" dev --local --ip 127.0.0.1 --port 8787 --no-show-interactive-dev-session &
PID=$!
```

Esperar a que Wrangler indique que está listo. En la misma terminal ejecutar una vez y detener el servidor.

```bash
node --env-file=.dev.vars smoke.mjs
kill -INT "$PID"
```

El [motor local](https://developers.cloudflare.com/workers/local-development/) consulta desde la máquina del operador. La prueba verifica el preflight, seis rechazos sin consulta externa y una petición válida. Espera 21 líneas, Oshi hBP06-003, 50 Main, 20 Cheer, cinco S y cinco P en Main, con tres Sub PC P de ID 570. Si cambia el control, contrastar la salida con la referencia reducida. Cada ejecución escribe `3WACT.normalized.json` en un directorio nuevo sin sobrescribir. No subir el resultado ni la clave al repositorio.

## Comprobación remota y retirada

```bash
cd "$D/remote"
python3 -B "$P/temporary.py" "$W"
```

El comando anterior solo valida el empaquetado. **La siguiente orden crea una cuenta temporal**. Ejecutarla únicamente con aceptación y autorización expresa vigente para esa prueba, sin iniciar sesión ni reclamarla. No repetir una ejecución remota para reintentar una consulta denegada.

```bash
python3 -B "$P/temporary.py" "$W" --authorized-temporary-account
```

El auxiliar usa [Wrangler con cuenta temporal](https://developers.cloudflare.com/workers/platform/claim-deployments/) en una carpeta privada desechable. Habilita únicamente en esa copia una ruta efímera workers.dev, sin URL de vista previa adicional. Usa `deploy --temporary --secrets-file`, una clave aleatoria propia y un plazo de cinco minutos desde el inicio. Descarta el registro de Wrangler y nunca imprime el enlace de reclamación. Comprueba por GET el identificador de [versión](https://developers.cloudflare.com/workers/runtime-apis/bindings/version-metadata/) con la ruta denegada y ejecuta la misma prueba de humo. Solo hay una petición autorizada al origen.

Al finalizar, incluso si falla la prueba, el auxiliar intenta borrar exclusivamente el Worker recién creado con `delete --temporary` y consulta la ruta sin credenciales. Exigir confirmación de Wrangler y desaparición de la ruta con HTTP 404, 410 o 530 sin cabecera de versión. Si falta evidencia, registrar la retirada como pendiente. La clave pierde acceso al vencer el plazo aunque se interrumpa el proceso. Dejar caducar la cuenta sin reclamarla dentro de la ventana de 60 minutos. No publicar direcciones privadas, configuración ni salidas de Wrangler. Conservar solo las evidencias reducidas necesarias y eliminar las claves locales al terminar.
