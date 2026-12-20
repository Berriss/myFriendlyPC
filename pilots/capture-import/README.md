# Piloto local de importación por captura

Entrada de la aplicación. Mis Mazos → Importar Mazo → Captura (piloto). Sin dependencias nuevas, IA remota ni persistencia de la captura. El editor solo recibe filas confirmadas individualmente y el usuario debe abrir el borrador. Una fila dudosa puede excluirse de forma explícita. Las imágenes originales se conservan fuera del repositorio y se descartan de memoria al cerrar.

## Cobertura y referencias de prueba

El script inventory.py inventaría metadatos del catálogo estático, índice EN y una referencia local opcional. No visita URLs ni procesa artes. El informe de esta ejecución se guardó en /tmp/hocg-capture.3c1riT/inventory.json.

| Fuente | Oshi | Principal | Cheer | Total |
|---|---:|---:|---:|---:|
| Productos locales con URL TCGplayer | 166 | 2076 | 62 | 2304 |
| Claves de impresión del índice EN | 166 | 2054 | 62 | 2282 |
| Claves EN con producto resuelto | 166 | 1996 | 56 | 2218 |
| Filas de impresión EN en metadatos auxiliares | 165 | 2055 | 62 | 2282 |
| Filas de impresión JP en metadatos auxiliares | 303 | 2913 | 102 | 3318 |

Los grupos de arte del índice son candidatos de la fuente auxiliar. El catálogo también contiene 63 productos sellados excluidos. La referencia auxiliar empleada es el archivo local anteriormente usado en HOCG-011A, /tmp/hocg011ref.json, con SHA-256 en el informe de inventario. La proyección cloud simulada anterior contiene 2349 productos en vez de los 2367 del catálogo SQLite. No se descargó ni procesó ninguna ilustración de referencia ni se usaron sus hashes visuales existentes.

En la primera etapa se utilizaron referencias sintéticas. Las rondas visuales posteriores compararon solo recortes de las capturas aportadas, en memoria y sin incorporar un corpus externo. Para un resumen entre agentes, ver el [relevo del piloto](../../docs/briefs/RELEVO_PILOTO_CAPTURAS_GEMINI.md).

## Pruebas artificiales

El archivo static/data/capture_pilot_refs.json contiene colores abstractos y etiquetas de ensayo, con productId de prueba separados por zona y región. Se genera una captura artificial PNG y JPEG redimensionado utilizando Pillow local.

    python3 -B pilots/capture-import/inventory.py --source /tmp/hocg011ref.json
    python3 -B pilots/capture-import/generate_fixtures.py /tmp/capture-fixtures
    node --test --test-isolation=none tests/capture-import.test.mjs

La clasificación compara primero una huella ligera de luminancia entre celdas contiguas y después distancia de color. Referencias con color parecido siguen pendientes ante empate; dos impresiones del mismo arte no eligen una rareza. Los dígitos artificiales se interpretan en una caja independiente.

En cuatro perfiles de navegador (EN PNG/JPEG y JP PNG/JPEG, 1440 y 393×852, ambos temas) se recuperaron las 24 cantidades de prueba y los 24 recortes. En EN se detectaron dos ambigüedades de impresión por captura (Retro PC y So, That Makes You My Enemy), una fila desconocida y tres candidatos únicos. En JP las cinco referencias clasificadas carecen deliberadamente de equivalencia EN confirmada y una es desconocida. Ninguna fila se confirmó automáticamente. La prueba explícita abrió un borrador EN de 1 Oshi, 9 Main y 20 Cheer, excluyendo la fila desconocida. El editor conserva sus validaciones Standard y el borrador incompleto no se guarda.

## Tres originales proporcionados por Sebastián

Se leyeron únicamente los tres PNG indicados en el directorio externo. La detección reconoce los separadores horizontales y las bandas y columnas de cartas. Para las cantidades, la caja negra al pie se procesa aparte y se compara su forma con glifos generados mediante fuentes locales. Oshi propone 1 por regla. En caso de distancia alta o margen insuficiente la cantidad queda vacía. No se compara el arte de los originales ni se autocompleta la identidad de impresión.

