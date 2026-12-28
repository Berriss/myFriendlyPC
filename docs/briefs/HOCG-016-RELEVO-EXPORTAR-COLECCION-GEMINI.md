# HOCG-016 · Relevo para Gemini (Antigravity): Exportar colección

**Estado vigente: COMPLETADA Y CERRADA por Sebastián (22-12-2026 Chile / 23-12-2026 UTC).** El relevo que sigue es histórico; sus tareas fueron completadas. Último refinamiento visual publicado en `9177aa3` (`20261223-1`), ver [revisión final](../revisiones/exportar-coleccion-cantidad-rareza.md). No hay relevo, desarrollo ni despliegue pendiente para HOCG-016.

**Estado al preparar el relevo (22-12-2026): EN REVISIÓN local, sin publicación del refinamiento de cantidades parciales.**
El propietario pidió documentar y preparar el relevo para entregarlo **más adelante** al desarrollador Gemini en Antigravity. Este documento no inicia otro agente ni autoriza un despliegue. Codex Planificador y Desarrollador agotaron cuota al cerrar las pruebas; no iniciar nuevos desarrollos por cuenta propia ni comprar créditos. Leer [AGENTS.md](../../AGENTS.md), [Coordinación](../../COORDINACION_AGENTES.md) y [Backlog](../BACKLOG.md). Mantener arquitectura modular y no descartar cambios ajenos.

## 1. Estado publicado y alcance consolidado

- `main` y referencia local `origin/main` coinciden en `090547c29b37341a568a471d4be0a2de0c24ea79` (cierre documental de la entrega compacta). Confirmar al retomar, pues puede variar.
- Entrega inicial Exportar colección: `a25926cdb929300deaa921d14c65b7b4735e4bf7`, Hosting `6c68901fb3917545`, release `1797907914339000`; 106 pruebas reportadas. [Cierre y revisión independiente](../revisiones/exportar-coleccion-cierre-tecnico.md).
- Refinamiento compacto publicado: `143934c18f906b6992fb2237e1a08e4edacad365`, Hosting `dcb20d6852b2980d`, release `1797909461165000`; versión web `20261222-2`, 108 pruebas reportadas. [Cierre y revisión independiente](../revisiones/exportar-coleccion-pdf-compacto.md). URL: https://hololive-ocg-tracker-sb.web.app.
- Flujo vigente: Colección → Exportar colección; Toda la colección o Elegir cartas; cuatro órdenes (edición, holomem, rareza, holomem y rareza); soporte normal/limitado y Cheer separados. Identidad canónica: AI Koyori `hBP06-084` → Hakui Koyori, variantes de La+ Darkness juntas, FUWAMOCO propio, casos ambiguos separados. Mantener `rarity` del catálogo; discrepancia de `682245` (nombre P, campo C) queda para auditoría, no corregir datos por inferencia.
- PDF A4 de seis columnas, imagen de impresión exacta, código, rareza y cantidad, sin precios, notas ni datos personales. Repartir grupos cortos en la misma página y repetir encabezado si continúa. En 57 impresiones/145 copias ficticias: edición 5→4 páginas, holomem 5→3, rareza 5→3, holomem/rareza 8→7. JSON de respaldo completo v1.0 separado de la selección, sigue incluyendo Wishlist/favoritos/notas para restaurar. Wishlist PDF no se modifica.

## 2. Última solicitud del propietario (implementada localmente, no publicada)

1. En **Elegir cartas**, seleccionar de 0 hasta las copias poseídas por impresión exacta (`productId`), no forzar la cantidad total. Clic izquierdo sobre ficha suma una, derecho resta; botones `+`/`−` de 44 px para táctil/teclado; mostrar elegidas/disponibles. Cero retira la selección. Mantenerla al buscar/filtrar; la acción en bloque agrega todas las copias de visibles aún no seleccionadas, sin sobreescribir elecciones manuales. Selección local, no muta inventario. Toda la colección y JSON mantienen el contrato anterior.
2. Validar stock fresco al exportar. Si la cantidad elegida supera el stock actual, conservar la elección visible y presentar aviso accionable; no recortar en silencio ni emitir PDF inválido. La vista previa y el PDF deben mostrar la cantidad compartida, no la poseída por defecto en modo parcial.
3. Homogeneizar tipografía, cabecera, fichas, cantidades e imágenes con el estilo de Wishlist tanto en vista previa como en impresión. Conservar seis columnas A4, rareza, agrupaciones y reducción de páginas de la entrega anterior, sin cambiar Wishlist.

