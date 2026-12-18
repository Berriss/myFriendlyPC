# HOCG-006B · Impresiones al importar desde Bushiroad Deck Log

18 de diciembre de 2026 · Codex Planificador · Base `97027ad` · [DEC-010](../DECISIONES.md#dec-010) · [Investigación inicial](HOCG-006-deck-log-web.md)

## Dictamen

Priorizar códigos y enlaces de Deck Log. Conservar la rareza y el identificador entregados por Bushiroad y aprovechar la relación con productos de Qrimpuff como referencia contrastada. Según [DEC-011](../DECISIONES.md#dec-011), una diferencia de edición por sí sola no exige intervención si coinciden número, arte y rareza. Mantener identificable el producto utilizado para precios, propiedad y Wishlist.

## Comportamiento de la importación

- **Aislada del catálogo.** Consultar el índice auxiliar de solo lectura al importar. Traducir la receta a productos existentes del catálogo de myFriendlyPC. Conservar las ediciones, identificadores, precios, posesión y metas individuales de cada producto. No modificar la sincronización con TCGplayer, los mazos anteriores ni las reglas generales de la colección. Si el índice falla, señalar las versiones pendientes y conservar el borrador.
- **Fiel por defecto.** Conservar el arte y la rareza de cada línea. Dos productos se pueden intercambiar en el borrador solo si está verificada la igualdad de número, arte y rareza. Compartir nombre, rareza o un índice de similitud visual por sí solo no basta. Si faltan datos o hay conflicto, ofrecer revisión. Los 41 casos con varias ediciones del análisis original requieren validar esa equivalencia antes de automatizarla.
- **Simplificar rarezas.** Propuesta de interfaz mediante un interruptor desactivado que recompute la vista previa desde el original. Proponer la versión base del mismo número, sin alterar zona ni cantidad. Mostrar los cambios de rareza y arte antes de aplicarlos. Conservar el original si no se identifica una base inequívoca. Al desactivar, restaurar la receta fiel. No elegir por precio.
- **Elección técnica propuesta.** Entre equivalentes confirmados disponibles en el catálogo activo, usar primero las copias que tiene el jugador. Repartir las cantidades entre productos cuando haga falta y resolver empates de forma estable. Por ejemplo, cuatro Friendly PC C idénticas pueden representarse con dos copias de cada starter. Cada copia cuenta una vez en ese mazo. Si hay faltantes, asignar solo las copias restantes a un producto equivalente identificable. Recalcular contra la colección durante la importación. Después de guardar rigen las referencias por producto de [Studio](../../static/js/views/decks/index.js#L241), [cobertura](../../static/js/views/decks/rules.js#L143) y [Wishlist](../../static/js/views/decks/wishlist.js). La reasignación automática ante cambios posteriores de inventario queda fuera de este alcance.

## Fuentes y límites

- En las dos recetas públicas consultadas, Bushiroad devuelve `game_title_id`, y por línea `manage_id`, `rare`, `img`, `card_number` y cantidad. La [extracción local](../../scripts/fetch_decklog.py#L66) agrupa antes de conocer la impresión. [Rust](../../src/api.rs#L1405) y [Firebase](../../static/js/firebase-cloud.js#L2660) eligen por número, dando preferencia a rarezas base. Ambas decisiones pueden perder información.
- El [modelo de Qrimpuff](https://github.com/Qrimpuff/hocg-fan-sim-assets/blob/ef28b1ac80953f3131756b2e94b01afd45621ac8/model/src/lib.rs#L604-L645) relaciona identificadores por idioma con ilustraciones, rareza, productos por mercado y posibles IDs de TCGplayer. [El cálculo de correspondencias](https://github.com/Qrimpuff/hocg-fan-sim-assets/blob/ef28b1ac80953f3131756b2e94b01afd45621ac8/cli/src/price_check.rs#L731-L881) incluye heurísticas y comparación de imágenes. Conviene validar cada coincidencia antes de usarla.
- Se analizaron [hocg_cards.json](https://qrimpuff.github.io/hocg-fan-sim-assets/hocg_cards.json) y [hocg_products.json](https://qrimpuff.github.io/hocg-fan-sim-assets/hocg_products.json) sin ejecutar el recolector ni descargar imágenes. La [licencia MIT](https://github.com/Qrimpuff/hocg-fan-sim-assets/blob/ef28b1ac80953f3131756b2e94b01afd45621ac8/LICENSE) acompaña al código. Antes de distribuir un índice derivado, confirmar las condiciones aplicables a los datos. Conservar la atribución correspondiente y excluir imágenes y textos de las cartas.

## Cruce de catálogos

Leí el catálogo en memoria de la web en modo invitado y confirmé que el origen era Cloud Firestore. Había 2.286 productos de cartas en la web y 2.304 en SQLite, excluyendo sellados. Las claves de las fichas comunes coincidieron. Encontré 19 productos solo locales y uno solo web. El catálogo estático coincidió con SQLite en producto, número, rareza y edición. No se modificaron datos.

El denominador es el conjunto de 2.282 identificadores EN distintos con `manage_id.en` en Qrimpuff. Para cada uno se cruzó número normalizado, rareza, edición en `products.en` y producto TCGplayer. Se normalizaron los códigos de set del catálogo, por ejemplo SD012E a hSD12, S01E a hYS01 y hOCGP al grupo de promos hPR. Se exigió una sola ilustración para la clave, una sola edición, un solo ID sugerido y un solo producto de catálogo compatible que coincidiera con ese ID.

| Resultado por identificador EN | Web | SQLite |
| --- | ---: | ---: |
| Producto único de una edición concreta | 2.077 | 2.077 |
| Producto único en el grupo de promos, sin inferir evento de entrega | 142 | 141 |
| Varias ediciones para una impresión | 41 | 41 |
| Varios productos con el mismo número, rareza y edición | 14 | 14 |
| Discrepancia de rareza o edición | 8 | 8 |
| Producto ausente | 0 | 1 |
| **Total** | **2.282** | **2.282** |

En la web, 2.219 de 2.282 (97,24 %) admiten una propuesta única bajo el filtro. Es cobertura del cruce, no una tasa de aciertos verificada manualmente ni una estimación de mazos completos. De esos casos, 297 tenían varios candidatos al mirar únicamente número y rareza. Las [63 excepciones de la web](HOCG-006B-excepciones-en.md) requieren tratamiento explícito.

Ejemplo de ambigüedad real. [Friendly PC 1231](https://en.hololive-official-cardgame.com/cardlist/?id=1231) corresponde a hBP05 C, producto 690108. [Friendly PC 1702](https://en.hololive-official-cardgame.com/cardlist/?id=1702) también es hBP05-074 C. La ficha oficial incluye Oshi Advent y Oshi Justice. SQLite contiene 707388 y 707411, mientras la web solo dispone del primero. La ausencia de 707411 en la web no determina el origen de la copia.

## Recetas de control

- [3WACT EN](https://decklog-en.bushiroad.com/view/3WACT). Las 21 líneas, incluidas Oshi y Cheer, coincidieron por identificador, número, rareza y ruta de imagen sin extensión. Veinte líneas pasaron el filtro, incluida la Oshi y las 50 Main. La línea restante, [Green Cheer](https://en.hololive-official-cardgame.com/cardlist/?id=24) ×20, corresponde a varios productos. La anterior prueba por CSV identificó un producto compatible por línea. Eso no demostraba la procedencia exacta de las Cheers.
- Simulé el orden de selección actual en ambos catálogos. Frente al cruce, cambian 8 líneas de Main, equivalentes a 20 copias. Hay 10 comunes de otra edición, 5 copias S y 5 P. Las siete [Kazama Iroha hBP01-048](https://en.hololive-official-cardgame.com/cardlist/?id=1489) proceden de hBP06 (699246), aunque el selector actual prefiere hBP01 (645668). Las tres [Sub PC](https://en.hololive-official-cardgame.com/cardlist/?id=570) son promocionales (664998).
- [6ADJR JP](https://decklog.bushiroad.com/view/6ADJR). Coincidieron las 18 líneas con los identificadores, rarezas y referencias de imagen japoneses. Quince tienen una correspondencia EN única, dos Cheers admiten varias ediciones y cuatro copias de hSD01-003 carecen de equivalente EN en esa ilustración. Un producto inglés equivalente no acredita posesión de la impresión japonesa. El identificador 24 representa aquí a la Oshi hBP01-002 y en 3WACT a Green Cheer. La región es parte de la clave.

## Prioridad de desarrollo propuesta

Actualización del 18 de diciembre de 2026 · El propietario aprobó empezar por el punto 1. Ver [brief del piloto](../briefs/HOCG-006B-worker-deck-log.md) y [revisión](../revisiones/HOCG-006B-worker-revision-01.md). Los puntos siguientes corresponden a la integración posterior.

1. Probar la consulta directa por código o enlace EN mediante un intermediario propio en el plan gratuito, sin activar Blaze. Mantener los datos originales por línea y una clave con juego, idioma, número e identificador. Separar Oshi, Main y Cheer. Detectar los enlaces JP y la ruta internacional japonesa antes de resolver. Validar el juego y la variante de URL. Evitar asignaciones EN silenciosas.
2. Evaluar un índice estático versionado, cargado bajo demanda. Una prueba en memoria con las 2.219 coincidencias EN ocupó unos 88 KB de JSON y 17 KB gzip, sin incluir excepciones ni JP. Regenerar y auditar fuera de la importación. Comprobar en cada consulta que el producto siga en el catálogo activo y que coincidan los campos de Deck Log. Evitar lecturas de Firestore por carta.
3. Separar líneas de impresiones distintas hasta resolver el producto. Sumar cantidades solo por zona y producto para la receta. HOCG-009 seguirá contando por número de carta. Mostrar faltantes, ambigüedades y diferencias antes de abrir Studio. No presentar como exacta una impresión sustituta ni cambiar automáticamente colección, Wishlist o mazos publicados.
4. Verificar una receta con dos rarezas del mismo número, una promoción conflictiva, una impresión multi-edición, una sin producto y las dos recetas públicas. Validar en SQLite y Firebase, incluyendo el guardado y reapertura de las versiones elegidas. La compatibilidad del proveedor y los derechos de uso de los datos siguen pendientes. No se inició la implementación.

Huella SHA-256 del archivo de cartas consultado · `1352ee221769980a4695af8ceb60913247cbcd12ab897263f210cbb4a4c6a1e7`. Archivo de productos · `620e2573968623bd1a89bfdabfc88a029c19315240b507797950e55a74611310`.
