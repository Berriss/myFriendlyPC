# HOCG-017 · Comparar mazos desde galería y compactar Studio

Entrega local basada en la maqueta aprobada. Identificador libre al revisar backlog, decisiones, coordinación y documentos existentes. Revisión independiente DOT completada en producción el 24 de diciembre UTC.

## Alcance

- Comparar mazos abre un selector A/B. Comparar con… abre el mismo selector con A preseleccionado desde Mis Mazos o Trial & Recomendados. El mismo ID puede existir en ambos tipos. El selector impide elegir dos veces el mismo tipo e ID.
- La comparación utiliza las recetas y reglas existentes, conserva composición Oshi/Main/Cheer, diferencias de cantidades, inversión, acceso a la ficha y acciones existentes. Muestra las redistribuciones por productId incluso con totales iguales. Volver desde un acceso de galería devuelve el foco a su entrada.
- Studio conserva nombre/estado, historial y Guardar arriba, y lleva Estadísticas a composición. Más acciones agrupa Notas, PDF, copiar, JSON y duplicar, con vaciado y eliminación separados. Los manejadores, permisos y confirmaciones existentes siguen activos.

## Verificación local

- Brave en 1280×900 y 393×852, ambos temas. 73 JS con HTTP 200 y MIME correcto. Cero excepciones de página y desborde horizontal. Sintaxis, capas, DAG y registro de acciones verificados.
- Desde galería: A/B, rechazo de duplicado, mismo ID con tipo distinto, inversión, regreso y foco, A preseleccionado en ambas categorías, Escape y comparador previo desde ficha.
- Studio: comparación de referencia con borrador conservado, cancelación de Volver, foco de Escape y Notas, PDF, descarga JSON, Estadísticas, vaciado confirmado, Deshacer/Rehacer y guardado real con verificación de cantidad en SQLite temporal.
- 83 pruebas JS, 19 Rust y 8 Worker. Usuarios y datos de mazos ficticios. Trial simulado a través de su API en navegador. No se ejercitaron portapapeles, duplicación o eliminación definitiva, ni autenticación en nube.
- Evidencias locales: `/tmp/hocg017.AtFNat/final.log`, `/tmp/hocg017.AtFNat/1280-light-compare.png` y `/tmp/hocg017.AtFNat/393-dark-studio.png`.

## Publicación en Firebase Hosting (2026-12-24)

- **Commit y push selectivo:** `1b21c16fa6f16fd541c6de5cbee14250f1a6f2f8` (`main` → `origin/main` en `berriss/myFriendlyPC`, sin force push). Solo los 7 archivos aprobados (`static/css/styles.css`, `static/index.html`, `static/js/views/decks/compare.js`, `static/js/views/decks/index.js`, `static/js/views/decks/presets.js`, `static/js/views/decks/studio.js`, `static/js/views/decks/gallery-compare.js`). Base previa: `d3cc73b06efdb3f3250b0115d3805b0171669c76`.
- **Despliegue:** únicamente Firebase Hosting (`--only hosting --project hololive-ocg-tracker-sb`) desde `git archive` limpio de `1b21c16` (`/tmp/hocg-deploy-1b21c16`, eliminado al finalizar). `84` archivos en `static`, `release complete`. Sin cambios en Firestore, reglas, índices, catálogo, importador, datos reales ni credenciales.
- **Verificación en vivo (`https://hololive-ocg-tracker-sb.web.app`):**
  - `/` (`?v=20261223-2`): `HTTP/2 200`, `etag: "11b96624110ddc00e9be25c00ee3cf1b535443b4dfe0f136c4718ae61d3689e0"`, `last-modified: Thu, 24 Dec 2026 03:48:12 GMT`.
  - `/css/styles.css?v=20261223-2`: `HTTP/2 200`, `text/css; charset=utf-8`.
  - `/js/main.js?v=20261223-2` y los 5 módulos de `views/decks/` (`compare.js`, `index.js`, `presets.js`, `studio.js`, `gallery-compare.js`): `HTTP/2 200`, `text/javascript; charset=utf-8`.
- **Limitaciones:** `firebase-tools` no imprimió el ID interno de release de Firebase Hosting. No se ejecutó prueba de humo interactiva en navegador contra producción en este turno CLI; la verificación visual independiente de DOT se registró a continuación.

## Revisión independiente DOT (2026-12-24 UTC)

