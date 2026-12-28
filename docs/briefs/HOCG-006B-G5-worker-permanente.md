# HOCG-006B · G5 · Proxy permanente de Deck Log EN en Cloudflare Workers

19 de diciembre de 2026 · Brief v1.1 de Gemini Planificador revisado por Codex Planificador · [DEC-014](../DECISIONES.md#dec-014) · P1

> **Estado:** Aprobado según [DEC-015](../DECISIONES.md#dec-015). Ejecutor «Desarrollador Hololive» (`01a281a2-c3ec-7783-9cfd-0d25b3cab90b`).

---

## Contexto y pre-condiciones resueltas

- **Base Git verificada:** `main` y `origin/main` en `702c323`.
- **Motor y UI ya entregados (`G1–G4`):**
  - `G1` (`a534c8e`): generador determinista e informe de cobertura (`5/5`).
  - `G2` (`bdfe5ce`): resolución fiel e inventario (`6/6`).
  - `G3` (`f3ded23`): simplificación reversible (`6/6`).
  - `G4` (`702c323`): índice estático `static/data/decklog_en_index.json` (~`108 KiB` gzip, MIT en `THIRD_PARTY_NOTICES.md`), contrato retrocompatible `POST /api/import/decklog`, pestaña **Bushiroad Deck Log (EN)** en `#deck-import-modal`, toggle «Simplificar rarezas», normalización `.png`/`.webp` y despliegue en Firebase Hosting (`https://hololive-ocg-tracker-sb.web.app`).
- **Infraestructura lista del propietario:**
  - Subdominio gratuito creado en Cloudflare Workers: **`hololive-ocg-decklog-berris.workers.dev`**.
  - Sesión local de `wrangler` ya autenticada con permiso de escritura sobre Workers.
  - Firebase permanece en plan **Spark** (sin Cloud Functions ni Blaze).
- **Piloto histórico:** conservar intacto `pilots/decklog-worker/` como referencia del piloto retirado (`006c90e`).

### Hallazgo técnico clave en el código actual (requiere ajuste en G5)
En `static/js/firebase-cloud.js` (líneas `2436–2454`), el handler de `POST /api/import/decklog` actualmente:
1. Sigue restringido a `isCurrentUserAdmin()` (herencia de la etapa inicial de `preset-editor.js`).
2. Todavía no adjunta `Authorization: Bearer <firebaseIdToken>` al llamar a `window.HOLOLIVE_DECKLOG_PROXY_URL`.

G5 debe abrir la **consulta** a cualquier usuario autenticado de Firebase Auth enviando su ID Token al Worker, manteniendo la creación/edición de `deckPresets` restringida exclusivamente a `isCurrentUserAdmin()` + `firestore.rules`.

---

## Objetivo

Habilitar la importación directa de códigos y enlaces públicos de **Bushiroad Deck Log (EN)** desde la web pública (`https://hololive-ocg-tracker-sb.web.app`) para **usuarios con sesión iniciada en Firebase Auth**, mediante un proxy permanente propio en Cloudflare Workers gratuito (`hololive-ocg-decklog-berris.workers.dev`), con validación de identidad, CORS estricto y límite de frecuencia por usuario.

---

## Alcance técnico

### A. Worker permanente en `workers/decklog-en-proxy/` (aislado del piloto)
1. **Validación y normalización estricta:**
   - Reutilizar/adaptar las reglas probadas de `pilots/decklog-worker/` (`game_title_id === 8`, región `en`, solo `POST` fijo a `https://decklog-en.bushiroad.com/system/app/api/view/<CODE>`).
   - Rechazar URLs JP (`decklog.bushiroad.com`, `/ja/`, `/jp/`), hosts ajenos, juegos explícitamente incompatibles y códigos malformados antes de contactar a Bushiroad. Para un código opaco validar el juego al recibir la única respuesta. Si es ajeno, devolver 422 sin receta.
   - Límites estrictos de tamaño de entrada/respuesta, timeout con `AbortController`, sin seguir redirecciones (`redirect: "manual"`), sin reintentos automáticos, `Cache-Control: no-store`, sin filtrar cuerpos crudos ni errores internos.
   - Respuesta normalizada retrocompatible: `{ title, code, region, gameTitleId, lines, oshiCardNumber, cards }` (con `manage_id` como string e impresiones separadas en `lines`).
2. **Endpoint y configuración:**
   - Ruta dedicada `POST /api/decklog` bajo `https://decklog-proxy.hololive-ocg-decklog-berris.workers.dev/api/decklog` (ajustar el nombre del Worker en `wrangler.toml` si se prefiere otro prefijo claro).
   - Incluir `wrangler.toml` versionable sin secretos, IDs de cuenta privados ni rutas locales.
3. **CORS estricto:**
   - Permitir únicamente `https://hololive-ocg-tracker-sb.web.app` y `https://hololive-ocg-tracker-sb.firebaseapp.com` por coincidencia exacta, sin comodines. Exponer `Retry-After` al navegador.
   - `OPTIONS` y `POST` desde cualquier otro origen responden `403` con `0` llamadas a Bushiroad.
   - Cabeceras permitidas mínimas: `Authorization`, `Content-Type`. Añadir `Vary: Origin`.
4. **Verificación de ID Token de Firebase Auth (en el Worker):**
   - Exigir `Authorization: Bearer <idToken>` en todo `POST`.
   - Verificar criptográficamente (Web Crypto RS256) contra las claves públicas JWKS de Google (`https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`), cacheadas en memoria según `Cache-Control` para respetar el presupuesto de `10 ms` CPU en Workers Free:
     - `aud === "hololive-ocg-tracker-sb"`
     - `iss === "https://securetoken.google.com/hololive-ocg-tracker-sb"`
     - `exp` vigente (y `iat`/`nbf` válidos con holgura acotada)
     - Exigir `auth_time` válido, algoritmo RS256 y clave identificada por `kid`. Verificar firma y campos antes de contar. Limitar refrescos de claves y fallar de forma segura si no se pueden verificar.
     - `sub` string no vacío (`uid` del usuario)
   - **Nunca** reenviar el ID Token, correo ni datos del usuario a Bushiroad. No registrar PII en logs.
5. **Límite de frecuencia (`rate limiting`):**
   - Máximo **`5` consultas por minuto por `uid`** (responder HTTP `429` con cabecera `Retry-After` y mensaje claro en español/código estructurado).
   - Usar un Durable Object con almacenamiento SQLite por UID seudonimizado, en Workers Free. Contar atómicamente las últimas cinco consultas admitidas en 60 segundos, compartidas entre Mis Mazos y Admin. Conservar solo marcas temporales, depurarlas al expirar y evitar registrar identidad o recetas. Sin Firestore. Si falla el limitador, devolver 503 sin consultar al proveedor.
   - Probar seis solicitudes concurrentes con el mismo usuario, usuarios independientes, reinicio del objeto y vencimiento. La sexta recibe 429 sin consulta externa. OPTIONS, entradas inválidas, tokens rechazados y aciertos de caché del navegador no consumen cupo.
6. **Pruebas unitarias (`workers/decklog-en-proxy/*.test.mjs`):**
   - Preflight `OPTIONS` válido e inválido.
   - Origen no permitido (`403`, `0` llamadas a origen).
   - Token ausente, malformado, expirado, `aud`/`iss` erróneo o firma inválida (`401`/`403`, `0` llamadas a origen).
   - Rate limit (`> 5` solicitudes/minuto del mismo `uid` → `429` con `Retry-After`).
   - Región JP, juego incompatible declarado o código inválido (`400`/`422`, `0` llamadas a origen).
   - Código válido de juego ajeno detectado en respuesta (una consulta simulada, 422).
   - Normalización fiel de `3WACT` (`lines`, `manage_id` texto, `oshiCardNumber`, `cards`).

### B. Integración Frontend (`static/js/firebase-config.js`, `static/js/firebase-cloud.js`, `static/js/views/decks/decklog-import-ui.js`)
1. En `static/js/firebase-config.js`:
   - Configurar `window.HOLOLIVE_DECKLOG_PROXY_URL = "https://decklog-proxy.hololive-ocg-decklog-berris.workers.dev/api/decklog";`.
2. En `static/js/firebase-cloud.js` (`POST /api/import/decklog`):
   - Reemplazar la guarda `isCurrentUserAdmin()` por verificación de sesión activa en Firebase Auth (`currentUser`).
   - Si no hay sesión iniciada (modo invitado), responder con mensaje claro: *"Inicia sesión con Google para importar códigos directamente desde Bushiroad Deck Log en la web; como invitado puedes usar Lista / JSON o pegar el JSON normalizado."*
   - Obtener `const idToken = await currentUser.getIdToken();` y enviarlo en `headers: { "Content-Type": "application/json", Authorization: "Bearer " + idToken }`.
   - Enviar el token únicamente al endpoint HTTPS exacto configurado y rechazar redirecciones. Comprobar la sesión antes de leer caché en web. Aislar la caché por sesión, descartar resultados tardíos al cambiar de cuenta y dejar disponible el JSON manual sin sesión.
   - Manejar HTTP `401`/`403`, `429` (rate limit con espera sugerida) y `5xx`/caída de Bushiroad sin perder el borrador previo.
   - Preservar la restricción estricta de Admin para crear/editar/eliminar `deckPresets` (tanto en `firebase-cloud.js` como en `firestore.rules`).
3. En `static/js/views/decks/decklog-import-ui.js`:
   - Actualizar el estado informativo en modo Web para reflejar claramente dos casos:
     - **Usuario autenticado:** consulta directa habilitada vía Worker (conservando caché de `15` min por `(region, code)` y botón `↻ Actualizar`).
     - **Modo invitado:** aviso para iniciar sesión con Google + respaldo de JSON normalizado y Lista/JSON.
   - El editor Admin reutiliza la misma consulta EN y cuota. Probar la compatibilidad de `cards` y `oshiCardNumber` sin duplicar filas. Su flujo heredado resuelve por número. Mantener el alcance de fidelidad y simplificación de G4 en Mis Mazos. Conservar JP local y explicar que JP web aún no está habilitado.
4. Versionado y documentación:
   - Actualizar query params `?v=YYYYMMDD-N` en `static/index.html` para los archivos modificados.
   - Actualizar `AGENTS.md` y `README.md` si corresponde.

---

## Criterios de aceptación (`G5-1` a `G5-6`)

| ID | Criterio | Verificación exigida |
| --- | --- | --- |
| `G5-1` | Pruebas unitarias del Worker | `CORS`, `OPTIONS`, rechazo sin/con token Firebase inválido, `429` por `> 5` req/min, rechazo JP/ajenos con `0` llamadas a Bushiroad y normalización fiel de `3WACT`. |
| `G5-2` | Despliegue seguro en Cloudflare Workers | Desplegado en `hololive-ocg-decklog-berris.workers.dev` sin secretos ni PII en Git; verificación remota de `OPTIONS` válido, origen ajeno `403` y solicitud sin token `401`/`403`. |
| `G5-3` | Paridad y permisos en `firebase-cloud.js` | Cualquier usuario autenticado puede llamar a `POST /api/import/decklog` con `Bearer <idToken>`; invitados reciben mensaje claro; `deckPresets` sigue protegido para Admin y `firestore.rules` queda intacto. |
| `G5-4` | Flujo en `https://hololive-ocg-tracker-sb.web.app` | En Desktop (`1440×900`) y Mobile (`393×852`), Light y Dark Mode: invitado ve aviso + respaldo sin errores; usuario autenticado importa `3WACT` en vivo (`1/50/20`), alterna «Simplificar rarezas» y abre borrador en Studio sin autoguardado ni escrituras en cuentas reales. *(Si el entorno automatizado no puede autenticar Google, dejar constancia explícita y solicitud de verificación manual del propietario).* |
| `G5-5` | Regresión completa | `node --check`, DAG (`54` ES Modules, `39` acciones), `cargo test --offline`, `tests/*.test.mjs`, `test_decklog_en_index.py`, `test_fetch_decklog.py`, `pilots/decklog-worker/worker.test.mjs` y pruebas de `workers/decklog-en-proxy/`. |
| `G5-6` | Publicación y prueba de humo (`DEC-007`) | `commit` selectivo, `push` a `origin/main`, despliegue a Firebase Hosting, prueba de humo post-despliegue y registro de latencia/CPU observada en el Worker. |

---

## Fuera de alcance en G5
- Soporte para Deck Log JP (`game_title_id: 9`).
- Activación de Firebase Blaze o Cloud Functions.
- Modificaciones a `firestore.rules`, `resources/hololive_ocg.db`, precios o los 115 presets existentes.
- Caché persistente de recetas en servidor o Firestore.
- Retirar o alterar `pilots/decklog-worker/`.

## Decisiones aprobadas

1. Ambos dominios exactos de [Firebase Hosting](https://firebase.google.com/docs/hosting).
2. Límite global de cinco consultas por usuario en 60 segundos mediante [Durable Objects SQLite en Workers Free](https://developers.cloudflare.com/durable-objects/platform/pricing/). El [limitador nativo](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) es una alternativa aproximada por ubicación.
3. Consulta compartida con el editor Admin. Mantener permisos de escritura y [verificación Firebase](https://firebase.google.com/docs/auth/admin/verify-id-tokens).

## Secuencia de publicación

Tras aprobación, verificar sesión, cuenta y plan Free antes de desplegar. Commit selectivo, push y comprobación de SHA. Desplegar primero Worker y objeto, verificar versión y smoke remoto. Solo después activar Hosting y repetir el smoke de DEC-007. Si falla el Worker, mantener Hosting anterior. Ante regresión web restaurar Hosting anterior y verificarlo antes de retirar el servicio. No destruir almacenamiento o migraciones como parte de la reversión. Si falta prueba autenticada real o medición de CPU, registrar el límite y dejar el criterio correspondiente pendiente.
