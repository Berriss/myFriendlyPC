# Hololive OCG Collection Tracker

Aplicación web en **Rust + SQLite 3** (modo local) y **Firebase Hosting + Cloud Firestore + Google Auth** (modo online), con interfaz **Material Design 3** (Modo Claro / Nocturno, diseño móvil responsive, conversión **USD ↔ CLP** con tasa del día y seguimiento completo para las **26 ediciones / 2.367 cartas** de *hololive OFFICIAL CARD GAME*).

## Funcionalidades Principales

- **Catálogo e Inventario:**
  - Búsqueda por nombre, código (`hBP01-001`), tags y texto de efecto saneado.
  - Filtros combinables por propiedad, color, edición, tipo (`Oshi Holomem`, `Holomem / Buzz`, `Support`, `Cheer`), rareza, `Bloom Level` (`Debut`, `1st`, `2nd`, `Spot`), producto (cartas / sellados) y rango de precio USD.
  - Vista en **Grid** o **Lista**, controles de alto contraste calibrados para Modo Claro y Modo Nocturno, y **scroll infinito activado por defecto** (con opción de cambiar a modo **Paginado**).
- **Mi Colección, KPIs, Valor Vendible y Modo Privacidad:**
  - Resumen financiero en tiempo real (valor de mercado, inversión y balance neto) con conversión **USD ↔ CLP** editable o actualizada desde Banco Central de Chile (`mindicador.cl`).
  - Switch **`Total` | `Vendible`** en el KPI global y en el balance de **Mi Colección**, basado en un **corte mínimo por precio unitario configurable** (por defecto `$5.000 CLP` o su equivalencia dinámica en USD; presets rápidos y monto personalizado), filtro **`Vendibles`** en Mi Colección y desglose vendible por set.
  - Toggle global de privacidad para enmascarar los montos de la colección (bruto, vendible, costo, neto y sets) en KPIs y Mi Colección.
  - Puedes vaciar el precio de compra para borrar el costo registrado o escribir cero para registrar una carta gratuita.
  - Seguimiento por edición/set (completitud y valorización) y exportación/importación JSON de respaldo.
- **Wishlist Dedicada y Exportador PDF:**
  - Vista exclusiva **Mi Wishlist** con acciones destacadas (**+ Agregar cartas** y **📄 Exportar PDF**), resumen de progreso de copias y desglose por tipo (`Oshi`, `Main`, `Cheer`, `Sellados`).
  - Filtros contextuales por estado, categoría, edición y rareza con botón **Limpiar filtros** fijo, selector Quick-Add por carta (`×1+`) y limpieza de metas completadas.
  - **Controles Wishlist unificados en toda la app:** desde Catálogo (Grid/Lista), Mi Colección, Modal de Carta, Wishlist o Quick-Add puedes sumar/restar múltiples copias buscadas (`− ×N +`); al restar desde `×1` se quita la carta automáticamente.
  - Generador selectivo de **Wishlist PDF** estilo playmat de 5 columnas paginado y sin precios, listo para compartir en grupos.
