# HOCG-022 · Auditoría y diseño de My Friendly PC · v1
29-12-2026 · Santiago · Planificador · base local main 8462690, origin/main local igual. Se preservan los cambios sin confirmar de HOCG-021 en COORDINACION_AGENTES.md y docs/BACKLOG.md. Reglas consultadas en esos archivos, AGENTS.md y docs/DECISIONES.md. Sin implementación, publicación ni datos de cuentas.

## 00 · Inicio antes del análisis
Alcance pendiente completo: inventario de navegación y controles, Catálogo, Colección, Wishlist, Mazos y sus entradas, Simulador, Trading, Auditoría y permisos. Por recorrer las siete vistas en entornos sintéticos, ambos temas a 320/390/1280/1440. Después fuentes primarias, sistema semántico, alternativas interactivas y pruebas. Pregunta abierta: qué dirección aprueba Sebastián antes de concretar el plan de implementación.
Sin hallazgos aún. P0 pérdida o exposición de datos, P1 tarea bloqueada, P2 fricción, P3 acabado. Distinguir evidencia de código, observación en pantalla e hipótesis. Artefacto inicial únicamente este índice. Siguiente paso: contrastar static/index.html, vistas y acciones con navegación aislada. Cada entrada posterior reemplaza el estado anterior para su ámbito.

## 01 · Inventario de código
static/index.html referencia main.js?v=20261228-1. Dos entradas data-view por cada una de las siete vistas previstas. Conteo de etiquetas en la plantilla inicial: 330 button, 42 select, 9 dialog y 1 table. No incluye composición dinámica. static/js/main.js orquesta; views/decks añade gallery-return, gallery-compare, preset-coverage, register-collection y capture-review-rules, entre otros. Transversales: KPIs, valor vendible, moneda y privacidad, sesión, salida, navegación, paginación y ficha. P3 documental: el mapa de módulos de AGENTS.md es anterior a estos añadidos. Pendiente validar navegación y estados renderizados. Siguiente: entorno aislado en navegador.

## 02 · Sondeo reproducible de vistas
sondeo.cjs intercepta GET en fixture.invalid, sirve interfaz local, reemplaza API y arte, bloquea Firebase y demás solicitudes. Perfil efímero de Brave, admin simulado por modo local. No validar saldos o permisos reales con este fixture. Capturas base-{vista}-390.png oscura y -1280.png clara. Cada línea registra 390,1280,320,1440 en ese orden, claro y oscuro por ancho. Métricas en px CSS: exceso horizontal de página / y inicial de vista / botones con dimensiones / de ellos menores de 24 en un eje (señal, revisar excepciones de espaciado) / y primera ficha reconocida o y de vista si no hay selector. Verificar de nuevo si cambia la base. Siguiente paso: analizar resultados de cada vista y profundizar interacciones.

- catalog · 0/611/90/12/1074 · 0/611/90/12/1074 · 0/300/90/12/672 · 0/300/90/12/672 · 0/661/90/12/1235 · 0/661/90/12/1235 · 0/300/90/12/656 · 0/300/90/12/656 · excepciones JS observadas 0

- collection · 0/611/85/16/611 · 0/611/85/16/611 · 0/300/85/16/300 · 0/300/85/16/300 · 0/661/85/16/661 · 0/661/85/16/661 · 0/300/85/16/300 · 0/300/85/16/300 · excepciones JS observadas 0

- wishlist · 0/611/100/12/2202 · 0/611/100/12/2202 · 0/300/100/12/1095 · 0/300/100/12/1095 · 0/661/100/12/2307 · 0/661/100/12/2307 · 0/300/100/12/1073 · 0/300/100/12/1073 · excepciones JS observadas 0

- decks · 0/611/24/0/1120 · 0/611/24/0/1120 · 0/300/24/0/662 · 0/300/24/0/662 · 0/661/24/0/1242 · 0/661/24/0/1242 · 0/300/24/0/662 · 0/300/24/0/662 · excepciones JS observadas 0

- simulator · 0/106/6/0/106 · 0/106/6/0/106 · 0/84/6/0/84 · 0/84/6/0/84 · 0/106/6/0/106 · 0/106/6/0/106 · 0/84/6/0/84 · 0/84/6/0/84 · excepciones JS observadas 0

- trading · 0/611/11/0/611 · 0/611/11/0/611 · 0/300/11/0/300 · 0/300/11/0/300 · 0/661/11/0/661 · 0/661/11/0/661 · 0/300/11/0/300 · 0/300/11/0/300 · excepciones JS observadas 0

- audit · 0/611/1/0/611 · 0/611/1/0/611 · 0/300/1/0/300 · 0/300/1/0/300 · 0/661/1/0/661 · 0/661/1/0/661 · 0/300/1/0/300 · 0/300/1/0/300 · excepciones JS observadas 0

- catalog · secuencia registrada en recorridos.md y flujo-catalog-{390,1280}.png. Siguiente: revisar foco y presentación.

- collection · secuencia registrada en recorridos.md y flujo-collection-{390,1280}.png. Siguiente: revisar foco y presentación.

- wishlist · secuencia registrada en recorridos.md y flujo-wishlist-{390,1280}.png. Siguiente: revisar foco y presentación.

- decks · secuencia registrada en recorridos.md y flujo-decks-{390,1280}.png. Siguiente: revisar foco y presentación.

- import · secuencia registrada en recorridos.md y flujo-import-{390,1280}.png. Siguiente: revisar foco y presentación.

- compare · secuencia registrada en recorridos.md y flujo-compare-{390,1280}.png. Siguiente: revisar foco y presentación.

- simulator · secuencia registrada en recorridos.md y flujo-simulator-{390,1280}.png. Siguiente: revisar foco y presentación.

