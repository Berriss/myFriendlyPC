# Decisiones de producto y coordinación

Este registro recoge acuerdos del propietario. Las alternativas en discusión permanecen en el [backlog](BACKLOG.md) o en el brief correspondiente.

## DEC-001 · 2026-12-16 · Planificación compartida

**Decisión del propietario.** Incorporar a Codex Planificador junto a Gemini, registrar los hallazgos en [COORDINACION_AGENTES.md](../COORDINACION_AGENTES.md) y adoptar la estructura documental propuesta en `docs/`. Avanzar de a un brief para el chat ejecutor de Codex.

**Alcance.** El [roadmap](ROADMAP.md) organiza resultados propuestos, el [backlog](BACKLOG.md) identifica cada iniciativa y su estado, y las carpetas `briefs/`, `investigaciones/` y `revisiones/` reúnen sus especificaciones y evidencias. Los agentes pueden relevarse según indique el propietario.

**Límite.** La autorización cubre la organización documental. La prioridad y la implementación de cada iniciativa requieren su propia decisión.

## DEC-002

**2026-12-16 · HOCG-001 · [Brief v1.0](briefs/HOCG-001-precio-compra.md).** El propietario aprobó la primera implementación y su envío al chat «Desarrollador Hololive» para revisión posterior por Codex Planificador.

En las actualizaciones de colección, omitir `purchasePrice` conserva el precio, `null` lo borra y un número válido lo sustituye, incluido cero. Así se puede corregir el costo sin que una edición parcial de Wishlist lo borre por accidente. Se autorizan la corrección local y sus pruebas. Las demás iniciativas siguen pendientes.

## DEC-003

**2026-12-16 · HOCG-008 · Reserva opcional de cartas pospuesta.** El propietario prefiere rotar sus cartas entre mazos. Cada mazo seguirá evaluando la colección de forma independiente. Si dos mazos requieren cuatro Friendly PC de la misma impresión, las mismas cuatro copias cubren ambos al evaluarlos por separado.

Si se retoma la idea de marcar mazos armados físicamente, la reserva deberá ser voluntaria. Esta iniciativa queda fuera de HOCG-002.

## DEC-004

**2026-12-16 · HOCG-002 · [Brief v1.0](briefs/HOCG-002-metas-wishlist.md).** El propietario aprueba proteger la mayor meta activa para el mismo producto al agregar faltantes de Mazos o Comparador. Si no hay meta activa, se usa la cantidad requerida. Se conserva la edición manual y la rotación de cartas entre mazos sin sumar sus requisitos.

## DEC-005

**2026-12-16 · Entrega de briefs aprobados.** El propietario autoriza a Codex Planificador a enviar HOCG-002 y los próximos briefs que apruebe para el chat «Desarrollador Hololive» y revisar sus entregas. Se mantiene la aprobación individual del alcance. Este acuerdo no autoriza commits, push ni despliegues.

## DEC-006

**2026-12-16 · HOCG-003 · Prioridad de las cartas individuales.** El propietario prevé registrar o intercambiar productos sellados, como booster boxes y trial decks, solo en casos excepcionales. Se priorizan las cartas individuales. El planificador deja HOCG-003 en prioridad baja (P3) y fuera de las próximas entregas. Se mantiene el comportamiento actual de los sellados. Esta decisión se refiere al producto físico sellado y no afecta a las recetas de Trial & Recomendados.

## DEC-007

**2026-12-17 · Publicación recurrente y prueba de humo obligatoria.** El propietario autoriza al chat «Desarrollador Hololive» a hacer commit de las entregas aprobadas de este proyecto, subirlas al repositorio y desplegarlas en Firebase en ese orden. La autorización empieza con HOCG-001 y HOCG-002 y se mantiene para las siguientes entregas, salvo indicación posterior del propietario. Actualiza la restricción de publicación de DEC-005 y de los briefs anteriores.

