# HOCG-001 · Revisión 01 · Precio de compra

**Resultado del 16 de diciembre de 2026.** Codex Planificador verificó los siete criterios del [brief v1.0](../briefs/HOCG-001-precio-compra.md). No quedan correcciones pendientes dentro del alcance aprobado en [DEC-002](../DECISIONES.md#dec-002).

**Entrega revisada.** Desarrollador Hololive, cambios locales sobre `main` en `1067210`, sin commit. El [modelo de entrada](../../src/models.rs#L250) distingue el campo ausente del nulo explícito. El [controlador](../../src/api.rs#L794) conserva el precio anterior únicamente si el campo se omite. Se agregaron [dos pruebas de regresión](../../src/api/tests.rs). Sin cambios en el frontend, las dependencias, Firebase ni el esquema de almacenamiento.

## Comprobación independiente

El revisor reprodujo el fallo antes de la corrección y repitió las solicitudes HTTP en los binarios de depuración y release con SQLite temporal. Para cada caso se usaron dos copias a 7,50 USD y otra carta de costo total 5 USD. Se compararon la respuesta del POST, el GET posterior, el valor almacenado y el costo del KPI. Antes del cambio, borrar el precio dejaba 7,50 USD en la fila y el total seguía en 20 USD.

| Criterio | Resultado tras la corrección | Veredicto |
| --- | --- | --- |
| CA-01 | Cambiar solo Wishlist a cuatro conservó 7,50 USD por copia y 20 USD de costo total. | Cumple |
| CA-02 | Borrar dos veces dejó el campo en `null` y el total en 5 USD. El ejecutor comprobó que el modal quedó vacío tras recargar. | Cumple |
| CA-03 | El valor cero se guardó como número. El ejecutor verificó que el modal mostró `0`. | Cumple |
| CA-04 | A 3,25 USD por copia, la carta aportó 6,50 USD y el total fue 11,50 USD. | Cumple |
| CA-05 | Se conservaron copias, condición, idioma, favorito, notas, campos omitidos y valor de mercado. | Cumple |
| CA-06 | El costo bajó de 20 a 5 USD y, al borrar el último precio, a cero. Las pruebas del ejecutor verificaron ambos indicadores, la privacidad y la ocultación de la línea de costo al llegar a cero. | Cumple |
| CA-07 | Actualizar Wishlist tras borrar mantuvo el precio ausente. El revisor repitió los cuatro casos en el adaptador invitado con almacenamiento en memoria y recarga. | Cumple |

## Evidencia y límites

- El revisor ejecutó `cargo test --offline` con 8 pruebas unitarias y 6 de integración aprobadas. Verificó el formato del archivo de pruebas, el grafo de 48 módulos, el registro de acciones y las 50 respuestas JavaScript del servidor release con HTTP 200 y MIME válido.
- El ejecutor probó en Brave con Playwright los modos local e invitado, a 1440 × 960 y 393 × 852, en claro y oscuro. Informó ocho combinaciones aprobadas sin errores de consola ni desbordamiento horizontal. El revisor inspeccionó el procedimiento de prueba y capturas móviles. Las imágenes externas se sustituyeron durante la prueba.
- La paridad se comprobó con el adaptador en modo invitado y catálogo estático. Firestore autenticado y producción quedaron fuera de las pruebas. La base SQLite real conservó su hash SHA-256. Sin commit, push ni despliegue.
