# HOCG-022 · 1A · Contención y regreso del foco de Trading
29-12-2026 · base 8462690, main. Antes de editar no había cambios en static ni tests. Documentación previa HOCG-021 y HOCG-022 pendiente de commit. [Decisión](../../DECISIONES.md#dec-026). Un solo ejecutor, Desarrollador Hololive. Estado inicial BRIEF LISTO.

## Punto de partida
[Recorridos de base](recorridos.md) y tercera-trading-{390,1280}.png. Compra → Tab pasa a Venta detrás de #trade-editor-modal, editar también fuga. El editor abre/cierra vía clase hidden y Escape genérico en main. Mantener la hoja, botones, confirmaciones, atajos, datos, origen y rutas de cierre existentes.

## Perímetro antes de editar
static/js/views/trading/editor.js, index.js de Trading si hace falta capturar origen, static/index.html, static/css/styles.css solo para conservar geometría o foco, static/js/main.js solo para coordinar Escape. Test focal en tests/ o evidencia reproducible en docs/ux/HOCG-022/qa-1a/. No reescribir sondeos previos. Si cambia la lista, anotarlo antes de editar. Usar semántica nativa si conserva capas y diseño, sin introducir dependencia entre vistas. Sin nuevo rediseño ni cambios de comportamiento comercial. No ejecutar escrituras de usuario, SQLite ni operaciones de nube. Sin publicación.

## Aceptación
1. Compra, venta, intercambio, estado vacío y editar ficticio abren con foco visible dentro, nombre anunciado y fondo inerte. Tab y Shift+Tab permanecen en la capa superior, también tras cambiar tipo o lado. Verificar que no se bloquea búsqueda, desplazamiento, inputs ni controles del pie.
2. Cerrar, Cancelar, Escape y pulsar fondo si corresponde restauran disparador exacto o alternativa contextual si ya no existe. Ningún efecto de clic sobre el fondo, sin doble cierre ni guardado. Mantener protección de datos y error existente. Sin acciones reales.
3. Entrar por Trading desde navegación, fixtures aislados tipo detalle.cjs, 320/390/1280/1440, ambos temas. Comparar geometría inicial, foco visible y ausencia de desborde. Evidencia individual antes y después. Control JS sintaxis, suite JS y dependencias modulares, git diff --check. Rust solo con pruebas aisladas sin tocar BD real. Señalar límites.
4. Registrar pasos, hora, archivos, pruebas, diferencias observadas y siguiente acción en qa-1a/AVANCE.md antes de cada transición. No pasar al siguiente lote. Reversión por diff acotado de 1A en copia aislada, sin reset ni pisar trabajos paralelos.
