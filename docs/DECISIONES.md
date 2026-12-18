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

## Próximas entradas

Incluir fecha, identificador de decisión, iniciativa y versión del brief si corresponde, acuerdo explícito, motivo y consecuencias. Si cambia un acuerdo, enlazar la decisión anterior para conservar el historial.