- trading · secuencia registrada en recorridos.md y flujo-trading-{390,1280}.png. Siguiente: revisar foco y presentación.

- audit · secuencia registrada en recorridos.md y flujo-audit-{390,1280}.png. Siguiente: revisar foco y presentación.

- collection · secuencia registrada en recorridos.md y segunda-collection-{390,1280}.png. Siguiente: revisar foco y presentación.

- wishlist · secuencia registrada en recorridos.md y segunda-wishlist-{390,1280}.png. Siguiente: revisar foco y presentación.

- compare · secuencia registrada en recorridos.md y segunda-compare-{390,1280}.png. Siguiente: revisar foco y presentación.

- simulator · secuencia registrada en recorridos.md y segunda-simulator-{390,1280}.png. Siguiente: revisar foco y presentación.

- trading · secuencia registrada en recorridos.md y segunda-trading-{390,1280}.png. Siguiente: revisar foco y presentación.

- collection · secuencia registrada en recorridos.md y tercera-collection-{390,1280}.png. Siguiente: revisar foco y presentación.

- compare · secuencia registrada en recorridos.md y tercera-compare-{390,1280}.png. Siguiente: revisar foco y presentación.

- trading · secuencia registrada en recorridos.md y tercera-trading-{390,1280}.png. Siguiente: revisar foco y presentación.

## 03 · Diagnóstico transversal y por tarea
Evidencia [registro](recorridos.md). Ejecutados desde la raíz sondeo.cjs catalog collection wishlist decks simulator trading audit, recorridos.cjs, detalle.cjs y control.cjs con node y PW=$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright. Las últimas secuencias prevalecen. Archivos flujo-*, segunda-* y tercera-* por orden de pasada. El primer fixture carecía de entries, el segundo de itemCategory y devolvía el mismo detalle A y B. Esos errores y vacíos inducidos no son defectos de producto. La receta incompleta y los KPI sin balance real sirven para probar geometría, no cálculos. Los scripts anexan y vuelven a generar imágenes, usar copia separada si se repiten.
 
- P2 compartido. 56 arranques sin desborde de página ni excepciones JS. A 390×844 seis módulos empiezan en y611 frente a y106 del Simulador. El encabezado local incluye Sync y apagado. Cuatro KPI empujan las tareas. Mostrar resumen de contexto desplegable y privacidad directa. No extrapolar las alturas al invitado web. Conservar rail, navegación inferior y snackbar role=status, reservar espacio para que aviso y barra no oculten acción ni foco.
- Catálogo P2. Primera ficha y1074 móvil, y672 a 1280. Búsqueda introducida, alternancia tabla/cuadrícula y detalle por título con foco en cierre. No se midió exactitud de búsqueda. Priorizar consulta, vista y filtros con contador. Mantener tabla para comparación, nombre accesible por fila a los +/− de tabla que hoy solo tienen símbolo en components/card-ui.js. No eliminar modos infinito/páginas.
- Colección P2. Favoritas → poseídas → elegir → 12 impresiones, 12 copias. Foco en BODY tras seleccionar visibles, Escape sí retorna. Tras deshabilitar acción llevar a resumen enfocable sin salir del diálogo. Mantener cantidades por impresión, agrupación del PDF y privacidad, JSON aparte. Revisar título de export-btn-top que aún anuncia JSON.
- Wishlist P2. Primera ficha y2202 a 390, y1095 a 1280. Priorizar faltantes antes de resúmenes secundarios, mantener Vaciar visible, separado y confirmado. PDF 12 pendientes ×2 = 24, Escape correcto. No mezclar Quitar selección con desactivar metas.
- Mazos P2. HOCG-021 y comparador son referencia. Conservar pestañas con conteos y acciones agrupadas, mover solo KPI global a resumen (primera ficha y1120). Trial → ver → usar como base mantiene ambas vueltas. Conservar Oshi, Principal, Cheer, búsqueda derecha, exportación y acciones explicadas. Wishlist Studio calculado claro #87234d en #fff0f5 8,01:1 y oscuro #ffe0ed en #602143 9,54:1. Importar → Deck Log → lista/JSON → Captura → Escape deja BODY. Retornar al disparador como Comparar. Comparación e inversión recorridas. No procesar archivos ni OCR en esta etapa.
- Simulador P2. Elegir → pieza clave → conservar → robar T1 pierde foco a BODY al regenerar controles. Restituir mismo control o siguiente fase y anunciar turno. Distinguir «Cambiar mazo» de «Volver a mazos». No gastar espacio de tablero en métricas globales.
- Trading P1. Compra → Tab a 390 y 1280 lleva a new-trade-sell-btn detrás del diálogo. Edición reproduce fuga, intercambio abre con foco fuera. Corregir entrada, inert, ciclo Tab y retorno antes de adornar. Preservar comparación al cierre/hoy, dar contexto a saldo e impacto antes de guardar. Sin guardar operaciones.
- Auditoría P2 preventivo. Informe sintético y resync en views/audit.js. Separar diagnóstico de operación administrativa y explicar alcance antes de ejecutar. Nunca se pulsó. Revisar ocultación por rol en QA posterior.
- Controles P2. Hay botones bajo 24 en fichas (ver matriz), verificar área y separación antes de catalogar incumplimientos. Mantener selects para listas largas, radios para modalidades excluyentes con efecto visible, chips para filtros y texto en acciones sensibles. Carga con dimensiones reservadas, error con reintento que conserve selección, vacío de filtro con limpiar, sesión indisponible distinta de cero. Sin pruebas de persistencia, rendimiento de producción, lector de pantalla ni dispositivo físico.

Siguiente: contrastar con fuentes primarias y diseñar dos opciones.

