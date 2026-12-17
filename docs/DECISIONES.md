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

## Próximas entradas

Incluir fecha, identificador de decisión, iniciativa y versión del brief si corresponde, acuerdo explícito, motivo y consecuencias. Si cambia un acuerdo, enlazar la decisión anterior para conservar el historial.
