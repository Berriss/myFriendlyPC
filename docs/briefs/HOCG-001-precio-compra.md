# HOCG-001 · Permitir borrar el precio de compra en la colección local

**Versión 1.0 · 16 de diciembre de 2026 · Aprobada para desarrollo**

Base de análisis `main` en `1067210`. Prioridad propuesta P1. Tamaño S. [Estado y seguimiento](../BACKLOG.md).

**[Decisión del propietario](../DECISIONES.md#dec-002).** Vaciar «Compra c/u (USD)» borra el precio. Omitir el campo conserva el dato anterior. Escribir cero registra una compra a costo cero. El chat «Desarrollador Hololive» implementará el cambio y Codex Planificador revisará el resultado.

## Problema y objetivo

Una persona registra dos copias a 7,50 USD cada una y luego descubre que desconoce el coste real. Vacía el precio, guarda y vuelve a abrir la carta. El campo debe quedar vacío y los 15 USD deben dejar de sumar al coste de la colección. Las dos copias deben seguir en el inventario.

El [modal](../../static/js/components/card-modal.js#L336) envía `null` al vaciar el campo. En local, [UpsertCollectionRequest](../../src/models.rs#L244) convierte tanto la ausencia como el valor nulo en `None`. El [controlador Rust](../../src/api.rs#L791) recupera entonces el precio anterior en ambos casos. El [adaptador Firebase](../../static/js/firebase-cloud.js#L2220) ya distingue los dos casos. Este diagnóstico procede del código. Reproducirlo antes de corregirlo.

## Contrato aprobado y criterios de aceptación

Aplicar a `POST /api/collection/{productId}`. Cada prueba parte de una carta con dos copias, precio unitario de 7,50 USD, notas, idioma, condición y favorito definidos. Comprobar el resultado de guardar y consultar de nuevo con `GET /api/cards/{productId}`.

| Criterio | Cuerpo JSON de la actualización | Precio esperado | Resultado adicional |
| --- | --- | --- | --- |
| CA-01 | `{"isWishlist":true,"wishlistTargetQty":4}` | `7.5` | Meta de cuatro y coste de la carta de 15 USD. |
| CA-02 | `{"purchasePrice":null}` | `null` | El modal queda vacío tras recargar. Un segundo borrado mantiene el resultado. |
| CA-03 | `{"purchasePrice":0}` | `0` | El modal muestra cero y el coste aportado es cero. |
| CA-04 | `{"purchasePrice":3.25}` | `3.25` | El coste aportado es 6,50 USD. |

- **CA-05.** En los cuatro casos se preservan las dos copias y todos los demás datos de usuario omitidos. El valor de mercado permanece igual a precios de catálogo constantes.
- **CA-06.** En modo Total y moneda USD, usar una colección aislada con la carta de prueba y otra de coste total 5 USD. Al borrar el precio de la primera desde el modal, el costo registrado pasa de 20 a 5 USD tanto en el KPI como en Mi Colección. Activar privacidad y verificar que ambos montos se enmascaran. Si se elimina también el último precio, el KPI muestra costo cero al desactivar privacidad y [Mi Colección oculta la línea de costo](../../static/js/views/collection.js#L193).
- **CA-07.** Un registro sin precio sigue sin precio tras actualizar solo Wishlist. Los cuatro casos válidos producen los mismos resultados en local y en el adaptador cloud.

## Alcance técnico

**Obligatorio.** Distinguir los tres estados de entrada solo en el campo `purchase_price` de la solicitud de actualización. Conservar el contrato JSON, el esquema SQLite, la exportación e importación, las reglas de eliminación de entradas vacías y la lógica de Trading. Mantener la validación de tipos existente.

**Implementación sugerida.** Usar Serde con valor predeterminado para el campo ausente y un deserializador específico para el campo presente. Un `Option<Option<f64>>` por sí solo sigue confundiendo ausencia y nulo. Resolver el precio final en `upsert_collection` antes de llamar a `persist_collection_state`. Mantener `Option<f64>` en las respuestas y en persistencia. No se prevén cambios visuales, migraciones, dependencias nuevas ni cambios en Firebase.

## Ejecución y pruebas

1. Leer [AGENTS.md](../../AGENTS.md) y [COORDINACION_AGENTES.md](../../COORDINACION_AGENTES.md). Revisar Git y preservar el trabajo ajeno. Confirmar que el diagnóstico sigue vigente.
2. Reproducir CA-02 con datos de prueba aislados. Añadir una prueba de regresión que falle antes de la corrección. Cubrir la deserialización desde JSON real y el guardado seguido de lectura en SQLite temporal. Usar [las pruebas de integración](../../tests/db_integration.rs) como referencia.
3. Aplicar el cambio mínimo y ejecutar `cargo test --offline`. Verificar CA-01 a CA-07. Contrastar el adaptador cloud con datos aislados, indicando si se usó modo invitado o un entorno de prueba autenticado. No escribir en producción.
4. Completar la sección 4 de AGENTS.md, incluidos los controles de módulos y acciones, navegador, consola, escritorio y móvil 393 × 852, temas claro y oscuro. Si se usa `./hocg start`, recompilar primero el binario de release según AGENTS.md. Preservar el estado original de la base local.
5. Entregar archivos modificados, evidencia por criterio, pruebas omitidas y desviaciones. Usar la [plantilla de revisión](../revisiones/README.md) para el informe. Este brief no autoriza commit, push ni despliegue.
