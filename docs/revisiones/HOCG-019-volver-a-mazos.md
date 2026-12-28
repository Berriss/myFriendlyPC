# HOCG-019 · Volver a mazos

**COMPLETADA.** Base cba6137. Maqueta aprobada por Sebastián vía DOT; publicación `4b7ac3b`, Hosting `fa876bab2489a5cd`, web `20261224-8`. Cierre ratificado el 2026-12-28.

La galería sigue montada para conservar filtros, búsqueda y orden. Se guarda el control de entrada y la posición antes de abrir el selector o solicitar la receta. Si el control fue reemplazado se busca por tipo, ID y acción. Sin origen se vuelve a Mis Mazos. La barra de regreso queda disponible al desplazarse. Studio y el editor Trial piden confirmación ante cambios pendientes. Escape y Seguir editando conservan el borrador.

## Verificación local

Brave con perfiles aislados a 320×720, 390×852 y 1280×900 en claro y oscuro. Fixtures de Mis Mazos y Trial por API local, administración simulada, imágenes sustituidas y escrituras bloqueadas.

- Galería larga de 29 recetas, búsqueda, cobertura en ambos sentidos, foco y posición. Entrada con Enter y salida con Escape o botón.
- Receta Trial, copiar a Studio, editar guía, vista propia, edición, creación y apertura de JSON en Studio. Cancelación con Escape y botón, descarte explícito.
- Comparación desde galería y desde receta con inversión, edición con referencia, simulador directo y desde receta. Regreso intermedio y al listado.
- 88 pruebas JavaScript del tracker, 8 del Worker y 19 Rust en verde. Validación de sintaxis, imports, ciclos y registro de acciones.

La importación se comprobó con JSON. El acceso administrativo se simuló localmente. El humo público corresponde a invitado. El alcance de publicación es solo Hosting.

## Revisión independiente en producción

Planificador, como invitado aislado en Brave a 390 y 1363 px. HTML con `main.js?v=20261224-8` y 116 recetas en Trial y Recomendados. Desde Catálogo → Mazos → Trial, se abrió con Enter una receta situada avanzada en el listado. Tras desplazarse hasta abajo, la barra siguió visible. En recorridos separados, el botón «Volver a mazos» y Escape restauraron el foco a la misma receta y el scroll original (desviación máxima de 4 px). Sin excepciones JavaScript. La prueba sustituyó las imágenes y permitió únicamente lecturas. Los borradores y permisos de edición se cubrieron con los fixtures locales del ejecutor.

## Cierre independiente DOT

DOT comprobó la versión pública como invitado: desde el final de una receta de Watame el regreso conservó filtro verde, orden alfabético, ficha seleccionada y posición del listado. También verificó un borrador ficticio: «Seguir editando» conserva los cambios y «Descartar y volver» requiere confirmación. No se modificaron datos reales. 115 pruebas de la entrega (88 JS, 19 Rust y 8 Worker). Sin despliegues pendientes.