## 04 · Referencias primarias consultadas el 29-12-2026
- [WCAG 2.2, REC 12-12-2024](https://www.w3.org/TR/WCAG22/). 1.4.3, 1.4.10, 1.4.11, 2.4.7, 2.4.11, 2.5.8 y 4.1.3. Probar texto normal 4,5:1, límites funcionales 3:1, reflujo a 320, foco visible sin quedar oculto y objetivos de 24 CSS px o excepción justificada. Objetivo propio táctil 44, especialmente en cantidades.
- [WAI APG diálogo](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) y [pestañas](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), guías vivas. En Trading contener Tab, Escape y restituir el origen. En Mazos si se adopta tablist aplicar flechas y un solo punto de tabulación, activación manual si hay latencia. No añadir roles parciales.
- [Carbon, Data table, 30-09-2026](https://carbondesignsystem.com/components/data-table/usage/). Agrupar búsqueda, vista y filtros, separar lote de acciones de fila. Útil para inventario denso y selección PDF.
- [GOV.UK, Details, guía vigente](https://design-system.service.gov.uk/components/details/). Expandir lo secundario. Mantener visibles faltantes, impacto de acciones, precio oculto y destino de vuelta.
- [web.dev INP, actualización 02-09-2025](https://web.dev/articles/inp). Presupuesto de interacción ≤200 ms en percentil 75 segmentado por dispositivo. Medir filtrado, cambio de vista y controles de mano en laboratorio antes de comparar, evitar recalcular por ficha. Sin telemetría nueva ni afirmación de INP actual.

## 05 · Sistema propuesto «Órbita» v1
Símbolo de dos cartas escalonadas con marca orbital. Bordes y acento azul de Mazos, ilustración dominante, sin gradientes de interfaz. Texto de sistema 16/24, etiquetas 14/20, metadatos 12/16, títulos 24/30 o 30/36. Cifras tabulares. Ritmo 4/8/12/16/24/32. Radios 8 control, 14 grupo, cápsula solo estado breve. Sombra solo en capas flotantes. Retícula flexible con 2 cartas desde 320 y hasta 6 en escritorio, tabla con columnas prioritarias, detalle lateral opcional en escritorio. Icono lineal 20, trazo 2 y etiqueta, evitar emoji como indicador único.
 
| Función | Claro | Oscuro |
|---|---|---|
| Fondo / superficie | #f2f6fa / #ffffff | #0c141f / #152232 |
| Texto / secundario | #132a40 / #455c71 | #edf5ff / #b1c5da |
| Acción / texto | #1357a6 / blanco 7,14 | #91ccff / #062c43 8,48 |
| Wishlist | conservar Studio | conservar Studio |
| Éxito / peligro | #096448 / #a52234 | #75e5be / #ffabb7 |
| Foco | #1357a6 | #91ccff |

Mantener --ui-* y definir alias semánticos acotados por superficie. Core sin DOM de dominio, components para estructura reutilizable, vistas dueñas de estado y acciones, main orquesta. Evitar importar vistas hermanas, duplicar lógica, cambiar inventario u orden de operaciones. Ejemplo negativo: colorear todo botón activo con el acento global pisa Wishlist. Siguiente: comparar A (cartas primero) y B (registro denso) con los mismos datos. Decisión pendiente de Sebastián.

## 06 · Maqueta
[Órbita, HTML portátil](Orbita-022.html) incorpora capturas locales sin recursos externos. A prioriza reconocimiento, B alinea filas para inventarios y apila recetas. En módulos especializados se comparte el flujo. Arte geométrico y saldos ficticios por escenario, sin relación contable entre módulos. No reproduce permisos, importadores, reglas, impresión, guardado o simulación estadística. Siguiente: QA de navegación, teclado, temas, ancho y capturas individuales.

## 07 · Revisión visual y pruebas
revisar.cjs en Brave sin conexión, 320 y 390 ×844, 1280 y 1440 ×900, claro y oscuro. 224 lecturas de ancho (7 módulos × 3 modos + 3 capturas + 4 estados por combinación), cero excesos de documento y cero excepciones en la segunda pasada. Actual reproduce imágenes fijas, no simula cada ancho. Recorridos por el índice: vacío de búsqueda y limpiar, selección y vista previa Wishlist, Trial → receta → borrador → solo faltantes, T1 y Trading. Primera pasada perdió contención de Tab, corregida en el prototipo. Segunda pasada 7 Tab consecutivos dentro de Intercambio y Escape de vuelta al disparador en 8 configuraciones. Las comprobaciones de estados son de representación, no pruebas funcionales del backend.
 
A 390 la imagen de la primera carta del Catálogo propuesto empieza cerca de y456, frente al inicio de ficha en y1074 del fixture local. B muestra tres filas enteras y parte de otra en la misma pantalla. Diferencia orientativa, no ahorro de tiempo medido. La barra de comparación y el selector de módulo pertenecen al laboratorio. En producto conservar rail y barra móvil. Galeria/Registro/Studio-{390,1280}-{claro,oscuro}.png. Ejemplos [A móvil](Galeria-390-oscuro.png), [B móvil](Registro-390-claro.png), [Studio](Studio-1280-oscuro.png).
 
## 08 · Decisión solicitada y secuencia condicional
Recomiendo A para explorar, B como vista de trabajo opcional para cotejar cantidades, con el mismo filtro y posición al alternar. Conservar Mazos HOCG-021, sus controles y el layout Studio HOCG-020. El cambio de mayor impacto es quitar de la ruta obligatoria los indicadores repetidos fuera de Colección. No aprobar la desaparición de ningún control por su omisión en un boceto.
 
Borrador de fases, sujeto a elección de dirección. Esfuerzo relativo S localizado, M varios componentes de un dominio, L transversal con regresión extensa. Cada lote exige revisión visual y decisión por separado.
1. S por flujo. Foco Trading, retorno Importar, etiqueta de cantidad por carta, nombre del exportador. Dependencia: confirmar reproducción por teclado en el entorno objetivo. Prueba de Tab inverso, Escape, cancelación sin escritura y origen visible.
2. M. Alias y estados en CSS, primitives reutilizables, pruebas de contraste de ambos temas incluyendo acento y deshabilitados. Preservar privacidad, gestos y atajos. Evitar selectores globales que cambien Studio.
3. L. Cabecera y Catálogo detrás de opción reversible. Comparar tarea de localizar una carta y ajustar una copia por impresión en ambas direcciones. Primera carta visible a 390×844, reflujo a 320, teclado y zoom, posición conservada al volver. Medir interacción en listas largas antes de ampliar.
4. M por módulo. Colección y Wishlist con inventario aislado, 0/3, 3/3, stock cambiado y selección filtrada. Regresión de ambos PDF, respaldo, privacidad y acciones destructivas sin datos reales.
5. M por módulo. Mazos y Simulador, Trading y Auditoría solo donde el sondeo justifique cambio. Ensayar vuelta desde borrador con cancelación, fases de mano, cuentas sintéticas y permisos. Comparar capturas con la base móvil y escritorio. Volver a estilos anteriores por módulo si falla una acción o se pierde estado.
 
Pendiente de revisión: ¿A como entrada visual y B para inventarios, o B predeterminada en Colección? Sin aprobación para desarrollar. Siguiente agente: confirmar base Git y cambios ajenos, abrir este índice y Orbita-022.html. Completar la validación de alto riesgo con lector de pantalla, zoom y perfiles de nube simulados antes de especificar implementación. No usar cuentas, SQLite o servicios reales. No se verificó selección de modelo Astra en esta sesión.

## 09 · 29-12-2026 · Decisión aprobada y desarrollo local
[DEC-026](../../DECISIONES.md#dec-026) resuelve la pregunta de 08. A visual y B para registros, conservando la elección del usuario. Sin publicar. Base main 8462690. Documentación previa intacta. Revisar AVANCE de cada lote antes de retomar. 
- [1A Trading](01-trading.md) preparado. Primer control de teclado, foco y retorno antes del resto. Siguiente: coordinar al único ejecutor y contrastar evidencia.
- 1B Importar y Simulador en pasos separados. Escape vuelve al origen, rerender conserva pieza o fase, nunca perder borrador. 1C nombres de controles, foco de selección en exportación. Documentar antes de cambiar cada ámbito.
- 2 Tokens y componentes semánticos, sin cambio visual global de golpe. 3 Navegación y Catálogo. 4 Colección y Wishlist. 5 Mazos y vistas especializadas, Trading con B. Aplican criterios de 08 más persistencia de elección, estado y datos intactos. Revisión visual y reporte por lote. Detener desvíos de flujo y proponer alternativas antes de continuar.

## 10 · 1A en desarrollo · 29-12-2026 01:22 Santiago
Desarrollador Hololive aceptó el turno 01a2c008-0c10-7342-8af7-500cc12ab7d4, host local, chat 01a281a2-c3ec-7783-9cfd-0d25b3cab90b. Sin reenvío. Consultar qa-1a/AVANCE.md para el diff del ejecutor. Planificador limita su revisión independiente a revision-1a/ en esta carpeta. Comparar 8462690 y copia de trabajo con teclado real del navegador en cuatro anchos y dos temas, sin backend.

### 1A · Línea base independiente
[Script](revision-1a/teclado.cjs) y [resultado](revision-1a/8462690.json). Desde raíz, usar PW como en 03 y node docs/ux/HOCG-022/revision-1a/teclado.cjs 8462690. Brave aislado con recursos obtenidos por git show. Trading → Compra y CTA vacío Intercambio por Enter, en 320×680/390×844/1280×900/1440×900, ambos temas. En 16/16 el foco inicial y al menos un Tab quedaron fuera. El recorrido simétrico deshace sus pasos, por eso los 16 retornos tras Escape de la base no prueban restitución. Cero solicitudes de escritura y desborde de página. Siguiente: repetir con argumento local y revisar diff, capturas y [bitácora de ejecución](qa-1a/AVANCE.md).

### 1A · Revisión intermedia
Se detectó foco inset de Guardar del mismo color que su relleno en claro y snackbar inerte durante validación. Se solicitó corrección al mismo ejecutor en el turno activo. [Sondeo de accesos](revision-1a/accesos.cjs) por Catálogo → ficha → Trading, Wishlist → registrar compra y Trading directo. El registro intermedio no es válido para comparar paletas por persistencia del tema. Ambos scripts independientes ya fijan y comprueban data-theme en cada recorrido. El primer ajuste conservó las 16 geometrías y habilitó la región de estado. Repetir sobre los cinco archivos web finales, incluido origen explícito en views/trading/index.js, y confirmar contraste y teclado. Sin cambio de alcance.

## 11 · 29-12-2026 01:27 Santiago · 1A validado localmente, pendiente de revisión DOT
Único lote ejecutado. [Bitácora del ejecutor](qa-1a/AVANCE.md), [validación](qa-1a/validacion.json), [límites](qa-1a/limites.json). Cinco archivos web: static/js/views/trading/editor.js controla entrada, inert reversible, límites Tab, Escape y retorno; su index.js pasa el origen. static/js/main.js deja de ocultar este editor por fuera. static/css/styles.css acota anillos de foco y mantiene el aviso textual sin puntero. static/index.html solo actualiza versiones locales a 20261229-1. Sin cambios funcionales de operaciones ni layout. Pruebas del ejecutor: 90 JS y 19 Rust offline, 77 módulos en análisis estático, 75 JS servidos por perfil. 40 cajas conservadas. Guardar y segmento activo con foco 6,45:1 claro y 7,87:1 oscuro. Sin POST en compra incompleta.
 
Planificador: [repetición](revision-1a/local.json) 16/16 dentro y sin fuga, 16/16 retornos, geometrías idénticas y sin overflow, cero errores JS o solicitudes de escritura. [Accesos](revision-1a/local-accesos.json) 12/12 entradas y retornos correctos, incluida ficha del Catálogo, 390/1280 claro y oscuro. Ejecutar los dos .cjs de revision-1a con argumento local y PW de 03 en copia de trabajo aislada para no reemplazar evidencias. Aviso presente en role=status fuera de inert, no se comprobó la locución efectiva con tecnología asistiva. Sin dispositivo físico ni guardado real. [Antes](revision-1a/8462690-390-dark.png) · [Después](revision-1a/local-390-dark.png) · [Validación de compra](qa-1a/guardar-390-light.png) · [Escritorio](revision-1a/local-1280-light.png).
 
Sin commit, push ni publicación. Antes de otra edición conservar la base de 1A y cambios documentales, revisar git diff y no restaurar archivos completos. Próximo paso tras comunicar este checkpoint: 1B.1, retorno al disparador del importador de Mazos. Reproducir Escape desde tres pestañas, respetar confirmación y entrada a borrador. Anotar perímetro y línea base antes de modificar. Simulador en 1B.2. No cambiar OCR ni reabrir HOCG-021. Modelo Astra no seleccionable desde esta sesión.

## 12 · 29-12-2026 · Inicio 1B.1 · Importar mazo
DOT confirma continuación secuencial local. Base 8462690 + 1A verificado por hashes de cinco archivos y documentación previa intacta. Reproducir desde Mazos → Importar → Deck Log, lista/JSON y captura, cerrar por Escape, botón, Cancelar o fondo. Restaurar origen sin saltos, distinguir diálogo hijo y transición deliberada a Studio. Alcance previsto views/decks/index.js y si necesario decklog-import-ui.js, main.js y versión de static/index.html. Preservar borrador, reconocimiento y retorno a galería. Evidencia en qa-1b1 y revision-serie. No pasar a Simulador hasta validar.

### 1B.1 · Base independiente
Turno ejecutor 01a2c00e-aa21-7302-bf79-498b2288659e. [Sondeo común](revision-serie/flujo.cjs) desde raíz con PW de 03 y argumentos 1b1 antes, por git show 8462690 (para aislar la base sin mezclar otros lotes) o 1b1 final (checkout). Navegador aislado, cuatro anchos y ambos temas, sin servicios. [Base](revision-serie/1b1-antes.json) deja BODY al usar Escape en tres pestañas y cerrar o cancelar desde lista. Comparar salida con [bitácora de ejecución](qa-1b1/AVANCE.md), que prueba 1A incluido.

### 1B.1 · Revisión de regresión
El candidato inicial restituía al cerrar pero también robaba foco al pulsar Escape en Mis Mazos, Trial o Comparar sin diálogo abierto (3/3). Reproducción con revision-serie/escape.cjs 1b1 final. El manejador genérico aplica hidden incluso cuando ya existe. Corregir solo la transición visible → oculto y repetir ambos recorridos antes de aprobar.

## 13 · 29-12-2026 01:32 Santiago · Pausa por cuota, 1B.1 validado por DOT
Planificador y Desarrollador agotaron cuota durante la revisión de la corrección de Escape. El ejecutor ya había aplicado la transición visible → oculto y añadido negativos, pero su última matriz quedó sin reporte final. DOT repitió el guion final en una copia temporal de la evidencia, con el checkout local (base 8462690 + 1A + 1B.1), en Brave aislado, fixtures ficticios, 320/390/1280/1440 × claro/oscuro. 88/88 cierres devolvieron foco a Importar y delta scroll 0; 24/24 pulsaciones Escape fuera de diálogo conservaron el control actual (Mis Mazos, Trial, Comparar). También se probó diálogo hijo y apertura de borrador desde lista/JSON sin guardarlo. 90/90 JavaScript, sintaxis y diff-check aprobados; 0 errores de página, 0 solicitudes no GET, 75 módulos por perfil. [Evidencia final DOT](qa-1b1/despues-dot-corte-cuota.json). No se reejecutó Rust en este sublote. No lector de pantalla ni dispositivo físico.
SHA-256 del candidato static/js/views/decks/index.js: 9f6579634a2c02a2ba2e01d59ba3d3059b682588a23c1a2382ea56d65a133a18. Sin commit, push ni despliegue; sin tocar código durante esta validación. Mantener 1A y 1B.1 sin revertir. El siguiente lote es 1B.2 Simulador (foco al elegir pieza o regenerar fase); crear checkpoint previo, reproducir, implementar y verificar, luego 1C. No volver a empezar la auditoría ni repetir los lotes ya validados salvo cambio de hash o regresión. Retomar con el Planificador cuando se restablezca la cuota, sin compra de créditos.

## 14 · 29-12-2026 02:02 Santiago · Relevo Gemini Planificador e inicio 1B.2 · Simulador
Gemini asume diseño UX, planificación y gestión sobre la misma base local (`8462690` + `1A` + `1B.1`, verificado SHA-256 `9f6579634a2c02a2ba2e01d59ba3d3059b682588a23c1a2382ea56d65a133a18` en `static/js/views/decks/index.js` y documentación previa intacta). Se mantiene suspensión de publicación bajo `DEC-026`.

### 1B.2 · Línea base independiente
Ejecutado `revision-serie/flujo.cjs 1b2 antes` → [1b2-antes.json](revision-serie/1b2-antes.json) y capturas `1b2-antes-{390,1280}.png` en Brave aislado (`390`, `1280`, `320`, `1440` × `light`/`dark`, `0` escrituras, `0` errores JS). En `8/8` perfiles, `cancel` (Escape en `#simulator-deck-picker-modal`) y los 7 pasos posteriores (`[data-sim-pick-id]`, `#sim-toggle-key-drawer-btn`, `[data-sim-toggle-key]`, `#sim-close-key-drawer-btn`, `#sim-keep-btn`, `#sim-draw-turn-btn`, `#sim-undo-btn`) pierden foco a `BODY`. `dx: 0` en `390/1280/1440` y `dx: 9` preexistente en `8462690` a `320px`.
Brief preparado en [02-simulador.md](02-simulador.md) y enviado a `Desarrollador Hololive` (`79b9842a-4aa6-4464-aee8-94fbc3b8d782`). Siguiente: validar entrega en `qa-1b2/` y repetir `revision-serie/flujo.cjs 1b2 final` más negativos de `Escape` antes de pasar a `1C`.

## 15 · 29-12-2026 02:14 Santiago · 1B.2 validado por Planificador e inicio 1C
`Desarrollador Hololive` entregó `1B.2` en `static/js/views/simulator/index.js` (`SHA-256: 4914f6a31454ad4505e8b0c7009fac41423cb891d91664a99c41ec9853c2ec92`), `static/js/views/simulator/board-ui.js` (`aria-expanded`), `static/index.html` (`#sim-live-status` `role="status"` + `?v=20261229-2`) y `static/css/styles.css` (`.sr-only`). Bitácora en [qa-1b2/AVANCE.md](qa-1b2/AVANCE.md): `90/90` JS, `0` caídas a `BODY`, `8/8` negativos `Escape`, `dx: 0`, `writes: 0`.
Validación independiente del Planificador: `revision-serie/flujo.cjs 1b2 final` → [1b2-final.json](revision-serie/1b2-final.json) y `1b2-final-{390,1280}.png`: `8/8` perfiles sin `BODY` (`cancel → sim-open-picker-btn`, `[data-sim-pick-id] → sim-keep-btn`, `#sim-toggle-key-drawer-btn → sim-toggle-key-drawer-btn`, `[data-sim-toggle-key] → card:DEMO-102`, `#sim-close-key-drawer-btn → sim-toggle-key-drawer-btn`, `#sim-keep-btn → sim-draw-turn-btn`, `#sim-draw-turn-btn → sim-draw-turn-btn`, `#sim-undo-btn → sim-undo-btn`), `writes: 0`, `errors: []`, `git diff --check` limpio y `static/js/views/decks/index.js` intacto (`9f657963...`). **1B.2 queda VALIDADO localmente.**

### 1C · Línea base independiente e inicio
Ejecutado `revision-serie/flujo.cjs 1c antes` → [1c-antes.json](revision-serie/1c-antes.json) y `1c-antes-{390,1280}.png`: en `8/8` perfiles `plus: null` (botones `+/−` de tabla sin `aria-label`), `export: "Abrir exportador de colección (JSON)"`, y foco cae a `BODY` tras `#collection-export-select-visible` (`add: "BODY"`) y `#collection-export-clear-selection` (`clear: "BODY"`).
Brief preparado en [03-controles-exportacion.md](03-controles-exportacion.md) y enviado a `Desarrollador Hololive`. Al cerrar y validar `1C` quedará completada toda la **Fase 1** (`1A` + `1B.1` + `1B.2` + `1C`), momento en que se pausará para solicitar al propietario el cambio de modelos a `Neon (High)` antes de iniciar la **Fase 2** (Tokens CSS «Órbita»).

## 16 · 29-12-2026 02:22 Santiago · 1C validado y Fase 1 completa (1A + 1B.1 + 1B.2 + 1C)
`Desarrollador Hololive` entregó `1C` en `static/js/components/card-ui.js` (`SHA-256: 9dd67f2904614d9f03707f1402d681ac2c2fda3e6fa088f63e1aa4358e4e1a3f`), `static/js/views/collection/export-ui.js` (`SHA-256: 2f7615d2d6dcb1fb8de88043d2d203a7147cad6ee1afdf2e35bae2ea69bb0372`), `static/index.html` (`?v=20261229-3`, `type="button"` y `title` actualizado en `#export-btn-top`, `tabindex="-1"` en `#collection-export-count`) y `static/css/styles.css` (anillo de foco en `#collection-export-count`). Bitácora en [qa-1c/AVANCE.md](qa-1c/AVANCE.md): `90/90` JS, `19/19` Rust (`cargo test --offline`), `0` caídas a `BODY`, `maxDx: 0`, `writes: 0`.
Validación independiente del Planificador: `revision-serie/flujo.cjs 1c final` → [1c-final.json](revision-serie/1c-final.json) y `1c-final-{390,1280}.png`: `8/8` perfiles en verde (`plus: "Sumar copia de Nora · Aurora · DEMO-101 · R"`, `export: "Exportar colección (PDF y respaldo JSON)"`, `add: "collection-export-count"`, `clear: "collection-export-count"`, `back: "export-collection-btn"`, `dx: 0`, `writes: 0`, `errors: []`). Hashes previos de `1B.1` (`9f657963...`) y `1B.2` (`4914f6a3...`) verificados intactos; `git diff --check` limpio.

### Estado del checkpoint al cerrar Fase 1
- **Completados y validados localmente (sin commit, push ni despliegue, `DEC-026`):** `1A` (Trading), `1B.1` (Importar mazo), `1B.2` (Simulador) y `1C` (Etiquetas por carta + Exportador de Colección).
- **Siguiente etapa:** **Fase 2 — Sistema semántico y tokens CSS «Órbita» v1** (paleta `#f2f6fa/#ffffff` ↔ `#0c141f/#152232`, acción `#1357a6` / `#91ccff`, tipografía tabular, radios `8/14` y preservación estricta de contraste Wishlist y geometría Studio `HOCG-020`), seguida de **Fase 3 — Cabecera desplegable + Catálogo (Galería A / Registro B)**.
- **Pausa de transición:** se notifica a Sebastián para subir ambos chats a **`Orchestrator (Neon)` / `Gemini Neon (High)`** (y confirmar si desea guardar un commit local de resguardo de Fase 1 sin push/deploy) antes de iniciar Fase 2.

## 17 · 29-12-2026 02:26 Santiago · Checkpoint local `7698ddd` e inicio Fase 2 (Tokens «Órbita» v1)
Sebastián confirmó el ajuste de modelos y autorizó crear el checkpoint local. Se creó commit local **`7698ddd`** (`chore(hocg-022): local checkpoint after verified Phase 1 (1A, 1B.1, 1B.2, 1C)`) sobre `8462690`, sin push ni despliegue (`origin/main` permanece en `8462690`, respetando `DEC-026`). Las capturas y scripts de QA locales permanecen fuera del historial Git.
Brief de **Fase 2** redactado en [04-tokens-orbita.md](04-tokens-orbita.md) (capa semántica `--orb-*`, alineación de `--md-sys-color-*` y `--ui-*` a la paleta Órbita v1 en claro/oscuro, cifras tabulares, `:focus-visible`, primitivas `.orb-*` opt-in y resguardo estricto de Wishlist Studio y `HOCG-021`) y enviado a `Desarrollador Hololive` (`79b9842a-4aa6-4464-aee8-94fbc3b8d782`). Siguiente: auditoría independiente de contraste WCAG 2.2, capturas visuales y no-regresión de Fase 1 antes de diseñar Fase 3 (Cabecera + Catálogo A/B).

## 18 · 29-12-2026 02:40 Santiago · Fase 2 validada, checkpoint local e inicio Fase 3 (Cabecera + Catálogo A/B)
`Desarrollador Hololive` entregó **Fase 2** en `static/css/styles.css` (`SHA-256: eb40cb5cc133abe06a3d9c457f01cf4701eb780845275bc9f26c34f0d2ccd91e`) y `static/index.html` (`SHA-256: c844472b4f3acca3851a6f5bb47d0810307b8dba8987f04bfd6fa6a931734259`, `?v=20261229-4`), `0` archivos `.js` modificados.
- **Auditoría independiente del Planificador:** revisados hashes, diff (`0` `.js`, `git diff --check` limpio), tabla WCAG 2.2 en [qa-f2/AVANCE.md](qa-f2/AVANCE.md) (claro: texto `13.50:1`, muted `6.95:1`, primario `7.14:1`, tonal `10.08:1`/borde `3.90:1`, Wishlist Studio `8.01:1`; oscuro: texto `16.83:1`, muted `9.08:1`, primario `8.48:1`, tonal `10.73:1`/borde `5.35:1`, Wishlist Studio `9.54:1`; `maxDx320: 0`, `maxDx390Plus: 0`, `90/90` JS, `19/19` Rust) e inspección visual de capturas `despues-{catalog,decks,studio,trading}-{390-dark,1280-light}.png` sin regresiones ni pisadas de Studio/Wishlist/`HOCG-021`. **Fase 2 queda VALIDADA localmente.**
- **Siguiente etapa:** **Fase 3** — Cabecera con resumen KPI desplegable (`.orb-disclosure` cerrado por defecto, privacidad y moneda visibles en 1 clic) + Catálogo con filtros secundarios colapsables y retícula Galería A / Registro B. Brief en [05-cabecera-catalogo.md](05-cabecera-catalogo.md) enviado a `Desarrollador Hololive`. Sin push ni despliegue (`DEC-026`).

## 19 · 29-12-2026 02:51 Santiago · Fase 3 validada, checkpoint local e inicio Fase 4 (Colección y Wishlist)
`Desarrollador Hololive` entregó **Fase 3** en `static/index.html` (`5e61757d...`, `?v=20261229-5`), `static/js/views/kpis.js` (`4ba5d8f8...`), `static/js/main.js` (`717f1fbe...`), `static/js/views/catalog.js` (`878a3167...`) y `static/css/styles.css` (`6a873a9d...`).
- **Auditoría independiente del Planificador:** verificados hashes, diff (`git diff --check` limpio, `0` cambios en `card-ui.js`/Mazos/Trading/Simulador/Colección/Wishlist) e inspección visual de capturas en `qa-f3/`:
  - Catálogo `390×844` oscuro: 1ª carta **`y = 1138 → 398`** (`-740px`, 2 columnas completas visibles sobre el pliegue).
  - Mazos / Colección / Trading `390×844` oscuro: inicio de vista **`y = 629 → 211`** (`-418px`).
  - Catálogo `1280×900` claro: 1ª carta **`y = 672 → 306`** (`5` cartas completas en fila 1; `10` filas visibles en Registro B Lista).
  - Privacidad (`Valor oculto`), `CLP` sin duplicar sufijo, `Vendible`, persistencia `hocg-kpi-summary-open`, Modo Foco Studio/Simulador, `aria-label` de `1C`, `maxDx: 0` en `320–1440px`, `90/90` JS y `19/19` Rust en verde. **Fase 3 queda VALIDADA localmente.**
- **Siguiente etapa:** **Fase 4** — Compactación y jerarquía de **Mi Colección** y **Mi Wishlist** (conservando `.collection-balance-strip` compacta y privacidad; en Wishlist mover `.wishlist-clear-panel` destructiva al pie, compactar spotlight y colapsar filtros secundarios en `.orb-disclosure`). Brief en [06-coleccion-wishlist.md](06-coleccion-wishlist.md) enviado a `Desarrollador Hololive`. Sin push ni despliegue (`DEC-026`).

## 20 · 29-12-2026 03:09 Santiago · Fase 4 validada, checkpoint local e inicio Fase 5 (Cierre «Órbita» v1)
`Desarrollador Hololive` entregó **Fase 4** en `static/index.html` (`0b40832a...`, `?v=20261229-6`), `static/js/views/wishlist/index.js` (`be0a15dc...`) y `static/css/styles.css` (`c6bdd1dc...`).
- **Auditoría independiente del Planificador:** verificados hashes, `git diff --check` limpio, métricas (`qa-f4/despues.json`) e inspección visual de las 5 capturas finales:
  - Wishlist `1280×900` claro: 1ª carta **`y = 1013 → 544 px`** (`-469px`, meta `<= 560px`).
  - Wishlist `390×844` oscuro: 1ª carta **`y = 1933 → 695 px`** (`-1238px`, meta `<= 760px`), `.wishlist-clear-panel` separada y visible al pie (`clearBelow: true` en `8/8`).
  - Colección `390×844` oscuro: `.collection-balance-strip` compactada (`is-primary` + 2 cols, `919 → 679 px`), `action-row` `2×2`, privacidad y vendible intactos, `1C` intacto.
  - `maxDx: 0` en `320–1440px`, `90/90` JS, `19/19` Rust. **Fase 4 queda VALIDADA localmente.**
  - Nota visual detectada para corregir en Fase 5: en `despues-wishlist-390-dark.png` los textos largos sobre `+ Agregar cartas` y `Exportar PDF` truncan con `...`.
- **Siguiente etapa:** **Fase 5 (final de implementación)** — Micro-pulido Wishlist móvil, Trading (Registro B), Auditoría (operación administrativa separada en `.orb-disclosure`) y regresión integral Fases 1–5. Brief en [07-cierre-trading-auditoria.md](07-cierre-trading-auditoria.md) enviado a `Desarrollador Hololive`. Sin push ni despliegue (`DEC-026`).

## 21 · 29-12-2026 03:18 Santiago · Fase 5 validada y HOCG-022 («Órbita» v1) COMPLETADO localmente
`Desarrollador Hololive` entregó **Fase 5** en `static/index.html` (`e40828b6...`, `?v=20261229-7`) y `static/css/styles.css` (`2c532d91...`), `0` archivos `.js` modificados.
- **Auditoría final independiente del Planificador:**
  - Hashes de Fases 1–4 verificados intactos (`1B.1` `9f657963...`, `1B.2` `4914f6a3...`, `1A` `c527afcd...`, `1C` `9dd67f29...`). `git diff --check` limpio.
  - Inspección visual de `qa-f5/`:
    - **Wishlist móvil (`390×844` oscuro):** botones `+ Agregar cartas` y `Exportar PDF (4)` completamente limpios (sin truncado `"..."`), 1ª carta en `y = 688 px` (antes `2202 px`); Desktop `1280×900` en `y = 544 px`.
    - **Trading (Registro B):** compactado en móvil, cifras `tabular-nums`, contraste `--orb-*`, `1A` verificado (`Escape` → `new-trade-buy-btn`). *(Nota: `NaN%` en la captura sintética proviene de campos abreviados del mock de `integral.cjs`, no de código de producto).*
    - **Auditoría:** `#resync-db-btn` separado dentro de `#audit-admin-disclosure` (cerrado por defecto, operable por `Enter`/`Space`, nunca pulsado en QA).
    - **Mazos y Simulador:** `HOCG-020` (Studio + Wishlist rosa `8.01:1`/`9.54:1`), `HOCG-021` (pestañas híbridas A + B), `1B.1` y `1B.2` intactos.
  - **Pruebas finales:** **`56/56`** combinaciones (`7` vistas × `320/390/1280/1440` × `light`/`dark`, `maxDx: 0`, `writes: 0`, `pageErrors: []`), **`90/90` JS** y **`19/19` Rust (`cargo test --offline`)**.
- **Publicación pendiente de autorización (`DEC-026`):** las **5 fases completas** quedan guardadas en checkpoints locales sobre `origin/main` (`8462690`). **NO se ha ejecutado `git push` ni `firebase deploy`.** Esperando instrucción explícita de Sebastián para publicar y correr prueba de humo en producción.

## 22 · 29-12-2026 04:05 Santiago · Publicación en producción y cierre formal de HOCG-022
Con autorización explícita de Sebastián ([DEC-027](../../DECISIONES.md#dec-027)), `Desarrollador Hololive` publicó `8462690..2d7b582` en `origin/main` y desplegó exclusivamente Firebase Hosting (`https://hololive-ocg-tracker-sb.web.app`, `88` archivos en `static`, `?v=20261229-7`, sin tocar Firestore, reglas ni SQLite).
- **Prueba de humo en producción (invitado, `0` escrituras Firestore):** `/css/styles.css?v=20261229-7` (`200`, `text/css`) y `/js/main.js?v=20261229-7` (`200`, `text/javascript`), `0` errores consola/HTTP, `dx: 0` en `1280×900` y `393×852`, Catálogo 1ª carta `y = 359 px` (`5` cols Desktop) / `y = 398 px` (`2` cols Mobile oscuro), KPI desplegable + privacidad (`Valor oculto`), `116` presets en Mazos (`HOCG-021`), Wishlist sin `"..."` con `.wishlist-clear-panel` al pie, y retornos de `1A`/`1B.2`/`1C` verificados.
- **Cierre:** Sebastián validó en vivo y dio por cerrada la iniciativa. Estado final: **`COMPLETADA`**. No quedan despliegues ni tareas pendientes de `HOCG-022`.