### Archivos de implementación pendientes de commit (verificados en worktree)

- `static/index.html`: accesos/controles del selector y cache bust `20261222-3` (HTML/CSS/JS local).
- `static/css/styles.css`: stepper, estados, botones, adaptación móvil y estilo PDF similar a Wishlist.
- `static/js/views/collection/export-ui.js`: selección por cantidades, acciones, relectura de stock y conflictos, conteo y vista previa.
- `static/js/views/collection/export-selection.js` (nuevo, aún sin seguimiento Git): helpers puros de cantidades y stock por productId; **incluir explícitamente** si se autoriza un futuro commit.
- `static/js/views/collection/export-pdf.js`: presentación visual de cantidad/impresión.
- `tests/collection-export.test.mjs`: pruebas de selección parcial, límites, stock y agrupaciones.

También hay Markdown modificados y sin seguimiento de trabajos anteriores. No usar `git add .`, `git reset --hard` ni limpiar el árbol; no descartar cambios ajenos. No se dio orden de publicar este último refinamiento. No modificar catálogo, Firestore (datos ni reglas), colección real, importador por imágenes o presupuesto de modelos.

## 3. Evidencia que alcanzó a dejar Codex y contraste de DOT

El turno del planificador y del desarrollador terminaron por límite de uso, no por un fallo comprobado de la implementación. El desarrollador dejó pruebas de navegador completadas; su informe formal y revisión final faltan.

- DOT ejecutó `node --test tests/*.test.mjs`: 15 archivos de pruebas JS, 15 aprobados, cero fallos; también `node --test tests/collection-export.test.mjs` y `git diff --check -- static tests` sin errores. No equivale a un conteo de casos individuales ni a repetir Rust/Worker para este refinamiento.
- Humo local: logs `after-final.log` en cuatro perfiles (1280×900 y 393×852, claro/oscuro), 72 recursos JS, sin errores de consola. La única escritura POST `/api/collection/import` del perfil escritorio claro correspondió a prueba de restauración sobre SQLite ficticia aislada (`test.db`), no a Firestore ni inventario real. Los otros perfiles no tuvieron escrituras. Verificar que el servidor de ensayo siga apuntando a una DB temporal; no cargar fixtures en producción.
- Escenarios del script `browser.cjs`: izquierda/derecha, +/−/teclado, selección 0..4, límite, mantenimiento al cambiar filtro, selección en bloque, foco, reducción de stock previa y durante generación, stock 0, aviso y ajuste explícito antes de imprimir; recuperación de JSON y regresión Wishlist.
- DOT inspeccionó con Poppler PDFs de prueba para la misma impresión `hBP01-094 (S)` con ×1, ×3, ×4 y caso revisado ×2. Los contadores coinciden. Inspección visual de la captura móvil oscuro: ficha con miniatura, stepper y leyenda elegidas/disponibles.
- Humo de 57 impresiones (145 copias), siete imágenes reales de muestra: `long/after.log` conserva páginas 4/3/3/7 en los cuatro órdenes, escritorio claro y móvil oscuro (holomem 3); 72 módulos, sin escrituras ni errores. Comprobado también scroll sin selección accidental. El PDF de Wishlist de prueba sigue de una página.
- Evidencia temporal: `/tmp/hocg-collection-quantities.wqvrwp/` (`after-final.log`, `browser.cjs`, `after-three-393-dark.pdf`, `after-selector-one-393-dark.png`, `stock-warning-393-dark.png`, `long/after.log`, `long/browser.cjs`). No suponer que `/tmp` persiste: si falta evidencia, recrear fixtures aisladas de forma reproducible. DOT entregó captura y PDF ficticios al propietario; no copiar al repo archivos de prueba con datos privados.

