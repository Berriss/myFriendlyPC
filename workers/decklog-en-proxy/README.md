# Deck Log EN en Cloudflare Workers Free

El tracker usa [POST /api/decklog](https://decklog-proxy.hololive-ocg-decklog-berris.workers.dev/api/decklog) solo desde estos orígenes exactos.

- `https://hololive-ocg-tracker-sb.web.app`
- `https://hololive-ocg-tracker-sb.firebaseapp.com`

El navegador envía el ID Token de Firebase como Bearer y un JSON como `{"codeOrUrl":"3WACT","region":"en"}`. El Worker valida [firma y atributos](https://firebase.google.com/docs/auth/admin/verify-id-tokens) para `hololive-ocg-tracker-sb` y rechaza sesiones anónimas. La consulta a Bushiroad usa solo el código EN, con origen y ruta fijos, sin credenciales ni redirecciones. El límite de entrada es 512 bytes y el de respuesta externa es 256 KiB en 10 segundos.

Mis Mazos usa las impresiones de `lines`. El editor Admin usa `oshiCardNumber` y `cards` agrupadas por zona y número. La caché en memoria del navegador vence a los 15 minutos y se descarta al cambiar de sesión. No persistir tokens, recetas, cuerpos ni identificadores de usuario en registros.

Cada Durable Object SQLite se identifica con un resumen del UID y conserva solo las marcas de tiempo de hasta cinco admisiones en los últimos 60 segundos. Las alarmas depuran las filas vencidas. Un 429 indica la espera en segundos en `Retry-After`. Un fallo del limitador devuelve 503. Las consultas admitidas cuentan incluso si falla Bushiroad.

## Pruebas aisladas

Desde este directorio, con Node 24 y Wrangler 4.176.0, se puede usar el Miniflare incluido con Wrangler. El ejemplo usa la instalación temporal de npm y deja el frontend sin dependencias de Node.

```sh
node --test --test-isolation=none *.test.mjs
npx --yes --package=wrangler@4.176.0 -- sh -c 'NODE_PATH="$(dirname "$(dirname "$(command -v wrangler)")")" node smoke-local.mjs'
npx --yes wrangler@4.176.0 deploy --dry-run
```

La prueba local usa claves y respuestas sintéticas, seis solicitudes concurrentes, reinicio de workerd con el mismo SQLite temporal y un usuario independiente. Las pruebas unitarias controlan además el vencimiento. Desde la raíz, ejecutar `node --test --test-isolation=none tests/*.test.mjs` para el adaptador y las reglas del tracker.

## Publicación aprobada y verificación

Tras verificar la cuenta, el subdominio, el plan Free y el SHA remoto, ejecutar desde este directorio con la sesión de Wrangler del propietario.

```sh
npx --yes wrangler@4.176.0 deploy
node smoke-remote.mjs UUID_DE_LA_VERSION
```

Sustituir el último argumento por el valor de **Current Version ID**. La prueba verifica `X-Worker-Version`, CORS y rechazos públicos sin sesión. Mide latencia HTTP. Para CPU, revisar las métricas del Worker por separado y registrar el alcance de la muestra.

Solo si pasa la prueba, publicar Firebase Hosting desde la raíz conforme a [DEC-007](../../COORDINACION_AGENTES.md#publicación-y-prueba-de-humo). Comprobar invitado y JSON manual en la web pública. En una sesión registrada, consultar `3WACT`, verificar 1 Oshi, 50 Main y 20 Cheer, alternar simplificación y abrir Studio sin guardar. No compartir tokens ni exportar sesiones.

Si falla el Worker, conservar Hosting anterior. Ante una regresión de la web, restaurar y comprobar primero la versión anterior de Hosting. Conservar el objeto, sus datos y el historial de migraciones de `wrangler.toml` durante la reversión.