- **Constructor de Mazos (Deck Builder Studio & Mazos Recomendados):**
  - Studio en Modo Foco con layout Playmat invertido en Desktop: lienzo protagonista del mazo a la izquierda en 2 columnas (`Oshi Holomem` grande con `LIFE` y `Oshi Skills` a la izquierda; `Main Deck` amplio agrupado en `Holomems` y `Soporte` (LIMITED al final) en hasta 5 columnas, con `Cheer Deck` compacto debajo, vista **Visual** por defecto + **Lista**) frente a un buscador compacto/notas con scroll independiente a la derecha, **Drag & Drop** con auto-routing, **clic izquierdo (`+1`) y clic derecho (`−1`) simétricos en Mazo y Buscador** (`🔍` para detalle), historial **Undo/Redo** (`Ctrl+Z` / `Ctrl+Y`), edición en vivo desde el Modal de Carta y navegación inferior móvil dedicada (`Mi Mazo | Buscar Cartas | Stats`).
  - Validación en vivo de reglas estándar (*1 Oshi · 50 Main · 20 Cheer* y límite de copias), botón rápido **`×4`** para cartas del Main Deck con tope de 4 copias, filtros `LIMITED` y `Bloom Level`, vista previa estilo Bushiroad y gráficos de **Bloom Curve**, distribución de colores y **Cheer Ratio**.
  - **Importar desde Deck Log EN**. En *Mis Mazos → Importar → Bushiroad Deck Log (EN)*, inicia sesión con Google y pega un código como `3WACT` o su enlace público. Revisa la receta, alterna *Simplificar rarezas* y ábrela en Studio. El borrador se conserva al pulsar *Guardar Mazo*. Como invitado puedes pegar el JSON normalizado o usar *Lista / JSON*.
  - El [servicio de Deck Log EN](workers/decklog-en-proxy/README.md) admite 5 consultas por usuario en 60 segundos entre Mis Mazos y el editor Admin. La web reutiliza la receta durante 15 minutos en la misma sesión. *Actualizar* fuerza una consulta y consume cuota.
  - Apartado público **Trial & Recomendados** con filtros por **Color**, **Tier** y **Precio estimado de armado**, guía estratégica (`Gameplan`, modal informativo de **Mulligan Recomendado** con cartas para **partir primero / segundo**, y **Opciones de Reemplazo (Techs)** con explicación por carta), clonado rápido **"Usar como base (Copiar y Editar)"** y publicación/edición inline restringida a Administrador (desde *Mis Mazos*, lista/JSON o importación directa de **Bushiroad Deck Log** EN en la web y EN/JP en modo local vía [fetch_decklog.py](scripts/fetch_decklog.py)).
  - En Studio y previsualizaciones de Mis Mazos y Trial: **Registrar mazo en mi colección** (en web, sesión requerida) permite agregar todas las copias o solo las faltantes por impresión, con radio buttons y confirmación; no guarda el mazo ni supone una compra. **Añadir faltantes a Wishlist** mantiene metas mayores existentes sin alterar el inventario; funciona también como invitado local. Ambas acciones tienen ayuda visible. El registro web usa recibos privados para reintentos seguros.
  - La galería de Trial muestra cobertura exacta (cuando la sesión permite consultar la colección), copias disponibles/faltantes y orden por cobertura en ambos sentidos. **Volver a mazos** queda accesible al desplazarse, conservando filtros, orden, posición y foco; los borradores requieren confirmación de descarte. Exportar PDF es directo en Mis Mazos y previews; JSON queda en Más acciones.
  - **Exportador PDF de Mazos (`📄 Exportar PDF`):** genera un **Deck Sheet Póster en 1 página** adaptado al color pastel de la Oshi (con `Oshi Holomem`, `Oshi Skills`, grilla Main adaptativa y cascada continua del `Cheer Deck`) y/o hojas de **Proxies imprimibles 3×3 a escala real (`63×88 mm` o `62×87 mm`)** en papel Carta/A4 con líneas guía de corte y presets (*Solo faltantes*, *Sin Cheers*, *Mazo completo*).
  - **Comparador Visual de Mazos (`⇄ Comparar`):** compara cualquiera de tus mazos o recomendados lado a lado (`%` de similitud, curvas comparadas, cartas que entran/salen/sin cambios unificando distintas rarezas del mismo `cardNumber`, envío de faltantes nuevas a Wishlist) y abre el Studio en la pestaña en vivo `⇄ Comparar` para aplicar ajustes en 1 clic preservando tus rarezas y con soporte Undo/Redo.