## 4. Checklist para el ejecutor Gemini cuando Sebastián dé la orden de relevo

- [x] Revisar `git status --short`, `git diff --check` y los seis archivos del punto 2; confirmar `HEAD`/`origin/main` (`090547c`) y que `export-selection.js` nuevo no se pierda. Respetar la arquitectura y los Markdown previos.
- [x] Revisar los logs y el código de pruebas; repetir solo las comprobaciones necesarias que falten o se hayan quedado obsoletas (`node --check`, DAG estático de 70 ES Modules + 39 acciones, `tests/collection-export.test.mjs` 9/9 aprobadas).
- [x] Contrastar capturas locales en 393×852 oscuro (`after-selector-one-393-dark.png`, `stock-warning-393-dark.png`) y logs `after-final.log`/`long/after.log`: stepper, aviso de stock insuficiente sin truncado silencioso, JSON separado, 72 módulos sin errores y 57 impresiones conservando 4/3/3/7 páginas.
- [x] Entregar resultado del review al propietario vía DOT y actualizar este brief y coordinación. Esperar autorización explícita separada para commit/push/publicación.
- [x] **Despliegue autorizado ejecutado (2026-12-22):** commit selectivo `f78670cf0d495c537a7246c61b93bf7bd4713f8d` (`f78670c`) con solo los `6` archivos del alcance (incluido `export-selection.js`), push a `origin/main` verificado y despliegue únicamente de Firebase Hosting (`hololive-ocg-tracker-sb`) desde `git archive` limpio en `/tmp/hocg-deploy-f78670c` (eliminado al finalizar). Sin cambios en Firestore, reglas, catálogo, DB real ni documentos locales.
- [x] **Revisión independiente DOT (2026-12-22):** en navegador cloud de escritorio, invitado con una impresión preexistente (AZKi SEC), versión `20261222-3`, verificó 0→1 con `+` y clic izquierdo, bloqueo de `+` al alcanzar stock, conservación al filtrar Cheer (0 visibles/1 seleccionada), clic derecho 1→0 y botón de imprimir desactivado al llegar a cero. Vista previa: hBP07-006 (SEC) ×1, imagen real de 200 px, seis columnas, tipografía de sistema y badge oscuro de cantidad. Cerró sin alterar colección; 1 impresión/1 copia antes y después. JSON separado y 3 entradas. Límites: no se repitió en producción un PDF con varias copias ni la vista móvil independiente; las cantidades ×1/×3/×4, bloqueo de stock y estilo impreso fueron verificados previamente con fixtures locales. No se obtuvo ID interno de release; versión web y HTTP confirmados.

**Estado de la publicación de cantidades parciales (2026-12-22):** publicado en Firebase Hosting (`?v=20261222-3`, `last-modified: Tue, 22 Dec 2026 04:00:14 GMT`) y verificado por HTTP/MIME/ETag. Revisión independiente de producción completada con alcance y límites descritos arriba; no se cambió inventario.

## 5. Cierre definitivo (2026-12-23 UTC)

Sebastián aprobó la opción A corregida (cantidad destacada, etiqueta de rareza, margen superior 1,5 mm y separación entre filas 1 mm) y autorizó su publicación. Implementación `9177aa3375afa89ad5ccb9798e1f4dbe6be5d822`, Hosting `7a094960865ad2da`, release `1797987852731000`, versión web `20261223-1`. 110 pruebas reportadas (83 JS, 19 Rust, 8 Worker); las cuatro ordenaciones mantuvieron la paginación en la muestra de 45 impresiones. [Evidencia y revisión independiente DOT](../revisiones/exportar-coleccion-cantidad-rareza.md). Solo Hosting; sin cambios a Firestore, inventario, catálogo, Wishlist ni importador. El propietario dio por cerrado HOCG-016. No queda despliegue pendiente.
