# HOCG-020 · Relevo de corrección visual v4.1 para Gemini / Antigravity

**Estado final (2026-12-28): COMPLETADA (web).** El relevo se ejecutó y la publicación `c6c4ea56932a9f05e9d4e7f866ffe08454b920dc` (`20261224-12`) quedó verificada por DOT. Sebastián dio por cerrada la entrega. El contenido siguiente conserva el historial de la pausa, no son órdenes pendientes. Ver [cierre y pruebas](../revisiones/HOCG-020-studio.md#2026-12-28--cierre-definitivo-v41-gemini--dot).

## Punto de partida y alcance

- Rama `main`, HEAD y referencia local `origin/main` comprobados por DOT en `572a9ad388bc55cd7864aa1f90fd856cb2f127b5` (corrección previa de color de Wishlist).
- HOCG-020 original fue publicado en `17e3dbd2756e5852a48e58d18cc0d13dcb5c7ee2`, Hosting `10b9cb98a50fb223`, release `1798434923433000`, web `20261224-10`; ruleset Firestore activo reportado `7c462117-3501-49bc-a3ee-eb4decd8ac11`. Regla única de comprobantes propios `users/{uid}/collectionBatches/{operationId}` permite get/create al dueño registrado, no list/update/delete.
- Ajuste de color de Studio publicado luego en `572a9ad`, Hosting `22b38aa69d66ae55`, release `1798435327253000`, web `20261224-11`. Claro texto #87234D sobre #FFF0F5 (8,01:1), oscuro #FFE0ED sobre #602143 (9,54:1).
- Corrección actual **sin commit/push/deploy**: v4.1 fiel a la maqueta final, radio buttons nativos en lugar de select, acciones Registrar mazo en mi colección y Añadir faltantes a Wishlist juntas, con cantidades y explicaciones visibles; reutilizar bloque y diálogo en Studio, preview Mis Mazos (incluido importado) y Trial/Recomendados. Mantener Oshi prominente, Principal amplio agrupado en Holomems y Soporte, Cheer pequeño debajo y buscador a la derecha; sin rediseño adicional. Modal con «Todas las copias del mazo» / «Solo las copias faltantes», sin texto que suponga compra, confirmación y detalle por impresión/zona; no guardar ni cambiar el mazo al registrar.
- Maqueta final aprobada: My-Friendly-PC-Mazo-a-Coleccion-v4-1.html (Library ID `libfile_fde3_f-9eb334e3a4c88191920572e6398203cb_4ad9fcb433dc819198c4aad25d6dae24`). Comparación local `/tmp/v41-review.8nrF/comparacion.html`; ZIP Library `libfile_fde3_f-3e7b7855ec908191b050cfd4955f9be8_4ad9fcb433dc819198c4aad25d6dae24`. Capturas individuales ya entregadas a Sebastián; ejemplos ficticios de 9 copias. Las rutas temporales pueden desaparecer: conservar evidencia Library.

## Archivos locales del ajuste web (seis, no mezclar)

1. `static/index.html`: host común, modal global con campo de radios y tabla; candidato de versión `20261224-12`.
2. `static/css/styles.css`: rejilla 2 columnas, móvil 1, foco y estilos del modal/CTA.
3. `static/js/views/decks/register-collection.js`: renderInventoryActions común, cálculo por impresión, diálogo y recuperación.
4. `static/js/views/decks/index.js`: conexión de eventos y refresco de preview/stock.
5. `static/js/views/decks/preview.js`: reutiliza acciones en preview.
6. `static/js/views/decks/studio-canvas.js`: reutiliza acciones en Studio.

**No incluir** los cambios locales de backend SQLite (`src/api.rs`, `src/db/mod.rs`, `src/db/sqlite.rs`, nuevo `src/api/collection_batch.rs`), el parche documental de reglas histórico, ni documentación ajena en el commit web. Preservar todos los cambios M/?? preexistentes. Sin migración real, sin escritura administrativa, sin alterar reglas de producción. No borrar comprobantes ni resetear inventario. Examinar `git status --short` y diff específico, no usar git add -A/reset/clean.

## Evidencia y revisión DOT

- Ejecutor: 90 pruebas JS, 24 recorridos Brave de 320/390/1280/1440 en claro/oscuro y tres entradas (Studio, preview propio, Trial), 8 recorridos adicionales importación JSON. Pruebas con API ficticia: modalidades, Wishlist, teclas y Escape, devolución de foco, invitado, recuperación con el mismo ID y sin llamadas de guardado de mazo. El adaptador simulado NO es una prueba integrada del emulador.
- DOT volvió a ejecutar `node --test --test-isolation=none tests/*.test.mjs`: 90/90; también 18/18 archivos con aislamiento por defecto. `node --check` sobre los cuatro módulos JS modificados y `git diff --check` sobre los seis recursos, ambos sin errores. Inspección de código y capturas realizada sin cambiar código ni datos. Capturas verificadas: Studio oscuro 1440 (dos acciones juntas, texto debajo, Wishlist ciruela), diálogo preview propio oscuro 1440 (ambos radios, cantidades, desglose y tabla), Trial 390 oscuro (acciones apiladas con sus explicaciones). No se ejecutó la nueva UI conectada al emulador.
- Revisión estática encontró **posible regresión de invitado**: `renderInventoryActions` en register-collection.js llama a owner() y deshabilita tanto Registro como Wishlist cuando cloud guest no tiene sesión, mientras que la Wishlist anterior podía persistirse localmente mediante persistCollectionEntry/saveGuestStateToStorage. Reproducir con invitado ficticio, distinguir bloqueo obligatorio de Registrar de la conducta existente de Wishlist y conservarla salvo indicación distinta del propietario. No ampliar permisos cloud. Validar también que añadir metas preserves cantidades normal/foil y notas (el adapter general anterior tiene rutas de escritura de cantidad absoluta; no adjudicar un nuevo defecto al ajuste sin reproducirlo).
- Confirmar que los conteos del modal y las acciones sean coherentes con coverageExact y el stock real al actualizar la preview propia/Trial y que no se ofrezca otro registro de faltantes innecesario. Conservar la recuperación idempotente previa; no cambiar su regla ni recibos.
- Codex alcanzó límite mientras preparaba la prueba integrada. No comprar créditos ni cambiar plan. El administrador de pruebas anterior ejecutó el JAR oficial Firestore 1.23.0 con Java **25**, no 21, en DOT Cloud, demo-hocg020. Artefactos temporales en `/tmp/hocg020-test/` de ese entorno: JAR hash MD5 d30d8d25f8417eb178c6cb8336c493a2, Corretto 25 y navegador. Paquete de pruebas anterior Library `libfile_fde3_f-1583b545bae48191b1c04681b0eee84b_4ad9fcb433dc819198c4aad25d6dae24`. No hay Java en la computadora local; no instalar globalmente sin permiso.

## Siguiente paso al retomar

1. Leer AGENTS.md, esta ficha, bitácora HOCG-020 y la maqueta v4.1. Examinar seis archivos web y cualquier cambio de agente nuevo; no rehacer ni repetir el despliegue original.
2. Resolver/verificar regresión de Wishlist invitado; probar cantidades, flags, notas, foil y cobertura. Conectar UI candidata al SDK en emulador aislado `demo-hocg020` (cuentas e inventario sintéticos, sin red Firebase real). Probar ambas modalidades desde edición y ambas previews, con respuesta perdida tras commit, cierre y reapertura con mismo ID, dos pestañas, rechazo definitivo, cambio UID y nuevo registro explícito. Confirmar que no guarda/modifica el mazo. Conservar comportamiento del módulo Wishlist y persistencia de recibos. Ejecutar pruebas de estilo/teclado, DAG y suites requeridas por AGENTS.md.
3. Comparar de nuevo modal y CTAs visibles con maqueta, 320/390/1280/1440 ambos temas, y reportar evidencia. Si falta el emulador, decirlo; no equiparar mocks con integración.
4. Solicitar autorización para **el nuevo ajuste web** antes de commit selectivo/push/deploy solo Hosting. La regla publicada ya existe y **no se debe volver a desplegar**. Revalidar SHA remoto, versión de Hosting y prueba como invitado, sin datos reales. La migración/backend SQLite sigue aparte y no está autorizada sobre una base real. En caso de reparación, revertir solo interfaz y conservar stock/recibos; no usar rollback de reglas ni eliminar recibos por un cambio visual.

La tarea queda pausada a solicitud del propietario; este documento no es una orden de implementación o publicación para Gemini.

## Actualización 2026-12-28 · Gemini en Antigravity

- **Regresión Wishlist invitado corregida:** en `static/js/views/decks/register-collection.js`, `renderInventoryActions()` separó `invReason` (solo `inventory(deck)` y `verified`) de `regReason` (incluye `owner()`). En modo invitado cloud, `＋ Registrar mazo en mi colección` sigue deshabilitado con `"Inicia sesión para registrar cartas."`, mientras `♥ Añadir faltantes a Wishlist` permanece habilitado con el conteo exacto de faltantes.
- **Verificaciones locales:**
  - `node --check static/js/views/decks/register-collection.js`: OK.
  - `git diff --check` sobre los 6 recursos web: limpio.
  - `node --test --test-isolation=none tests/*.test.mjs`: `90/90` aprobadas (`593ms`).
  - Prueba focalizada ESM de `renderInventoryActions()`: invitado cloud (`regDisabled: true`, `wishDisabled: false`, `hasLoginMsg: true`, `hasWishCount: true`) y autenticado (`AUTH_OK`).
- **Bloqueo real para publicar:** en este equipo no hay Java (`NO_JAVA`) ni caché de emulador Firestore (`NO_EMU_CACHE`), por lo que **no se ejecutó** la prueba integrada contra `demo-hocg020` (pérdida de respuesta, reintentos con mismo ID, cambio de UID, no guardado del mazo). Siguiendo el criterio de no publicar sin pruebas suficientes, **no se realizó commit, push ni despliegue de Hosting** ni se instaló software global. Pendiente ejecutar la matriz integrada en DOT Cloud con Java 25 + JAR `cloud-firestore-emulator-v1.23.0.jar` antes de publicar los 6 archivos web.

## Resolución final del relevo

La regresión de invitado fue corregida por Gemini; DOT ejecutó y aprobó la prueba integrada del Studio y ambas previsualizaciones contra el emulador aislado, incluyendo durabilidad, reintento e aislamiento de usuarios. El commit selectivo y Hosting están publicados, los seis hashes coinciden con lo probado. Se comprobó además la interfaz pública como invitado. La autorización y la publicación ya se resolvieron, no se debe repetir el despliegue. La migración local SQLite permanece fuera del alcance y no se autoriza por este cierre.