| Captura | Recortes Oshi/Main/Cheer | Cantidades verificadas | Pendientes |
|---|---|---:|---:|
| EN Shion 1200×872 | 1/16/3 | 20/20 | 0 |
| EN pequeña 616×449 | 1/15/1 | 14/17 | 3 |
| JP Kobo 1200×1047 | 1/21/1 | 23/23 | 0 |

Las 57 propuestas coinciden con revisión visual, incluidas las tres Oshi inferidas. De las 57 cajas de cantidad reales, 54 se leyeron correctamente y tres quedaron vacías en la versión pequeña (filas 11, 16, 17; 2, 1 y 20). Se probaron su introducción manual y el bloqueo de apertura mientras faltan identidades. Los totales revisados de las tres recetas son 1/50/20. Estos resultados solo describen las tres entradas recibidas.

Se verificó Retro PC ×1 EN/JP, So, That Makes You My Enemy ×1 EN/JP y Harusaki Nodoka ×4 EN Shion y EN pequeña, ×3 JP Kobo. Las búsquedas manuales por nombre devolvieron en SQLite aislada 3, 4 y 6 impresiones respectivamente; la proyección cloud simulada devolvió 2, 3 y 4. Ninguna impresión quedó seleccionada automáticamente en capturas oficiales. La elección de arte/impresión exacta y equivalencia JP→EN queda pendiente de evidencia autorizada.

No se detectó un código Deck Log visible en los tres originales. Si existe, se puede introducir manualmente y pasar el código al importador EN existente según sesión, sin consultar automáticamente. JP cuenta con acceso al enlace oficial y la consulta local Admin existente para recomendados; Mis Mazos conserva su soporte directo solo EN.

## Evidencias y límites

- /tmp/hocg-capture.3c1riT/browser-final.log contiene las pruebas visuales con red interceptada, sin enviar capturas.
- /tmp/hocg-capture.3c1riT/local.log contiene la verificación Rust/SQLite temporal, búsqueda real local y borrador sin guardar.
- /tmp/hocg-capture.3c1riT/fixture-*.png y JPEG contienen las capturas artificiales reproducibles.
- /tmp/hocg-capture.3c1riT/original-*-review.png muestra únicamente controles, sin recorte de arte oficial.
- No hay cobertura para fotos físicas, otros estilos de captura, rotaciones ni OCR general de nombres/códigos. La corrección manual por nombre o código no constituye reconocimiento visual.
- Para revertir el piloto, quitar sus módulos, datos artificiales, pruebas y la pestaña y enlaces correspondientes, sin cambiar la base ni el índice EN. No se realizó commit, push, despliegue ni escritura de datos reales.

## Incremento de revisión manual

La captura EN de 616×449 conserva las tres abstenciones anteriores (filas 11, 16 y 17). Se añadió un contador persistente mientras se desplaza la revisión, un salto directo a la siguiente cantidad pendiente y la acción explícita Registrar cantidad y seguir, accesible con Enter. El foco pasa al campo numérico pendiente siguiente y, al resolver el último, al resumen. Excluir una fila la omite del contador. Registrar una cantidad por sí solo no confirma la identidad ni la impresión.

Recorrido medido en Brave móvil 393×852, desde el botón de detección, usando solo teclado. Antes: 96 Tab para llegar a la fila 11, 45 adicionales a la fila 16, 9 a la 17 y un Tab final para registrar (151 en total). Después: 4 Tab y 4 Enter (activar navegación y registrar los tres valores). En ambos experimentos se introdujeron los mismos tres valores: 2, 1 y 20. Son pasos de interacción, no tiempos humanos estimados.

Se probaron separadamente dos JPEG artificiales de 360×360 y calidad 65. EN y JP devolvieron las seis cantidades previstas por archivo. Una cuadrícula también artificial con el glifo entre 2 y 3 produjo una abstención y cinco lecturas correctas. El caso ambiguo se resolvió mediante la edición manual y se verificó el rechazo de cantidad cero. No se alteraron las heurísticas de detección o comparación de glifos.