- **Simulador de Mano Inicial (`Simulador`):**
  - Vista independiente *welcome-first* accesible desde la barra de navegación o en 1 clic con **`🎲 Simular`** desde *Mis Mazos* y *Trial & Recomendados*.
  - Simula tu **Main Deck (50)** aplicando la regla oficial de Mulligan de *hololive OCG* (1° mulligan libre a 7 y mulligan forzado a `6`, `5`, `4`... ante `0 Debut`) y avance interactivo hasta 3 turnos (`T1`, `T2`, `T3`) sobre abanico animado en Desktop y mesa prioritaria arriba del pliegue en Mobile, con halos por categoría, etiquetas de nivel Holomem y badges apilados a la izquierda.
  - Switch **`Ir 1°` / `Ir 2°`** (aplicando la regla oficial que impide activar `LIMITED` en T1 yendo 1°) e integración visual y estadística con **`Mulligan 1° / 2°`** de los mazos recomendados.
  - Resolución interactiva de **4 patrones de Soportes** de robo/búsqueda (`Robar N`, `Reiniciar mano + barajar`, `Mirar Top K`, `Buscar en mazo + barajar`), zona destacada **`Usadas / En mesa`** para bajar/usar cualquier carta, **`+1 Carta extra`**, búsqueda libre en el mazo y **`↶ Deshacer`** (25 pasos).
  - Toggle **`Robo natural` vs `Con motor (Soporte)`** en probabilidades Monte Carlo (`15.000` / `10.000` manos), curva por personaje (`Debut → hacer Bloom a 1st → hacer Bloom a 2nd`) y selector de hasta 3 **`🎯 Piezas Clave`** con probabilidades Apertura→T3 y sensibilidad **`−1 / Actual / +1 copia`**.
- **Trading (Analítica Worth):**
  - Registro de compras, ventas e intercambios con buscador paginado de cartas, evaluación automática (`Worth` / `Parejo` / `No Worth`) comparando precios de hoy vs. fecha del trato, y sincronización/reversión sobre tu Colección y Wishlist.
- **Auditoría TCGCSV (solo Administrador):**
  - Panel restringido por rol (`core/roles.js` y `firestore.rules`) para revisar el saneamiento RFC 4180 de CSV/JSON y re-sincronizar `resources/` → SQLite.

## Versión Online (Firebase)

- **URL Pública:** https://hololive-ocg-tracker-sb.web.app
- **Consola Firebase:** https://console.firebase.google.com/project/hololive-ocg-tracker-sb/overview
- **Base de datos en la nube (Cloud Firestore):**
  - Privada por usuario: `users/{uid}/collection`, `users/{uid}/decks`, `users/{uid}/trades`, `users/{uid}/settings/exchangeRate`.
  - Catálogo, tasas y recetas recomendadas públicas (lectura pública, escritura restringida a Admin SDK o Administrador en [firestore.rules](firestore.rules)): `editions/{groupId}`, `metadata/catalog`, `metadata/prices`, `metadata/exchangeRate`, `deckPresets/{presetId}`.
  - Reporte de auditoría (solo lectura Administrador en [firestore.rules](firestore.rules)): `metadata/audit`.
- **Acceso:** Haz clic en **"Iniciar sesión con Google"** en la barra superior para sincronizar tu colección, wishlist, mazos, trades y tasa CLP en tiempo real desde cualquier dispositivo.
- **Actualización diaria automática (GitHub Actions + Firebase Admin):**
  - `.github/workflows/sync-tcgcsv-daily.yml`: Se ejecuta todos los días a las **20:30 UTC** (luego de la actualización diaria de las `20:00:00 UTC` en `tcgcsv.com`), descarga y sanea las ediciones/precios y los guarda incrementalmente en Cloud Firestore ([sync_tcgcsv_to_firestore.py](scripts/sync_tcgcsv_to_firestore.py)).
  - `.github/workflows/sync-clp-rate-daily.yml`: Se ejecuta todos los días a las **13:00 UTC**, obtiene la tasa oficial **USD → CLP** (`mindicador.cl` con respaldo en `open.er-api.com`) y la actualiza en `metadata/exchangeRate` ([sync_clp_rate_to_firestore.py](scripts/sync_clp_rate_to_firestore.py)).
  - **Configuración única requerida en GitHub:**
    1. En **Firebase Console → Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada**, descarga el archivo JSON.
    2. En tu repositorio de GitHub ve a **Settings → Secrets and variables → Actions → New repository secret**, crea el secreto llamado `FIREBASE_SERVICE_ACCOUNT` y pega el contenido completo del JSON.
    3. Desde la pestaña **Actions** en GitHub ya puedes disparar ambos flujos manualmente con **Run workflow** la primera vez para poblar Firestore de inmediato.
