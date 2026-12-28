# HOCG-011 · Seguimiento del zoom en Colección

**Fecha:** 19 de diciembre de 2026 (Chile).  
**Decisión de Sebastián:** documentar el hallazgo y no modificar la cabecera por ahora. HOCG-011 sigue cerrada. No se inicia una entrega nueva.

## Reproducción y resultado

El Planificador (DOT) probó Brave con un perfil de invitado aislado y datos ficticios. En Colección, usó la ficha de Aki Rosenthal (`hBP01-037`) y expandió sus controles de cantidad. También comprobó el comportamiento con la ficha cerrada.

| Condición | Ancho útil | Ancho desplazable |
| --- | ---: | ---: |
| Escala normal, ventana de 1440 × 900 | 1440 px | 1440 px |
| Zoom nativo del navegador al 200 % | 720 px | 720 px |
| Zoom CSS global al 200 % (`zoom: 2` en `<html>`) | 1440 px | 1752 px |

El desborde de 312 px se reprodujo con el zoom CSS global, incluso con la ficha cerrada. Proviene del grupo de botones de la cabecera compartida (`.top-bar-actions`). Una regla temporal que permitió contraer el grupo redujo el ancho desplazable a 1440 px, con la ficha abierta y cerrada. La regla no se guardó. El resultado de zoom nativo se limita al caso probado; no implica cobertura de todos los navegadores y tamaños.

## Cuándo retomar

Reabrir si el desborde se reproduce con zoom nativo o en un tamaño de pantalla de uso real, o si se decide soportar explícitamente el zoom CSS global. Registrar navegador, tamaño, escala, vista y pasos. Si corresponde corregirlo, limitar el cambio a la disposición de los botones, sin ocultarlos ni limitar el acceso por teclado. Verificar ausencia de desplazamiento horizontal de página, en escritorio y móvil, y probar la ficha abierta y cerrada, los controles de cantidad, Tab, Escape y la ampliación de imagen.

Referencia: [revisión final de HOCG-011](HOCG-011-revision-final.md).