En un entorno Rust/SQLite temporal se abrió un borrador de prueba sin guardar desde cada PNG suministrado, tras elegir manualmente una impresión del catálogo y excluir las demás filas. Retro PC (EN grande, 657684, ×1), Harusaki Nodoka (EN pequeña, 679479, ×4) y Harusaki Nodoka (JP, 646606, ×3). La elección JP fue una decisión explícita simulada de ensayo, no una equivalencia visual ni una atribución de impresión validada. Se comprobó que la casilla de equivalencia y la confirmación posterior de la fila son obligatorias. Los tres borradores estaban incompletos deliberadamente; cada uno tenía id nulo y una sola línea. No se guardaron ni se enviaron solicitudes de escritura.

Evidencias del incremento en /tmp/hocg-capture-review.mw14kr/ (baseline.log, review.log, jp-synthetic.log y capturas de controles). Los tres PNG originales permanecen fuera del repositorio en modo de lectura. No se consultaron fuentes de imágenes oficiales ni se creó un corpus de ilustraciones.

## Comparador visual opt-in de las tres capturas

El comparador es una opción voluntaria del piloto. Carga una captura PNG de referencia distinta, detecta su cuadrícula y permite elegir un recorte y escribir una identidad manual. Se propone una banda interior de arte (x 12–88%, y 18–43% de la tarjeta) que se resalta en la imagen completa. Se debe confirmar que esa banda contiene solo la ilustración, sin nombre, reglas ni cantidad. El mismo procedimiento se aplica a un recorte de consulta. Se admiten hasta ocho etiquetas en memoria. El identificador SHA-256 del archivo se usa solo en memoria para impedir comparaciones contra el mismo PNG, incluso renombrado. Ninguna imagen, descriptor o identificador se guarda ni se transmite.

La distancia de color compara RGB normalizado de 32×16 y la estructura correlaciona gradientes de luminancia. Se contemplan nueve desplazamientos de ±1 celda. Los límites se fijaron antes de evaluar los originales: distancia de color ≤0,11, estructura ≥0,70 y margen de distancia combinada ≥0,045. Distancia = 0,65 × color + 0,35 × (1 − estructura)/2. No se ajustaron después de ver los resultados. La comparación filtra zonas y archivos iguales. Devuelve una sugerencia de identidad según la etiqueta de referencia, nunca una impresión, equivalencia regional, cantidad ni confirmación.

Se etiquetaron cuatro referencias manuales en Shion EN: recortes 10 (So, That Makes You My Enemy), 11 (Retro PC), 15 (Harusaki Nodoka) y 18 (Blue Cheer, solo nombre/color visible). Las consultas se realizaron en los otros dos PNG, sin precargar el nombre de consulta en la interfaz. Las posiciones de control se leyeron visualmente de los originales y se declararon en el script de prueba. No se exportó ningún recorte ni descriptor.

| Consulta | Recorte | Nombre esperado por inspección | Cantidad previa | Color | Estructura | Margen | Resultado |
|---|---:|---|---:|---:|---:|---:|---|
| JP Kobo | 15 | So, That Makes You My Enemy | 1 | 0,060 | 0,862 | 0,283 | Candidato correcto |
| JP Kobo | 16 | Retro PC | 1 | 0,035 | 0,807 | 0,261 | Candidato correcto |
| JP Kobo | 18 | Harusaki Nodoka | 3 | 0,041 | 0,866 | 0,249 | Candidato correcto |
| EN pequeña | 13 | Harusaki Nodoka | 4 | 0,043 | 0,890 | 0,267 | Candidato correcto |

Los cuatro casos comparten una ilustración visible con la referencia. Otras ocho cartas de control (JP 17, 19, 20 y 21; EN pequeña 10, 14, 15 y 16) quedaron desconocidas, sin falso candidato observado. La cantidad de la fila 16 EN pequeña seguía vacía antes y después de comparar. Blue Cheer JP, recorte 23, presenta otro motivo visual: color 0,304, estructura 0,141, resultado desconocido. Comparte nombre/color visible con la referencia, pero el número e impresión exactos no son legibles; no se puede certificar una variante del mismo número. No hubo empate real entre candidatos que superasen el umbral. Una prueba sintética de empate sí se abstiene.