Después de cada despliegue, el ejecutor debe verificar la versión publicada en la web y comunicar el resultado de la [prueba de humo](../COORDINACION_AGENTES.md#publicación-y-prueba-de-humo). Una publicación que no pudo verificarse queda pendiente de validación.

## DEC-008

**2026-12-17 · HOCG-005 pospuesta y dos correcciones de recetas.** El propietario dejó para más adelante los tiers y el mulligan. Pidió sustituir una ASMR Microphone por una Sub PC en Fuwamoco y Shiori Core. Se verificaron las dos recetas en Firestore y SQLite. La autorización cubre estos reemplazos puntuales. La [propuesta HOCG-009](investigaciones/HOCG-009-restricciones-en.md) sigue pendiente de aprobación.

## DEC-009

**2026-12-17 · [HOCG-009 v1.0](briefs/HOCG-009-restricciones-en.md).** El propietario aprueba las advertencias de restricciones EN sin bloquear el guardado de los mazos. Solicita enviar el brief a «Desarrollador Hololive» y revisar la entrega. Rige la publicación con prueba de humo de DEC-007.

## DEC-010

**2026-12-18 · HOCG-006B · Prioridad de Deck Log.** El propietario solicita revisar primero la identificación de rarezas y ediciones con los datos de Qrimpuff y priorizar después la importación directa de códigos y enlaces de Bushiroad. El alcance actual excluye nuevas integraciones con otras plataformas y exportaciones. [Resultados del cruce](investigaciones/HOCG-006B-impresiones-deck-log.md). Sigue pendiente aprobar la implementación y elegir proveedor.

## DEC-011

**2026-12-18 · HOCG-006B · Fidelidad y simplificación opcional.** El propietario quiere conservar las rarezas de Deck Log al importar y disponer de una opción «Simplificar rarezas». Para la misma carta, dos ediciones con el mismo arte y la misma rareza son equivalentes a efectos de importación. Un arte alternativo o una rareza distinta, incluidas S y P, sí importan. Esta preferencia actualiza el tratamiento de las ediciones compartidas en la [investigación](investigaciones/HOCG-006B-impresiones-deck-log.md). No autoriza fusionar productos, sustituir el catálogo ni ejecutar el desarrollo.

## DEC-012

**2026-12-18 · HOCG-006B aprobada · [Brief v1.0 de la prueba de concepto](briefs/HOCG-006B-worker-deck-log.md).** El propietario aprueba la propuesta de importación directa de Deck Log y pide empezar con Cloudflare Workers. El primer encargo a «Desarrollador Hololive» evalúa la recuperación de la receta y la fidelidad de sus impresiones. Codex Planificador revisa la entrega. Se mantienen [DEC-010](#dec-010) y [DEC-011](#dec-011) para el alcance funcional.

El piloto queda aislado del catálogo y de la aplicación. Comprobar por separado el motor local y la red de Cloudflare. Según [DEC-007](#dec-007) corresponde publicar en Git el código del piloto y verificar cualquier vista previa remota. La fase web vendrá después de revisar los resultados. Firebase no recibe cambios en esta etapa.

## DEC-013

**2026-12-18 · HOCG-006B · [Brief v1.1](briefs/HOCG-006B-worker-deck-log.md).** Al retirarse el [Playground](https://workers.cloudflare.com/playground/), el propietario aceptó expresamente los [términos](https://www.cloudflare.com/terms/) y la [política de privacidad de Cloudflare](https://www.cloudflare.com/privacypolicy/) y autorizó una [cuenta temporal gratuita](https://developers.cloudflare.com/workers/platform/claim-deployments/) de acceso restringido solo para probar `3WACT`. El ejecutor debe comprobar la versión, probar la consulta y retirar la exposición. Dejar expirar la cuenta. La autorización excluye reclamarla o crear un servicio permanente.

## DEC-014

**2026-12-18 · HOCG-006B · Índice estático EN (MIT), integración G4 en Mis Mazos y proxy Cloudflare propio (G5).** Con el motor puro `G1–G3` verificado (`a534c8e`, `bdfe5ce`, `f3ded23`), el propietario acuerda la ruta hacia producción en tres decisiones:

1. **Índice auxiliar estático (2A):** publicar `static/data/decklog_en_index.json` en formato compacto (`--compact`, generado por `scripts/build_decklog_en_index.py` sobre `resources/cards_cleaned.json`), cumpliendo la licencia **MIT** de `Qrimpuff/hocg-fan-sim-assets` mediante aviso explícito en `THIRD_PARTY_NOTICES.md` y metadatos de atribución, sin notificar al autor y manteniendo fuera imágenes, textos, precios y datos privados.
2. **Proxy web en cuenta propia de Cloudflare Workers (1A):** se opta por desplegar el proxy permanente de Deck Log en una cuenta gratuita propia del propietario para mantener Firebase en plan **Spark** (etapa **G5**, una vez creada la cuenta). Mientras tanto, **G4** integra la vista previa y «Simplificar rarezas» en *Mis Mazos* operando de extremo a extremo en modo local (`/api/import/decklog`) y dejando la web lista sobre `window.HOLOLIVE_DECKLOG_PROXY_URL` con respaldo manual de JSON normalizado / Lista.
3. **Commit documental limpio (3):** antes de comenzar la implementación de **G4**, se autoriza a «Desarrollador Hololive» a commitear y subir en `origin/main` los documentos acumulados de planificación (`COORDINACION_AGENTES.md` y `docs/`).

## DEC-015

**2026-12-19 · [G5 v1.1](briefs/HOCG-006B-G5-worker-permanente.md) aprobada.** El propietario aprueba ambos orígenes exactos de Hosting, cinco consultas por usuario en 60 segundos con Durable Objects SQLite y el mismo servicio para el editor Admin. Autoriza el despliegue permanente en Cloudflare Free. Desarrollador Hololive publica el Worker y Hosting según DEC-007 con pruebas de humo. Codex Planificador revisa la entrega.

## DEC-016

**2026-12-19 · Infraestructura G5 validada y prioridad de la colección.** El propietario da por validada la infraestructura de G5 tras importar 3WACT con Google y medir 4 y 2 ms de CPU. Al elegir entre ediciones del mismo número, arte y rareza, priorizar las copias que ya posee el jugador. Se solicita preparar el [brief G6](briefs/HOCG-006B-G6-simplificacion.md). La implementación queda pendiente de aprobación.

## DEC-017

**2026-12-19 · [G6 v1.0](briefs/HOCG-006B-G6-simplificacion.md) aprobado.** El propietario encarga la implementación a «Desarrollador Hololive» y la revisión a Codex Planificador. Rige DEC-007 con publicación limitada a Hosting.

## DEC-018

**2026-12-19 · [HOCG-010 v1.1](briefs/HOCG-010-importador-ux.md) aprobado.** El propietario aprueba el rediseño con un texto más descriptivo para el botón de apertura. Codex Planificador elige «Abrir en el editor de mazos». Aplicar DEC-007 para Hosting.

## DEC-019

2026-12-19 · El propietario aprueba [HOCG-011A](briefs/HOCG-011-detalle.md) y solicita una maqueta de B. Revisar el informe y la reversión antes de publicar datos. B queda pendiente de aprobación.

## DEC-020

2026-12-19 · El propietario aprueba publicar HOCG-011A en Firebase según la revisión y ejecutar HOCG-011B según la maqueta con «Baton Pass». Aplicar DEC-007 y verificar datos y ficha en producción.

## DEC-021

**2026-12-23 UTC · HOCG-016 · Cierre del exportador de Colección.** El propietario aprobó la opción A con cantidad destacada, etiqueta de rareza y márgenes corregidos, autorizó la publicación y posteriormente dio por cerrada esta entrega. [Revisión final](revisiones/exportar-coleccion-cantidad-rareza.md), Hosting `9177aa3` (`20261223-1`); conservar seis columnas A4 y paginación compacta. Sin intervención en Firestore, catálogo, inventario, Wishlist o importador. No se autoriza ningún desarrollo nuevo por este cierre.

## DEC-022

**2026-12-24 UTC · HOCG-017 · Cierre del comparador y Studio.** Sebastián aprobó la maqueta y el desarrollo, autorizó publicar únicamente en Hosting a través de Gemini en Antigravity y, después de la revisión independiente de DOT, dio explícitamente por cerrado el desarrollo. Se conserva la comparación desde galería y la barra compacta con todas las acciones existentes. [Revisión final](revisiones/HOCG-017-comparar-y-studio.md), commit `1b21c16`, versión web `20261223-2`, 110 pruebas previas. Sin modificaciones de Firestore, catálogo, importador ni datos reales. Este cierre no autoriza desarrollos adicionales.

## DEC-023

**2026-12-24 UTC · HOCG-017 · Cierre del ajuste complementario de exportación.** El propietario aprobó priorizar Exportar PDF directamente en Mis Mazos y vista previa, relegar JSON a Más acciones, publicar únicamente Hosting con Gemini y, tras la revisión independiente de DOT, dio por cerrado el ajuste. Commit `0396bdf`, Hosting `20261224-4`; 83 pruebas JavaScript y revisión local y pública. Se preservan las decisiones de [DEC-022](#dec-022). Sin cambios de Firestore ni datos reales; no quedan desarrollos ni despliegues pendientes de esta entrega. [Revisión técnica](revisiones/HOCG-017-comparar-y-studio.md).

## DEC-024

**2026-12-28 · HOCG-020 · Pausa del ajuste complementario.** El propietario aprobó v4.1 y autorizó el registro original, incluida la regla específica de comprobantes privados inmutables por usuario y Hosting; publicados y verificados por separado. Luego solicitó corregir el select a radio buttons, agrupar las acciones con sus explicaciones visibles y reutilizarlas en preview de mazos. Ante el límite de Codex pidió revisión DOT y dejar el estado en archivos MD para retomar tentativamente con Gemini. Mantener el candidato local sin publicar hasta completar pruebas y recibir nueva autorización. [Relevo](briefs/HOCG-020-RELEVO-MAQUETA-V41-GEMINI.md).

## DEC-025

**2026-12-28 · Cierre HOCG-018, HOCG-019 y HOCG-020 (web).** Sebastián solicita cerrar formalmente los últimos desarrollos y actualizar la documentación. HOCG-018 ya estaba cerrada; HOCG-019 se publicó en `4b7ac3b` y pasó la revisión independiente DOT. HOCG-020 reanudó el relevo de [DEC-024](#dec-024) con Gemini, quien corrigió Wishlist para invitados; DOT validó el registro en el emulador aislado y la versión pública. Publicación complementaria de seis recursos web: `c6c4ea56932a9f05e9d4e7f866ffe08454b920dc`, web `20261224-12`, Hosting únicamente. Se conservan las dos opciones mediante radio buttons, CTAs juntos con ayudas, previews propia/Trial, Oshi amplia, Principal Holomems/Soporte, Cheer debajo y buscador a la derecha. No se vuelven a desplegar reglas ni se migra SQLite; no se modifican datos reales. [Revisión HOCG-020](revisiones/HOCG-020-studio.md). Este cierre no autoriza trabajo adicional.

## DEC-026

**2026-12-29 · HOCG-022 · Órbita v1, decisión de Sebastián vía DOT.** Aprobada la combinación de Galería (A) para exploración en Catálogo, Colección, Wishlist y Mazos y Registro (B) para Trading y cuadre de cantidades. B como alternativa de lista donde corresponda, respetando la preferencia existente. Simulador y Auditoría conservan sus flujos especializados. Se aprueban las mejoras de accesibilidad, retorno, nombres y jerarquía sustentadas en el [sondeo y plan por lotes](ux/HOCG-022/README.md). Mantener acciones, navegación de HOCG-021, geometría de Studio y contraste Wishlist. La maqueta no autoriza retirar funciones. Desarrollo local por etapas con evidencia antes de avanzar. Se suspende la publicación de esta iniciativa bajo DEC-007 hasta autorización explícita. Sin datos reales, backend, Firestore, reglas, catálogo de datos ni migraciones.

## DEC-027

**2026-12-29 · HOCG-022 · Publicación y cierre formal de «Órbita» v1 (Fases 1–5).** Tras probar localmente las 5 fases completas (`7698ddd`, `1e4ed5c`, `0b10f4c`, `676714f`, `2d7b582`), Sebastián levantó la suspensión de publicación de [DEC-026](#dec-026), autorizó el `git push` a `origin/main` y el despliegue exclusivo a Firebase Hosting (`https://hololive-ocg-tracker-sb.web.app`, `?v=20261229-7`, `88` archivos en `static`), y confirmó el cierre definitivo tras verificar el resultado en producción. Prueba de humo invitada en producción: `0` errores consola/HTTP, `0` escrituras Firestore, `0px` desborde Desktop/Mobile y flujos de Fases 1–5 validados. Sin cambios en Rust, SQLite, Firestore ni reglas. No quedan desarrollos ni despliegues pendientes de esta iniciativa.

## DEC-028

**2026-12-30 · HOCG-023 · Cierre formal de `Oshi Stage Skill` y eliminación de exposición tecnológica en UI pública.** Tras la implementación, commit, push y despliegue exclusivo a Firebase Hosting realizados por `Desarrollador Hololive` en `0ca732f` (`?v=20261229-8`, `88` archivos en `static`, `https://hololive-ocg-tracker-sb.web.app`), Sebastián validó el resultado en producción y dio por cerrada la iniciativa ([brief](briefs/HOCG-023-oshi-stage-skill-y-seguridad-ui.md)). Alcance entregado: paridad 1:1 en `src/sanitizer.rs`, `scripts/fetch_and_sanitize_tcgcsv.py` y `static/js/firebase-cloud.js` para `Oshi Stage Skill` en las 6 cartas Oshi (`16` impresiones: `hEB01-001/002/003`, `hBP07-001/004/006`), lectura futura nativa de `Oshi Stage Skill` / `extOshiStageSkill`, normalización de saltos `\n[1/Turn]` / `\n[1/Game]` en 6 Oshis antiguas (`hYS01-001..004`, `hSD01-001..002`), render estructurado en `static/js/components/card-detail.js` y `static/js/core/formatters.js`, regeneración de `resources/cards_cleaned.{json,csv}` y `static/data/cards_cleaned.json`, y eliminación de `#header-subtitle` junto con menciones públicas a Firebase, Cloud Firestore, TCGCSV y Rust + SQLite (preservando `#view-audit` restringido a admin). Verificación: `94/94` pruebas JS (`node --test --test-isolation=none tests/*.test.mjs`), `20/20` Rust (`cargo test --offline`) y prueba de humo invitada en producción (`0` errores consola/HTTP, `0` escrituras Firestore, `dx: 0`, Watame `hBP07-001` y Sora `hEB01-001` mostrando `Oshi Stage Skill` sobre `Oshi Skill`, `0` menciones tecnológicas en UI pública). Sin migración de esquema SQLite ni cambios en Firestore o `firestore.rules`. Nota operativa: en una base SQLite local ya poblada (`resources/hololive_ocg.db`), ejecutar `/api/resync` (o Auditoría → Re-sincronizar) refresca `effect_text`. Este cierre no autoriza nuevos desarrollos ni despliegues.

## Próximas entradas

Incluir fecha, identificador de decisión, iniciativa y versión del brief si corresponde, acuerdo explícito, motivo y consecuencias. Si cambia un acuerdo, enlazar la decisión anterior para conservar el historial.