- **Publicar cambios a Firebase Hosting / Firestore:**
  ```bash
  ./hocg deploy
  ```

## Versión Local (Rust + SQLite) — Encender y Apagar

Solo necesitas un comando desde la carpeta del proyecto (o usar el acceso directo `Hololive-OCG-Tracker.desktop`):

- **Acceso directo gráfico (`.desktop`):**
  - Puedes usar [Hololive-OCG-Tracker.desktop](Hololive-OCG-Tracker.desktop) directamente o instalarlo en tu menú de aplicaciones / escritorio con:
    ```bash
    ./hocg install-desktop
    ```
  - Al abrirlo ejecuta `./hocg start` y abre la app en tu navegador; con clic derecho incluye **Apagar Servidor** y **Alternar Encendido / Apagado**.
- **Encender y abrir en el navegador:**
  ```bash
  ./hocg
  ```
- **Apagar cuando termines:**
  - Desde la web: haz clic en el botón **⏻** (en la barra lateral izquierda o superior) y confirma **Apagar ahora**.
  - O desde la terminal:
    ```bash
    ./hocg stop
    ```
- **Otros comandos útiles:**
  - `./hocg status` — Ver si la app está encendida o apagada.
  - `./hocg toggle` — Encender si está apagada, o apagar si está encendida.
  - `./hocg start --no-browser` — Encender sin abrir pestaña automáticamente.
  - `./hocg run` — Ejecutar el servidor en primer plano (`Ctrl+C` para apagar).
  - `./hocg update` — Descargar nuevas ediciones/precios desde `tcgcsv.com`, actualizar el dólar observado (CLP) y refrescar `static/data/`.
  - `./hocg deploy` — Exportar catálogo estático y publicar cambios en Firebase (`firestore,hosting`).
  - `./hocg logs` — Mostrar las últimas líneas de `.hocg.log`.

## Arquitectura y Desarrollo

- **Frontend:** `54` ES Modules nativos en `static/js/` sin bundlers ni paso de compilación (`core/` incl. `valuation.js`, `components/`, `views/{kpis,catalog,collection,wishlist-pdf,audit,decks/*,simulator/*,trading/*,wishlist/*}`, `main.js`), además de `firebase-config.js` y `firebase-cloud.js` para modo Cloud Firestore.
- **Backend local:** Servidor **Rust + Axum + SQLite 3** (`src/api.rs`, `src/db/`, `src/importer.rs`, `src/models.rs`, `src/sanitizer.rs`) sobre `resources/hololive_ocg.db` (`10` tablas, `26` ediciones, `2.367` cartas, `115` mazos recomendados).
- **Tests y guía completa:** `cargo test --offline` ejecuta 16 pruebas Rust (6 de saneamiento, 4 de API y 6 de integración con SQLite). Para las 5 pruebas de Wishlist, ejecuta `node --test --test-isolation=none tests/deck-wishlist.test.mjs`. Consulta [AGENTS.md](AGENTS.md) para ver el mapa rápido del repositorio, todas las reglas de arquitectura modular y la lista de verificación obligatoria para agentes y desarrolladores.

## Datos Locales

Toda la información descargada y tus registros locales viven en `resources/` (y los JSON optimizados en `static/data/` para Firebase Hosting):
- `resources/hololive_ocg.db` — Base de datos local SQLite 3 (catálogo, colección, wishlist, mazos, mazos recomendados, trades, auditoría y tasa USD→CLP).
- `resources/cards_cleaned.csv` y `resources/cards_cleaned.json` — Dataset saneado.
- `resources/editions/` — JSON y CSV originales por cada una de las 26 ediciones.