Resumen de los 13 recortes oficiales: cuatro candidatos de identidad coincidentes, ocho controles de otras cartas rechazados y un caso de motivo diferente rechazado. Sin selección automática de producto, equivalencia, modificación de cantidades ni confirmaciones. Muestra reducida y seleccionada, sin estimación de precisión poblacional, sin evaluación de otras generaciones de capturas y sin reconocimiento de toda la receta.

Se verificaron por la entrada normal del importador, en una SQLite aislada, el bloqueo por archivo idéntico, el comparador, la elección manual posterior de Nodoka (test de producto 679479, cantidad 4, no atribución de impresión) y la apertura de un borrador incompleto sin guardar (id nulo). La prueba móvil 393×852 repitió Nodoka y confirmó el descarte de referencias al desactivar y la navegación manual de cantidades, sin contar esa repetición en la muestra.

Pruebas artificiales separadas: descriptores de patrones deterministas con una perturbación de color, empate de etiquetas, otra zona, fuente idéntica, patrón diferente y ausencia de estructura. No son imágenes de cartas y no se cuentan en los resultados oficiales.

Evidencias textuales en /tmp/hocg-visual-optin.lK7Mip/visual.log y mobile.log. No se añadieron capturas ni huellas oficiales al repositorio. El uso queda acotado a los tres PNG proporcionados, y queda pendiente cualquier ampliación de corpus o validación de variantes. No se efectuó publicación ni escritura en datos reales.

## Evaluación ampliada de 15 PNG — 20 de diciembre

Se inventariaron los quince PNG suministrados. Doce tienen el formato de exportación con encabezado oficial y tres son listas de apariencia web: Ayame y Haato cortan la zona Cheer y Raora carece del encabezado de exportación verificable. Estos tres se excluyeron de las métricas principales por cobertura y procedencia incierta. El inventario no atribuye autenticidad a partir del formato.

- Desarrollo: Bae (2TGSX), Bijou (5NL7Z), Koyori A (841…), Riona (842…) y Koyori B (imagaae); las dos recetas Koyori permanecen juntas. Cuatro capturas 1200×1047 y una 1200×872, todas EN.
- Reserva: Ollie (67CC9), Watame (6NJN5), Aki (843…) y Subaru (844…), dos tamaños por altura, todas EN. Los resultados de referencia de la reserva se obtuvieron antes de editar y se dejaron sin examinar hasta terminar el cambio y la segunda medición.
- Regresión previa: Shion EN 1200×872 (también fuente de seis etiquetas manuales), EN 616×449 y Kobo JP 1200×1047. No existe una captura JP nueva ni otra de ancho reducido para reservar.

La transcripción visual anterior a la ejecución quedó en `/tmp/hocg-capture-eval.0T5pw2/truth.json` (SHA-256 `4f2211d4259a111a93197d949dfcf7c2a30dc13019ccd7c6721dfe0f3ea8d579`). Se etiquetaron las cantidades por posición y controles explícitos de identidad/arte. Se cotejaron los recortes por centro y zona (tolerancia 42 px a ancho 1200, proporcional al tamaño) y se tomaron las cantidades propuestas de la interfaz real. Tras ambas mediciones se revisaron visualmente dos cantidades transpuestas de la verdad-terreno de Subaru: Manager-chan alternativo ×1 y Subaru Duck ×2. La transcripción inicial y los resultados crudos se conservan; `truth-verified.json` y `*-reserved-verified.jsonl` aplican esa rectificación idénticamente a las dos versiones, sin cambios de algoritmo. Los totales observados no se completaron a 50/20 por inferencia.

