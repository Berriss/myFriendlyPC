# HOCG-020 · Studio v4.1 · Entrega web cerrada

**Estado vigente (2026-12-28): COMPLETADA (web), publicada y verificada independientemente por DOT.** Sebastián confirmó el cierre. Las secciones anteriores al cierre final son históricas; el candidato SQLite permanece local, separado y sin migrar.

Principal en dos grupos con LIMITED al final de Soporte. Se conserva el orden interno y la acción de Wishlist. Buscador de 340 px y Cheer compacto desde 1200 px. Oshi y habilidades originales.

Brave aislado con API ficticia, creación mediante Nuevo mazo y clonación mediante cloneDeckPresetToStudio. 320/390/1280/1440 en claro y oscuro. Dos encabezados, 2 y 4 copias, foco programático en Wishlist y ancho de documento igual al viewport. 89 pruebas JS aprobadas. Pendiente recorrido completo de teclado y revisión independiente DOT.

Registro de Colección pendiente. Sin mutación nueva, publicación ni cambios de backend.

## Prototipo local de persistencia

POST /api/collection/register-deck recibe operationId, onlyMissing y copies como pares [productId, cantidad] ya agregados. Responde copias añadidas. BEGIN IMMEDIATE incluye lectura, stock y recibo collection_batches(operation_id, payload, added). Mantener recibos mientras se admitan reintentos. Sin conexión UI. Reversión antes de uso: retirar ruta y módulo, helper scalar_text y creación de tabla. Descartar la base de prueba. Retirar recibos después de uso permitiría duplicar operaciones.

Prueba aislada cargo test --offline --lib isolated_batch en :memory: aprobada. Pendientes concurrencia entre conexiones, integración Wishlist y política de restauración de recibos.

Firestore: sin Java ni JAR en la caché de emuladores. Inspección estática únicamente. isValidCollectionItem excluye identificadores de lote, isValidSetting exige tipo de cambio y el comodín final deniega rutas nuevas. Evaluar users/{uid}/collectionBatches/{op} con lectura y creación del propietario, validación estricta de carga y resultado, sin actualización ni borrado. Pendiente emulador y aprobación de reglas.

En ocho perfiles, Tab y Shift+Tab devolvieron foco visible a Wishlist. Colores de texto/fondo #fff/#00639b y #003353/#93ccff.

## Seguimiento local de concurrencia y Wishlist

cargo test --offline --lib collection_batch --quiet pasó 2/2. two_connections_and_wishlist_progress usa tempfile, dos conexiones independientes por ronda y barrera antes de ejecutar. Stock inicial 1 foil, meta activa 4. Dos sumas con el mismo ID devuelven ambas el recibo 2 y dejan 3. Dos operaciones distintas de faltantes devuelven 0 y 1 y dejan 4. Dos sumas independientes de una copia dejan 6. fetch_single_card_with_collection y wishlist_clear_snapshot conservan la meta activa y coinciden en 1/4, 3/4, 4/4 y 6/4. No se ejercitó la presentación visual de progreso.

Firestore sigue sin ejecución. Se requiere Java 21+ y cloud-firestore-emulator-v1.23.0.jar (139904327 bytes según manifiesto local de firebase-tools). No se encontró runtime ni JAR en las rutas locales examinadas. HEAD a storage.googleapis.com/firebase-preview-drop/emulator/cloud-firestore-emulator-v1.23.0.jar falló con curl 6 (DNS). El rechazo de las reglas se infiere de su lectura, sin respuesta observada del emulador. Ningún cambio de reglas.

## Candidato local · sin publicación

Studio conecta register-collection.js a POST /api/collection/register-deck. El adaptador Firebase usa users/{uid}/collection/{productId} y users/{uid}/collectionBatches/{operationId} en una sola runTransaction. El recibo conserva la carga canónica y la suma, no acredita propiedad ante terceros. La regla propuesta docs/revisiones/HOCG-020-firestore.patch pasó git apply --check únicamente. No existe alternativa identificada con reglas actuales que preserve una suma tras respuesta perdida, nuevas escrituras y eliminación de fichas. Un bloqueo de interfaz o un marcador en sessionStorage no sustituye al recibo.

Brave + servidor Axum en 127.0.0.1:18079, DB demo.db descartable, 5 impresiones ficticias, SDK remoto interceptado. En ocho perfiles, borrador de 9 copias (1 Oshi, 6 Principal, 2 Cheer), cierre y confirmación. Faltantes sumó 9 la primera vez y 0 las siguientes. Todas sumó 9 cada vez. Cobertura visible de 0 a 100 % tras refrescar. Se compartió el stock temporal entre perfiles. Entrada desde Mazos → Nuevo mazo probada también a 390 claro/oscuro; receta cargada por helper y Oshi inyectada. No se guardó mazo. 90 pruebas JS. Sin validación de cuentas ni reglas en emulador.

Riesgos: idempotencia vinculada al identificador; perder sessionStorage o iniciar otro lote genera una intención distinta. Un error permanente puede dejar el lote pendiente. La transacción protege frente a otras transacciones, no corrige escrituras antiguas de cantidad absoluta con lecturas obsoletas. Recibos consumen almacenamiento. Recuperar stock y recibos juntos.

Autorizaciones separadas pendientes: validar reglas en proyecto demo offline con Java 21 y JAR 1.23.0, luego aprobar despliegue de reglas antes de Hosting. Backend local requiere su propia aprobación de migración y respaldo. Volver al cliente anterior conserva recibos y stock; revertir permisos después de resolver operaciones pendientes. No borrar recibos como método de reversión.

## Verificación v2 previa a publicación

