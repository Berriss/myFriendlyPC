# HOCG-006 · Importación web desde Bushiroad Deck Log

18 de diciembre de 2026 · Codex Planificador · Base `97027ad` · [Backlog](../BACKLOG.md) · Investigación previa al [piloto aprobado](../briefs/HOCG-006B-worker-deck-log.md)

**Alcance vigente según [DEC-010 a DEC-013](../DECISIONES.md#dec-010).** Priorizar [HOCG-006B, importación directa de Deck Log](HOCG-006B-impresiones-deck-log.md). Las alternativas de archivos externos evaluadas a continuación quedan fuera de esta fase. La decisión posterior establece fidelidad por defecto y simplificación opcional. La [revisión del piloto](../revisiones/HOCG-006B-worker-revision-01.md) registra los resultados posteriores a esta investigación.

## Resultado de la investigación

- La consulta de solo lectura de [Cloud Billing](https://cloud.google.com/billing/docs/reference/rest/v1/projects/getBillingInfo) para `hololive-ocg-tracker-sb` devolvió facturación desactivada y ninguna cuenta vinculada. El proyecto está en [Spark](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans). No se modificó la configuración.
- La [web oficial del juego](https://en.hololive-official-cardgame.com/deck/) recomienda Deck Log para crear y compartir recetas. Un código compartido puede corresponder a un mazo de un jugador. Importarlo no lo convierte en recomendación oficial ni acredita sus resultados competitivos.
- El [importador local](../../scripts/fetch_decklog.py) recuperó la receta EN [3WACT](https://decklog-en.bushiroad.com/view/3WACT) de Kazama Iroha con Oshi hBP06-003, 50 Main y 20 Cheer. Los 21 números aparecen en SQLite y 20 tienen varias impresiones. Una consulta HTTP de contraste con el origen de la web publicada devolvió HTTP 200 con dos bytes, sin receta ni cabecera de [acceso entre orígenes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS). Evitar depender de una consulta directa desde JavaScript.
- En [Firebase](../../static/js/firebase-cloud.js#L2437) ya existe el contrato de importación y el [catálogo en memoria](../../static/js/firebase-cloud.js#L2660) resuelve las cartas. El control está en el [editor de recomendados](../../static/js/views/decks/preset-editor.js#L328), restringido a administradores. En SQLite ninguna de las 115 recetas importadas tiene código Deck Log. No se puede resolver cualquier código buscando solo en esas recetas.

## Primera versión propuesta

1. Añadir **Deck Log** al diálogo de importación de Mis Mazos junto a lista y JSON. En la web, empezar con jugadores que hayan iniciado sesión. Mantener la edición de recomendados bajo el permiso de administrador. Mantener la carga manual de lista y JSON para invitados.
2. Aceptar código EN por defecto o enlace oficial EN/JP. Inferir región desde la URL y mostrarla. En códigos sueltos permitir selección de región. No inferir región por el nombre de la carta. Probar EN primero y habilitar JP tras validar un ejemplo real con paridad local.
3. Mostrar nombre, Oshi, totales, números ausentes, avisos HOCG-009 y criterio de impresión. Proponer la impresión estándar disponible y permitir editar en Studio. Ofrecer **Abrir en Studio** como borrador independiente. Guardar únicamente a petición del usuario. Si la consulta falla, conservar el borrador anterior y ofrecer lista o JSON.
4. Compartir la lógica entre los dos importadores dentro de Mazos. Conservar el contrato normalizado con código, región, título, número de Oshi y líneas por número, zona y cantidad. Reutilizar el backend local existente. Ningún cambio de esquema ni importación masiva.

## Infraestructura y control de coste

**Opción preferida para conservar Spark.** Probar un Cloudflare Worker Free aislado. La web usaría el punto de integración existente. El servicio solo consulta mazos públicos a petición del jugador. Solicitar solo región y código normalizados, admitir únicamente los dos destinos fijos de Deck Log, rechazar otros juegos y limitar tamaño, tiempo y frecuencia. Verificar en servidor el [token de Firebase Auth](https://firebase.google.com/docs/auth/admin/verify-id-tokens) y restringir los orígenes web. No enviar el token a Bushiroad, registrar datos de cuentas ni conceder al servicio permisos de escritura en Firestore.

Guardar temporalmente en el navegador la receta por región y código durante 15 minutos, con opción de actualizar. Evitar peticiones duplicadas. Disponer de un interruptor para volver a lista y JSON. En una primera prueba limitar a cinco consultas por minuto por usuario. Evaluar los límites reales del servicio antes de su apertura general.

El [plan gratuito de Workers](https://developers.cloudflare.com/workers/platform/pricing/) incluye 100.000 solicitudes diarias por cuenta y 10 ms de CPU por invocación. Los [límites](https://developers.cloudflare.com/workers/platform/limits/) excluyen la espera de red del tiempo de CPU. El servicio puede rechazar consultas si se exceden las cuotas. Contar también las solicitudes previas CORS. Medir la validación de identidad y el procesamiento del JSON dentro de esos 10 ms. El coste operativo de esta alternativa es mantener un proveedor adicional.

**Opción íntegramente en Google.** Función HTTPS de segunda generación, idealmente en Python para reutilizar el parser, con cero instancias mínimas, máximo inicial de una instancia y tiempo de espera corto. Requiere [Blaze](https://firebase.google.com/docs/functions/get-started). Usar el endpoint directo y evitar transferencias adicionales a través de Hosting. La cuenta de facturación afecta al proyecto completo. Usar alertas, revisar los [controles de gasto disponibles](https://firebase.google.com/docs/projects/billing/avoid-surprise-bills) y limpiar artefactos de despliegue. Las alertas por sí solas no detienen el servicio.

Estimación ilustrativa de ejecución en USD con [Cloud Run por solicitud en us-central1](https://cloud.google.com/run/pricing), 1 vCPU, 512 MiB, 2 segundos facturables por consulta, sin concurrencia ni reintentos. Se supone disponible toda la cuota mensual de 180.000 vCPU-s, 360.000 GiB-s y 2 millones de solicitudes. Las cuotas se comparten por cuenta de facturación.

| Consultas al mes sin caché | vCPU-s | GiB-s | Ejecución mensual estimada |
| ---: | ---: | ---: | ---: |
| 100 | 200 | 100 | USD 0 |
| 1.000 | 2.000 | 1.000 | USD 0 |
| 10.000 | 20.000 | 10.000 | USD 0 |
| 100.000 | 200.000 | 100.000 | USD 0,48 |

El último caso cobra 20.000 vCPU-s a USD 0,000024. Son escenarios, no una medición del tiempo de respuesta ni una factura garantizada. Excluyen arranques adicionales, red, registros, compilación y almacenamiento de artefactos. Revisar [precios de Firebase](https://firebase.google.com/pricing) antes de habilitar facturación.

Ambas opciones pueden preparar la vista previa sin lecturas o escrituras adicionales de Firestore por carta, una vez cargado el catálogo. [Guardar un mazo personal](../../static/js/firebase-cloud.js#L2321) usa un documento y puede generar lecturas de sincronización. Las [cuotas de Firestore](https://firebase.google.com/docs/firestore/pricing) se comparten con el uso habitual de la aplicación.

## Validación previa a la entrega

No se encontró una garantía de API pública estable para terceros en la documentación consultada. Verificar condiciones de uso y disponibilidad desde el proveedor elegido antes de abrir la integración. Si la fuente no admite ese uso, conservar el flujo manual. No depender de un intermediario público de terceros que reciba URLs arbitrarias.

Probar con 3WACT, un enlace JP, un mazo de otro juego, código privado o inexistente, cartas ausentes, aviso EN, caída del proveedor y caché. Confirmar que importar no crea documentos, que solo el administrador publica recomendados y que guardar en Mis Mazos no altera recetas públicas. Validar en móvil y escritorio. Ningún proveedor adicional fue activado y no se ha encargado la implementación.

## Alternativa de Qrimpuff · 18 de diciembre de 2026

Revisión de [hOCG Deck Converter](https://qrimpuff.github.io/hocg-deck-convert/) y del [código en 0e83a28](https://github.com/Qrimpuff/hocg-deck-convert/tree/0e83a28407730758e75ac4dbfc219c31b094179a). La web usa Rust y Dioxus. [El cliente](https://github.com/Qrimpuff/hocg-deck-convert/blob/0e83a28407730758e75ac4dbfc219c31b094179a/src/sources/deck_log.rs#L71-L121) envía el código y un identificador opcional de juego a `/view-deck` de [un servicio en Render](https://github.com/Qrimpuff/hocg-deck-convert/blob/0e83a28407730758e75ac4dbfc219c31b094179a/src/main.rs#L49). Distingue tres rutas de Deck Log, incluida `decklog-en.bushiroad.com/ja/view/` (108), además de EN (8) y JP (9). Revisar los tres casos antes de generalizar el selector de región. El conversor usa `manage_id` junto al idioma para distinguir impresiones. El parser actual de myFriendlyPC agrupa por número y zona, perdiendo esa distinción.

La [licencia MIT](https://github.com/Qrimpuff/hocg-deck-convert/blob/0e83a28407730758e75ac4dbfc219c31b094179a/LICENSE) permite adaptar el código publicado conservando los avisos pertinentes. No localicé el backend entre los repositorios públicos del autor ni una autorización de uso externo de su infraestructura. En la consulta desde el conversor observé HTTP 200 y `Access-Control-Allow-Origin: https://qrimpuff.github.io`. Esa respuesta acredita el funcionamiento para su origen. El acceso desde Firebase queda sin confirmar. Condicionar una conexión directa con Render a un acuerdo con el autor sobre orígenes, cuotas y continuidad.

### Prueba de compatibilidad

Importé el código público [3WACT](https://decklog-en.bushiroad.com/view/3WACT) desde la interfaz del conversor en un perfil temporal. Sus exportaciones [CSV](https://github.com/Qrimpuff/hocg-deck-convert/blob/0e83a28407730758e75ac4dbfc219c31b094179a/src/sources/csv.rs#L9-L35) y [holoDelta](https://github.com/Qrimpuff/hocg-deck-convert/blob/0e83a28407730758e75ac4dbfc219c31b094179a/src/sources/holodelta.rs#L59-L105) coincidieron por número, zona y cantidad.

- El JSON de holoDelta usa `oshi`, `deck` y `cheerDeck`. El [importador actual](../../static/js/views/decks/index.js#L459) devolvió cero líneas y ninguna Oshi al probarlo sin adaptar. Añadir detección de formato antes de reemplazar el borrador.
- En el CSV, extraje el ID de producto de la columna `TCGplayer URL` sin visitar las URLs. Las 21 filas coincidieron por ID, número y rareza en SQLite. Por ejemplo, las tres Friendly PC eran del producto 690108. En otros CSV pueden faltar columnas, enlaces o productos. Si hay varias candidatas, mostrar la ambigüedad y permitir elegir.
- Convertí la receta temporalmente a `hocg-deck-1.0` y la abrí como invitado en la web publicada. Coincidieron la Oshi 699270 y las 20 líneas de Main y Cheer, con 50 y 20 copias respectivamente. Sin códigos pendientes ni excesos EN. No guardé el mazo ni modifiqué la aplicación.

### Recomendación actualizada

Para pegar un código directamente en Mis Mazos, mantener el piloto propio condicionado a la compatibilidad y las condiciones de Bushiroad. Validar identidad de juego, zona, cantidades e impresión antes de combinar filas. Para una entrega independiente sin añadir servicios, admitir el CSV de Qrimpuff mediante archivo o pegado, aprovechando el catálogo cargado y el mismo borrador de Studio. Este segundo flujo exige pasar por otra web. El JSON de holoDelta puede añadirse si hay demanda. Evitar trasladar todo el frontend o depender de la instancia ajena. No se ha contratado infraestructura ni se ha solicitado acceso al autor.