| Lote, región y tamaño | PNG | Recortes antes → después | Cantidades correctas antes → después | Sin lectura después | Sin recorte después |
|---|---:|---:|---:|---:|---:|
| Desarrollo EN 1200×1047 | 4 | 98/98 → 98/98 | 93/94 → 93/94 | 1 | 0 |
| Desarrollo EN 1200×872 | 1 | 0/20 → 20/20 | 0/19 → 19/19 | 0 | 0 |
| Reserva EN 1200×1047 | 2 | 41/42 → 41/42 | 39/40 → 39/40 | 0 | 1 |
| Reserva EN 1200×872 | 2 | 39/39 → 39/39 | 37/37 → 37/37 | 0 | 0 |
| Regresión EN 1200×872 | 1 | 20/20 → 20/20 | 19/19 → 19/19 | 0 | 0 |
| Regresión EN 616×449 | 1 | 17/17 → 17/17 | 13/16 → 13/16 | 3 | 0 |
| Regresión JP 1200×1047 | 1 | 23/23 → 23/23 | 22/22 → 22/22 | 0 | 0 |

Las cantidades excluyen Oshi, cuyo 1 se propone por regla. Hubo cero recortes extra y cero cantidades erróneas sobre las etiquetas rectificadas. El desglose Oshi/Main/Cheer después del cambio es 5/99/14 en desarrollo, 4/67/9 en reserva (esperados 4/68/9) y 3/52/5 en regresión. La versión inicial perdía 1/17/2 de Koyori B porque una franja clara partía su Oshi en tres bandas (huecos de 7 y 1 px). Una sola corrección une huecos breves de hasta 1% del ancho en la proyección exclusiva de Oshi y reutiliza la banda para recortar; además se añadió un ensayo artificial de franja y otro de hueco largo que debe seguir rechazado. Se conservaron los límites del comparador visual y del OCR. Riona conserva una cantidad sin leer (×3) y Subaru un recorte principal faltante (Subatomo ×3). Quedan como casos explícitos para revisión, sin segunda ronda de ajuste.

| Controles de arte | Con referencia verdadera | Aciertos antes → después | Sin referencia verdadera | Abstenciones antes → después | Falsos candidatos antes → después |
|---|---:|---:|---:|---:|---:|
| Desarrollo | 9 | 9 → 9 | 15 | 12 → 15 | 0 → 0 |
| Reserva | 9 | 9 → 9 | 14 | 14 → 14 | 0 → 0 |
| Regresión previa | 4 | 4 → 4 | 4 | 4 → 4 | 0 → 0 |

Las tres consultas de Koyori B sin recorte inicial se contabilizan por separado hasta que fueron evaluables. Los controles incluyeron Retro PC, Nodoka, Enemy, Bloom y Friendly con ilustración compartida, Normal/Amazing/Sub PC como otras cartas, Enemy/Nodoka/Friendly alternativos y Cheers de distinto motivo, además de cartas sin etiqueta de referencia. El fichero `truth.json` contiene las posiciones y las categorías de cada control. Se verificaron solo estos 55 controles elegidos independientemente, con seis referencias de una captura EN. Las 22 coincidencias positivas identifican una etiqueta manual de arte compartido y no acreditan la impresión exacta. No se comprobó una impresión exacta en ninguna de las 55 consultas, ni se seleccionó un producto automáticamente.

La medición se ejecutó en Brave por Mis Mazos → Importar Mazo → Captura con un servidor y SQLite temporales y solicitudes externas interceptadas. Se registraron exclusivamente coordenadas, cantidades, etiquetas, estados y métricas; originales, recortes y descriptores visuales permanecieron en memoria. Las mediciones reproducibles están en `/tmp/hocg-capture-eval.0T5pw2/` (`eval.cjs`, `summarize.py`, `before-*.jsonl`, `after-*.jsonl`, `smoke.cjs`, `smoke.log`). Se verificó en los cuatro perfiles 1440×900 y 393×852 claro/oscuro la recuperación de Koyori B y la selección manual de Retro PC ×1 en Bae. Dio un borrador de ID nulo y 63 recursos JS locales HTTP 200 con MIME JavaScript por perfil, sin errores de página, sin escrituras y sin desbordamiento horizontal.