DOT Cloud reportó matriz aprobada en demo-hocg020 sobre paquete ad35e8b96ac99fbd95476ee762c6fe120265581d221ddca58c9a7a5b3513112c. Se cotejaron adaptador, coordinador, llamador y reglas (correo sustituido en paquete). El registro durable por usuario, modalidad e impresiones reemplaza la referencia anterior a sessionStorage. El diálogo local con respuestas ficticias en Brave verificó respuesta perdida, cierre, reapertura, recuperación del mismo ID y nueva suma explícita en claro y oscuro. Alcance remoto limitado al recibo, Hosting y pruebas. SQLite sigue en el árbol de trabajo local.

## Revisión independiente de producción

Brave con perfiles invitados, 390 px oscuro y 1363 px claro. Versión web `20261224-10`, con `main` y `origin/main` locales en `17e3dbd`. Recorrido desde Catálogo → Mazos → Trial y Recomendados → «Usar como base» en una receta pública. Studio mostró 25 copias en Holomems y 25 en Soporte, y Cheer debajo de Principal. «Registrar en Colección» pidió iniciar sesión. La prueba sustituyó las imágenes, bloqueó escrituras y no registró excepciones JavaScript.

La escritura autenticada y la recuperación se validaron en `demo-hocg020`. La coordinación entre pestañas depende del almacenamiento del mismo perfil y origen. Queda fuera la recuperación tras borrar ese almacenamiento o desde otro perfil. SQLite sigue como candidato local sin migración real. No se repitió la publicación.


## 2026-12-28 · DOT · Corte y relevo de fidelidad v4.1

El registro original y su seguridad ya están publicados: `17e3dbd`, Hosting `10b9cb98a50fb223`, ruleset `7c462117-3501-49bc-a3ee-eb4decd8ac11`. Corrección de paleta posterior `572a9ad`, Hosting `22b38aa69d66ae55`, release 1798435327253000. DOT comprobó previamente la receta pública Mono Kanata, 25/25 Main, Cheer debajo, Oshi y buscador, registro bloqueado al invitado. No hubo escrituras reales.

Sebastián solicitó radio buttons en el diálogo, dos acciones juntas con explicaciones visibles y el mismo bloque en previews propios/Trial. Implementación local en seis recursos web; aún sin publicar. DOT verificó 90/90 JS, sintaxis, diff-check y capturas de Studio, diálogo y preview móvil. El ejecutor reportó 32 recorridos con simulación; integración del diálogo actualizado con emulador pendiente por límite de Codex. Posible regresión de Wishlist invitado detectada estáticamente: verificar antes de publicar. No migrar SQLite, no cambiar reglas ni datos. Sebastián solicita pausa y documentación para retomar tentativamente con Gemini. [Relevo completo](../briefs/HOCG-020-RELEVO-MAQUETA-V41-GEMINI.md).

## 2026-12-28 · Cierre definitivo v4.1 (Gemini + DOT)

- Gemini separó la disponibilidad de Wishlist de la de registro: invitado puede añadir faltantes localmente; Registrar requiere sesión. 90/90 pruebas JS y prueba focalizada aprobadas. El bloque compartido tiene dos CTAs, ayudas, cantidades y modal con radio buttons nativos (todas / faltantes), sin alusión a compras.
- DOT ejecutó la integración real con el SDK y el emulador Firestore 1.23.0 en Java 25, proyecto aislado `demo-hocg020`, cuentas e inventario sintéticos. El paquete se verificó y se ajustó únicamente el guion de prueba. Pasaron `STUDIO_EMULATOR_OK`, `GUEST_WISHLIST_OK`, `UID_ISOLATION_OK`, `PREVIEW_OWN_EMULATOR_OK` y `PREVIEW_TRIAL_EMULATOR_OK`: registro/modos, pérdida de respuesta tras commit, reapertura y reintento sin duplicación, nuevo ID explícito, separación de UID, foil, metas y notas conservadas, sin guardar el mazo. Guion de evidencia Library `libfile_fde3_f-1156617cb74c8191abe5f77529b6f602_4ad9fcb433dc819198c4aad25d6dae24` (SHA-256 `2f48811061c9186242f963aff33826227cb3b5293735b63de7d9001d7fd2c87f`).
- Sebastián autorizó continuar y desplegar. Tras resolverse el bloqueo de publicación de Gemini, Git local `main` y `origin/main` coincidieron en `c6c4ea56932a9f05e9d4e7f866ffe08454b920dc`. El commit contiene solo `static/index.html`, `static/css/styles.css`, `static/js/views/decks/{index.js,preview.js,register-collection.js,studio-canvas.js}`. Hosting sirve `20261224-12`; DOT verificó el SHA-256 de los seis recursos públicos contra el paquete probado, todos coinciden byte por byte. El ID interno de release/version no se comprobó en esta revisión.
- DOT navegó la web pública como invitado. Receta pública de Kanata, Studio y preview de un mazo propio temporal local: ambos botones adyacentes y ayudas visibles, 71 faltantes, registro bloqueado sin sesión, Wishlist habilitada. Se verificó la paleta clara y oscura de Studio, los dos inputs radio nativos presentes en el HTML/DOM, Oshi y habilidades, dos grupos de Main y Cheer debajo. El mazo temporal se eliminó; no se escribió inventario ni Wishlist real. La confirmación y escritura autenticadas se probaron en emulador, no con datos de producción.
- No se modificaron reglas, datos de catálogo ni inventario de producción en el ajuste v4.1. El prototipo Rust/SQLite local y su migración siguen fuera del alcance de publicación; preservar los cambios sin commit para una decisión independiente. No repetir despliegue, no borrar recibos ni reabrir la entrega por notas históricas de pausa.
- Cierre formal por Sebastián el 2026-12-28. Sin desarrollo o despliegue web pendiente de HOCG-020.
