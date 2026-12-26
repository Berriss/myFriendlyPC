# HOCG-019 · Volver a mazos

Base cba6137. Maqueta aprobada por Sebastián vía DOT. Revisión independiente de DOT pendiente.

La galería sigue montada para conservar filtros, búsqueda y orden. Se guarda el control de entrada y la posición antes de abrir el selector o solicitar la receta. Si el control fue reemplazado se busca por tipo, ID y acción. Sin origen se vuelve a Mis Mazos. La barra de regreso queda disponible al desplazarse. Studio y el editor Trial piden confirmación ante cambios pendientes. Escape y Seguir editando conservan el borrador.

## Verificación local

Brave con perfiles aislados a 320×720, 390×852 y 1280×900 en claro y oscuro. Fixtures de Mis Mazos y Trial por API local, administración simulada, imágenes sustituidas y escrituras bloqueadas.

- Galería larga de 29 recetas, búsqueda, cobertura en ambos sentidos, foco y posición. Entrada con Enter y salida con Escape o botón.
- Receta Trial, copiar a Studio, editar guía, vista propia, edición, creación y apertura de JSON en Studio. Cancelación con Escape y botón, descarte explícito.
- Comparación desde galería y desde receta con inversión, edición con referencia, simulador directo y desde receta. Regreso intermedio y al listado.
- 88 pruebas JavaScript del tracker, 8 del Worker y 19 Rust en verde. Validación de sintaxis, imports, ciclos y registro de acciones.

La importación se comprobó con JSON. El acceso administrativo se simuló localmente. El humo público corresponde a invitado. El alcance de publicación es solo Hosting.