Se probó además la recuperación manual de Subatomo ×3 en Subaru desde el móvil: se añadió la fila principal 21, se introdujo la cantidad, se seleccionó una impresión C del catálogo (699477) como elección explícita de ensayo y se confirmó. Excluidas las demás filas, se abrió el borrador con ID nulo y una sola línea. El resultado está en `recover.log`, sin escrituras ni errores. Esta elección manual no valida la impresión de la captura.

Recomendación: conservar este incremento local y pedir capturas JP completas nuevas de distintos tamaños y ejemplos EN pequeños independientes para una reserva equilibrada. Una muestra de nueve capturas nuevas EN con controles seleccionados no estima la precisión sobre todas las identidades del catálogo ni sobre JP. La revisión de impresión, cantidad y posibles filas ausentes sigue siendo imprescindible.

## Segunda evaluación — nueve capturas JP nuevas

Se verificaron 24 imágenes únicas por contenido (22 PNG y 2 JPEG), de las cuales nueve fueron nuevas y todas JP. Las nueve recetas son visualmente distintas. Se agruparon por Oshi/arquetipo las dos Watame, las dos Kronii y las dos AZKi. Koyori, Watame y Kronii quedaron en desarrollo y Aki, AZKi y CCGG en reserva; sus variantes de presentación también quedaron en su grupo correspondiente. La verdad-terreno se transcribió por posiciones y cantidades antes de ejecutar la línea base, en `/tmp/hocg-capture-jp.aF0Fsf/truth.json` (SHA-256 `fb3ee19d43007e2343f77fbd45aa3e528904075f1d6e712fac381f9d85dd1b98`). Se aislaron el JPEG incrustado en una página y los dos pósteres WGP como formatos con estructura externa. El enfoque de recortes de tres franjas se probó en todos, con denominadores separados. Los resultados de reserva anteriores al cambio se guardaron y se examinaron una vez fijada y aplicada la corrección.

| Lote | Imagen JP, tamaño y formato | Recortes Oshi/Main/Cheer después | Cantidades correctas antes → después | Sin lectura después | Sin recorte después (cantidades) |
|---|---|---:|---:|---:|---:|
| Desarrollo | Koyori 1RLE8C, PNG 1200×1222 | 1/29/2 | 31/31 → 31/31 | 0 | 0 |
| Desarrollo | Watame 1WTMF, PNG 1200×1047 | 1/20/1 | 20/21 → 21/21 | 0 | 0 |
| Desarrollo | Watame 481EH, PNG 1200×872 | 1/16/1 | 17/17 → 17/17 | 0 | 0 |
| Desarrollo | Kronii Chrome, JPEG 3896×2812 | 1/16/1 | 16/17 → 17/17 | 0 | 0 |
| Reserva | Aki 02e8…, PNG 1200×872 | 1/17/1 | 18/18 → 18/18 | 0 | 0 |
| Reserva | AZKi HLT…, PNG 1009×874 | 1/21/1 | 22/22 → 22/22 | 0 | 0 |
| Reserva, página incrustada | CCGG, JPEG 828×909 | 0/0/0 (esperados 1/19/1) | 0/20 → 0/20 | 0 | 20 |
| Desarrollo, póster WGP | Kronii HH82…, PNG 1920×1080 | 0/0/0 (esperados 1/16/1) | 0/17 → 0/17 | 0 | 17 |
| Reserva, póster WGP | AZKi HH84…, PNG 1920×1080 | 0/0/0 (esperados 1/10/1) | 0/11 → 0/11 | 0 | 11 |

Las cantidades cuentan solo cajas Main y Cheer; Oshi propone una copia por regla. Todos los recortes permanecieron iguales antes y después: 90/90 en las cuatro capturas directas de desarrollo y 42/42 en las dos directas de reserva. En las seis directas, 124/126 cantidades correctas antes y 126/126 después; cero erróneas y cero recortes extra. Los tres formatos externos suman 51 recortes no detectados y 48 cantidades sin recorte. En el conjunto completo fueron 132/183 recortes y 124/174 → 126/174 cantidades correctas. Los totales no se ajustaron por inferencia.

