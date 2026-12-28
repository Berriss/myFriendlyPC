# HOCG-011 · Detalle de cartas y críticos por arte

A aprobada en DEC-019. B y publicación de A aprobadas en DEC-020 con [maqueta interactiva](../maquetas/HOCG-011B.html). Base b5d4a16. Dos entregas con aprobación separada.

## A · Datos de las 2nd

[Auditoría preliminar](../investigaciones/HOCG-011-criticos.csv) sobre SQLite local frente a [Qrimpuff](https://qrimpuff.github.io/hocg-fan-sim-assets/hocg_cards.json). Campo advantage por posición de arte. 396 productos, 145 números, 460 apariciones de 168 artes por número y posición. 102 coinciden, 356 sin marcador y 2 en conflicto. Son candidatos. Verificaciones EN por número indicadas en el CSV. No desplegar el informe.

1. Generar informe reproducible en seco, con fecha y hash de fuentes. Comparar SQLite, JSON local y estático y catálogo cloud en lectura. Resolver por número y posición validando nombre, coste y potencia. Revisar nombres truncados y variantes de impresión. Nunca inferir por color de la atacante.
2. Contrastar cada arte con la ficha oficial EN por manageId de la impresión, validar el número devuelto y extraer color e importe del icono tokkou dentro de su bloque Arts. Cachear en disco, limitar ritmo y respetar límites de origen. La fuente oficial prevalece. Si hay discrepancias entre impresiones, revisar manualmente. Diferenciar ausencia confirmada de dato desconocido. Usar imágenes solo como último recurso con validación humana.
3. Mantener correcciones verificadas con procedencia en un recurso compartido, sin duplicar reglas en tres lenguajes. Aplicar en saneamiento y sincronización diaria, conservar texto fuente, productId, precios e inventario. Entregar color objetivo e importe por arte y mantener compatibilidad de effectText sin duplicar bonos. Sin consultas externas al abrir una ficha.
4. Probar 66 blanco +50 separado del efecto de herramienta, 1166 azul +50, 694 y 841 azul +50, seis casos candidatos +30 de hSD14 a hSD19, dos artes, reimpresiones, ausencia y conflicto. Exigir idempotencia tras dos sincronizaciones, paridad de resultados y diff sin cambios ajenos. Entregar pendientes explícitos, respaldo y reversión antes de cualquier escritura cloud. No publicar datos sin aprobación del alcance.
Huella SHA-256 de la referencia preliminar — 61bc3207057f41eea9f867afc2ba1fa32e5ebc54dd91a5c27e0b0b456d5d178d

## B · Ficha compartida

1. En card-modal.js componer secciones reutilizables con helpers de presentación. Cabecera con nombre, número, edición y rareza una vez. Imagen ampliable, HP, color con texto, nivel y «Baton Pass» con su valor. Etiquetas separadas. Mover procedencia técnica a información secundaria.
2. Separar habilidad, efecto al hacer Bloom, artes y reglas sin repetir effectText. Cada arte presenta coste con texto accesible, nombre, daño impreso incluso si es 70+, distintivo «+50 contra azul» y efecto independiente. Conservar texto oficial EN, saltos, referencias y escape seguro. Mostrar texto original como respaldo cuando no se pueda desglosar. Adaptar a Oshi, Support y Cheer sin campos vacíos.
3. Agrupar Wishlist, favoritos y Trading. Mantener cantidad visible, edición de colección y precios secundarios desplegables, respetando privacidad y moneda. Conservar la barra contextual del editor. En móvil priorizar lectura de efectos con miniatura ampliable. En escritorio usar dos columnas y evitar scroll anidado.
4. Validar desde catálogo, colección, wishlist, mazos y simulador. Teclado, foco atrapado y restaurado, Escape, controles de 44 px, contraste y zoom 200 %. Escritorio y 393×852, ambos temas. Probar textos largos, imagen ausente y dos artes. Seguir la maqueta aprobada. Mostrar daño resultante contra el color vulnerable cuando sea inequívoco, sin sumar condiciones automáticamente. Seguir AGENTS.md y DEC-007 para entregas aprobadas.
