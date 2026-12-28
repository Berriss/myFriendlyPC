# HOCG-006B · Revisión G6 · 19 de diciembre de 2026

**Aceptada · 7/7 criterios.** [Brief](../briefs/HOCG-006B-G6-simplificacion.md) · [DEC-017](../DECISIONES.md#dec-017) · [Commit](https://github.com/Berriss/myFriendlyPC/commit/1a9693f2a79e1d0b7bfc656ace2ac6594204644a).

| Criterio | Evidencia |
| --- | --- |
| G6-1 | Importación autenticada en producción de 3WACT. Cinco líneas y ocho copias cambiaron de rareza. Oshi, Main y Cheer conservaron 1/50/20. |
| G6-2 | Con catálogo local y saldos sintéticos, tres Sub PC cubiertas desde un solo producto o dos ediciones (1+2), incluso invirtiendo el catálogo. Con solo una propia faltan dos. |
| G6-3 | Pruebas de Friendly PC 1702 con reparto 2+2 y exclusión de producto ausente. |
| G6-4 | Pruebas de convergencia sin duplicación de inventario y evaluación EN por número. |
| G6-5 | Normal PC conserva dos S porque hay varias ilustraciones base posibles. Explicación legible en español. Sin claves internas en la vista comprobada. |
| G6-6 | Tres ciclos en producción reprodujeron las mismas listas fiel y simplificada. Studio abrió el borrador simplificado con Sub PC C. Sin guardar en cuenta real. El ejecutor verificó guardado y reapertura en entorno aislado. |
| G6-7 | El desarrollador verificó escritorio y móvil en ambos temas. Codex Planificador comprobó la sustitución autenticada en producción, sin errores de consola. Alternar usa el catálogo cargado. |

Contrasté con el catálogo local las 42 entradas con base única sin producto único. Con tres copias simuladas en el último producto candidato, 41 pasaron de omitir la simplificación a cubrir las tres. La restante ya estaba sin resolver en modo fiel y sigue pendiente por diseño.

Repetí 73 pruebas (34 JS, 16 Rust, 7 Python, 8 del Worker y 8 del piloto). SHA de origin/main y cuatro archivos de Hosting verificados contra Git. Sin cambios del Worker, catálogo ni Firestore. La prueba autenticada complementa la matriz del ejecutor, sin publicar inventario personal en este informe.