La causa reproducida en desarrollo fue una delimitación incompleta de la caja negra: en la Cheer clara de Watame la banda comenzaba 10 px después del borde superior de la caja; en Kronii JPEG la franja de búsqueda alcanzaba píxeles negros de la fila siguiente. El cambio mantiene la primera lectura antigua e intenta una segunda únicamente ante abstención. Busca un único rectángulo negro con bordes superior e inferior alineados, altura plausible y ambos laterales continuos en al menos el 80% de las filas. Si hay ambigüedad, descarta el segundo intento. Se mantuvieron los umbrales de distancia/margen de glifo y del comparador de arte. La prueba artificial reproduce desplazamiento, borde ajeno, laterales ausentes y empate.

| Controles de arte JP nuevos | Con arte compartido anotado | Sin referencia verdadera | Aciertos antes → después | Abstenciones antes → después | Falsos candidatos |
|---|---:|---:|---:|---:|---:|
| Desarrollo PNG directos | 3 | 14 | 3 → 3 | 14 → 14 | 0 |
| Reserva PNG directos | 4 | 9 | 4 → 4 | 9 → 9 | 0 |
| Desarrollo JPEG directo | 2 | 3 | 0 → 0 | No evaluable (5) | — |
| Reserva JPEG incrustado | 1 | 4 | 0 → 0 | Sin recorte (5) | — |

Se emplearon las seis etiquetas manuales EN de Shion en memoria. Los 30 controles evaluables dieron 7 candidatos correctos de arte compartido y 23 abstenciones sobre cartas sin referencia verdadera. Los diez restantes se distinguen: cinco bloqueados por la restricción vigente de comparación PNG y cinco por falta de recorte, incluidos tres positivos anotados. Los 40 controles representan una selección visual explícita, no una cobertura de todas las cartas. No se verificó identidad de impresión EN/JP en ninguno. Los pósteres se probaron para rechazo de cuadrícula, sin controles de comparación.

Regresiones conservadas: EN pequeña 17/17 recortes y 13/16 cantidades de caja correctas (tres sin leer), JP Kobo 23/23 y 22/22, Shion 20/20 y 19/19, Koyori B EN 20/20 y 19/19. Koyori B también aparece en el log de desarrollo por reutilización del registro de la evaluación anterior, pero está excluida de los totales de nuevas JP.

Se probaron las dos cantidades recuperadas y la entrada manual de código JP de póster (48Z3P, enlace mostrado sin navegar). En cuatro perfiles Brave (1440×900 y 393×852, claro y oscuro), se seleccionó manualmente Enemy ×1 de Aki JP, mediante una impresión EN de prueba 645783. La apertura permaneció bloqueada hasta marcar equivalencia explícita y volver a confirmar la fila. Se abrió un borrador de ID nulo, sin guardar, con una única línea. No se acreditó la equivalencia real mediante esa elección simulada. Los cuatro perfiles devolvieron 63 JS locales HTTP 200 con MIME válido, sin desbordamiento horizontal, errores de página ni escrituras. 58 pruebas JS, 19 Rust y 8 del Worker pasaron, con 61 ES Modules alcanzables y 39 acciones registradas.

Evidencia reproducible en `/tmp/hocg-capture-jp.aF0Fsf/` (`truth.json`, `eval.cjs`, `before-*.jsonl`, `after-*.jsonl`, `smoke.cjs`, `smoke.log`, `js.log`, `rust.log`, `worker.log`, `architecture.log`). Los PNG/JPEG originales permanecen fuera del repositorio; las comparaciones ocurrieron en memoria, sin exportar recortes ni huellas. La base de datos real conservó su SHA-256 `e396400b35806da716d38e57420fdd1303637b66c3ac0e53df839989208aef63`.

Recomendación: conservar la segunda lectura local como piloto. Mantener revisión manual para las tres presentaciones no reconocidas y reutilizar la entrada de código Deck Log si es visible. Es prioritaria una nueva reserva JP de exportaciones directas a menor resolución; la única imagen JP de ancho inferior a 1000 pertenece a otro formato. Resolver presentaciones y JPEG incrustados requeriría una evaluación independiente, con nuevas reservas y criterios de segmentación específicos.
