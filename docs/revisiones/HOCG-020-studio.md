# HOCG-020 · Studio v4.1 · Entrega local parcial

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
