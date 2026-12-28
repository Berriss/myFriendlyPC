# HOCG-018 · Cobertura de Trial y Recomendados

**COMPLETADA y cerrada por Sebastián.** Base 0396bdf. Publicación solo Hosting; las pruebas Rust corresponden al entorno local. Las notas de abajo describen la validación inicial.

Cada productId aporta como máximo su stock entre Oshi, Main y Cheer. La galería reutiliza los totales de la lista y consulta el detalle al abrir. El orden por cobertura es opcional. No hay reservas. Las rutas equivalent_edition y single_active_equivalent del resolvedor Deck Log quedan como referencia para evaluación futura, sin aplicarlas a la colección.

Con datos ficticios en Mazos → Trial, 47/71 da 66 % y faltan 24 (1/1, 46/50 y 0/20). Se comprobaron lista completa, cero, colección vacía, invitado, datos indisponibles, filtros, orden, cambio de sesión e inventario, Escape y foco. Una petición de listado inicial, ninguna adicional por ficha. Seis perfiles de 320, 390 y 1280 px en claro y oscuro, 74 scripts válidos, sin errores ni escrituras. Autenticación simulada.

Pruebas locales aprobadas con cargo test --offline, node --test --test-isolation=none tests/*.test.mjs y suite Worker (19, 86 y 8 respectivamente). Sintaxis, capas, ciclos y registro de acciones verificados.

## Cierre y revisión DOT

Publicación final `cba61370e374fa3e2237d58e2221bcb4e71f8df9`, Hosting `b39e6fbdbb691e10`, release `1798266450942000`. Se añadieron ambos órdenes explícitos (mayor a menor y menor a mayor), sin perder filtros o búsqueda; los mazos sin cobertura quedan al final. 88 JS y 19 Rust aprobadas en la entrega final. DOT comprobó las 116 recetas, el filtro Kanata (2/116), los controles de orden y los estados de invitado; los datos de colección fueron ficticios. También se corrigió y verificó el foco a 320 px durante la entrega. Sin cambios de Firestore ni datos reales. Cierre ratificado el 2026-12-28.
