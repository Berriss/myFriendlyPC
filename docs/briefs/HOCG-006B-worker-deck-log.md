# HOCG-006B · Prueba de concepto de Cloudflare Workers para Deck Log

**Versión 1.1 · 18 de diciembre de 2026 · Primera etapa aprobada** · P1 · Base `main` en `97027ad`. [DEC-012](../DECISIONES.md#dec-012) · [Acceso temporal autorizado](../DECISIONES.md#dec-013) · [Investigación y controles](../investigaciones/HOCG-006B-impresiones-deck-log.md).

## Pregunta de la prueba

¿Puede un Worker gratuito consultar una receta pública EN y entregar las impresiones originales a un futuro importador de Mis Mazos? Separar la ejecución local con el motor de Workers de la petición saliente desde la red de Cloudflare. Solo la segunda comprueba la viabilidad remota. Un fallo reproducible también es un resultado útil.

## Alcance del ejecutor

1. Implementar un Worker aislado fuera de Hosting, con módulos pequeños para validación, consulta y normalización, pruebas deterministas e instrucciones reproducibles. Mantener intactos frontend, Rust, scripts originales, Firebase, SQLite y catálogo TCGplayer. Sin dependencias en la app. Consultar [el importador local](../../scripts/fetch_decklog.py) como referencia. Evitar la agrupación prematura que pierde variantes.
2. Aceptar código EN o enlace oficial EN de vista. Detectar y separar JP y la ruta internacional `/ja/view/`. Para esta etapa basta indicar explícitamente región aún no soportada. Validar juego EN 8, código y estructura. Solo consulta pública a destino HTTPS fijo de Bushiroad, sin seguir redirecciones, reenviar credenciales ni admitir destinos libres. Acotar entrada, respuesta y espera. Sin reintentos en bucle ni intentos de eludir bloqueos.
3. Devolver título, código, región, juego y líneas por zona conservando número, cantidad positiva entera, `manage_id`, `rare` e `img` como referencia. Incluir la Oshi. Ante datos incompletos señalar la incidencia o rechazar la receta sin inventar impresiones o cantidades. Conservar por separado artes y rarezas de un número. Aplicar [DEC-011](../DECISIONES.md#dec-011) en la integración posterior.
4. Prueba privada y acotada al control público EN `3WACT` en remoto. La v1.1 incorpora la autorización de [una cuenta temporal gratuita](https://developers.cloudflare.com/workers/platform/claim-deployments/) para esta prueba. Restringir métodos y orígenes, contemplar preflight y denegar uso no autorizado. Evitar un proxy abierto. Aislar la configuración. No publicar secretos, enlaces de reclamación, datos personales, respuestas crudas ni material del catálogo. Sin reclamar la cuenta, pagos, cambios de plan, DNS ni servicios persistentes. Al terminar, retirar el acceso y verificar el resultado. Si falla el acceso, completar las pruebas locales y documentar el bloqueo.
5. Medir estado, tiempo de respuesta, tamaño y peticiones al origen. Separar la latencia de CPU y reportar CPU solo si se puede medir. Documentar límites y retirada. Dejar para la siguiente etapa la autenticación de jugadores, cuotas por usuario, caché, índice auxiliar, selección de productos, simplificación reversible, Studio y guardado. Sin habilitar importación pública.

## Criterios para la revisión

| ID | Caso | Evidencia esperada |
| --- | --- | --- |
| CA-01 | Código y enlace de [3WACT](https://decklog-en.bushiroad.com/view/3WACT) | Mismo control EN. Rechazar host ajeno, ruta inválida y región incompatible antes de consultar. [6ADJR JP](https://decklog.bushiroad.com/view/6ADJR) nunca se envía como EN. |
| CA-02 | Ejecución local en el motor de Workers con Bushiroad real | 21 líneas, Oshi hBP06-003, 50 Main y 20 Cheer. Cinco copias S y cinco P en Main, incluidas tres Sub PC P con ID 570. Comparar las líneas con la fuente, documentar si cambió. |
| CA-03 | Datos sintéticos con igual número y distinto arte o rareza | Sin mezclar impresiones, zonas o cantidades. Campos de impresión presentes también en Oshi y Cheer. |
| CA-04 | Juego distinto, respuesta vacía o inválida, receta inaccesible, timeout, redirección y exceso de tamaño | Errores controlados sin mazo ficticio ni detalles privados. Probar fallos con simulaciones. |
| CA-05 | Aislamiento y coste | Controles de acceso comprobados. Cero operaciones de Firebase y cambios en datos. Medidas y comandos reproducibles. |
| CA-06 | Consulta desde Cloudflare con control EN | Resultado remoto comprobable, versión y prueba de humo con los mismos controles de fidelidad. Si no se ejecuta, dejar pendiente la validación remota. |

## Entrega

Seguir [AGENTS.md](../../AGENTS.md) y [DEC-007](../DECISIONES.md#dec-007) en el alcance afectado. Probar el Worker y las regresiones del proyecto. Hacer commit y push normal exclusivamente del piloto, sus pruebas e instrucciones y verificar SHA remoto. Preservar la planificación ajena. No hay cambios de Firebase para desplegar. Comprobar cada versión remota del piloto tras subirla y retirar la exposición temporal. Comunicar evidencia por criterio, límites, estado de Git y pasos para repetir, sin credenciales. Codex Planificador revisará la entrega antes de continuar con la integración.