- Navegador aislado, modo invitado, sobre Hosting `20261223-2`. Trial mostró 116 mazos. Comparar con… preseleccionó Kanata; el selector rechazó A=B y habilitó dos recetas distintas. Dos recetas Kanata mostraron 71/71 copias en común; Kanata frente a Roboco, 6/71 y +65/−65, Oshi diferente. Invertir A/B, Mazo completo y Volver a Mazos funcionaron.
- Studio desde cero: nombre/estado, Guardar, Deshacer/Rehacer, Estadísticas y Más acciones visibles. Menú mostró Notas, PDF, copiar, JSON y vaciar. No se guardó ningún mazo; no se modificaron datos reales ni Firestore. Los únicos errores observados en el registro mostrado procedían de la extensión del navegador, no de la aplicación. No se repitió el humo móvil ni las acciones destructivas, portapapeles o autenticación de nube.
- Resultado: entrega publicada y verificada, 110 pruebas automatizadas previas; sin despliegue adicional.

## Cierre del propietario

El 24 de diciembre UTC, Sebastián solicitó cerrar el desarrollo y actualizar los Markdown correspondientes. Estado COMPLETADA. Ver [DEC-022](../DECISIONES.md#dec-022). No se cambia código ni se realiza otro despliegue por este cierre.

## Ajuste complementario publicado en Firebase Hosting (2026-12-24)

- **Commit y push selectivo:** `0396bdfcd2c46e1fcacab87bec563297e6831362` (`main` → `origin/main` en `berriss/myFriendlyPC`, sin force push). Solo los 4 archivos aprobados (`static/index.html`, `static/css/styles.css`, `static/js/views/decks/index.js`, `static/js/views/decks/preview.js`). Base previa: `1b21c16fa6f16fd541c6de5cbee14250f1a6f2f8`.
- **Alcance:** botón principal directo **`Exportar PDF`** en vista previa y en cada tarjeta de **Mis Mazos** (`44px`, ancho completo en `< 900px`); **`Exportar JSON`** dentro de **`Más acciones`**; anclaje móvil en `320px`/`393px` sin desbordes.
- **Despliegue:** únicamente Firebase Hosting (`--only hosting --project hololive-ocg-tracker-sb`) desde `git archive` limpio de `0396bdf` (`/tmp/hocg-deploy-0396bdf`, eliminado al finalizar). `84` archivos en `static`, `release complete`.
- **Verificación en vivo (`https://hololive-ocg-tracker-sb.web.app`):** `/` (`?v=20261224-4`), `/css/styles.css?v=20261224-4`, `/js/main.js?v=20261224-4`, `/js/views/decks/index.js` y `/js/views/decks/preview.js` con `HTTP/2 200`, MIME válido y `last-modified: Thu, 24 Dec 2026 22:27:35 GMT`.
- **Limitaciones:** `firebase-tools` no imprimió el ID interno de release. Queda pendiente la prueba independiente de DOT en el navegador público.

## Revisión independiente DOT del ajuste complementario (2026-12-24)

- Prueba local sobre SQLite temporal y mazo ficticio: 83/83 pruebas JS; PDF directo desde tarjeta y previsualización, JSON dentro de Más acciones, Escape/foco, menú sin desborde a 320 y 393 px, galería PDF de 44 px a ancho completo, sin errores de consola.
- Hosting 20261224-4: se confirmó el HTML actualizado tras recarga con parámetro de versión. En Mis Mazos se verificaron los tres botones PDF directos y los tres JSON dentro de Más acciones por inspección de controles, sin abrir ni editar mazos personales. La sesión del navegador resultó autenticada como administrador, por lo que la prueba se limitó a lectura y a la receta pública Mono Kanata Base manual [Chocolat]: PDF abrió el modal con el título correcto; Más acciones mostró JSON, Escape restauró el foco y se comprobó el menú dentro del viewport a tamaños de escritorio y móvil. Cero errores de consola de la aplicación.
- No se guardaron mazos ni se modificaron datos de usuario o Firestore. No se descargó JSON en producción ni se repitió la autorización de roles de nube. Commit y Hosting confirmados; sin despliegues adicionales.

## Cierre del ajuste por el propietario

El 24 de diciembre UTC, Sebastián dio por cerrado el ajuste complementario después de la publicación y revisión independiente. Estado COMPLETADA; [DEC-023](../DECISIONES.md#dec-023). No se autoriza otro despliegue ni cambios de código.
