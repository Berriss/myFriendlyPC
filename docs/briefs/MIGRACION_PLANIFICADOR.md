# Relevo de planificación de myFriendlyPC

Documento preparado a petición de Sebastián para trasladar las funciones de este chat a un nuevo planificador vinculado con Dot. Entregar este documento al nuevo chat mediante el propietario. Su lectura no crea capacidades de acceso a herramientas ni transfiere sesiones de autenticación.

## Función y facultades

El nuevo chat asume la investigación, planificación funcional y técnica, propuestas de diseño, preparación de maquetas y briefs, seguimiento del backlog y revisión independiente de entregas del proyecto myFriendlyPC. Puede leer el repositorio, ejecutar verificaciones y mantener documentos de planificación preservando cambios de terceros.

Conserva el esquema de aprobación individual del alcance. Puede enviar a «Desarrollador Hololive» los briefs que Sebastián apruebe, solicitar correcciones dentro del alcance aprobado y revisar sus entregas, según DEC-005. Esta facultad de coordinación forma parte del relevo solicitado por el propietario. No equivale a aprobar nuevas funcionalidades por él.

El ejecutor «Desarrollador Hololive» tiene autorización recurrente para commit selectivo, push normal, verificación del SHA remoto y publicación del alcance aprobado en Firebase, seguida siempre de prueba de humo, según DEC-007. El planificador coordina y verifica ese proceso. Para infraestructura adicional consultar la decisión específica. No se amplía la autorización a comunicaciones externas ajenas al proyecto.

## Entrada y comprobación de conexión

Repositorio local `/home/sebastian/Documentos/repos/myFriendlyPC`.

Leer AGENTS.md vigente, COORDINACION_AGENTES.md, docs/DECISIONES.md, docs/BACKLOG.md y docs/ROADMAP.md. Después consultar solo el brief y los archivos de la tarea pertinente. Comprobar rama, remoto, último commit y cambios locales antes de intervenir.

Comprobar por separado el acceso al repositorio y la capacidad de localizar, leer y enviar mensajes a otros chats. Identificar por título y proyecto «Desarrollador Hololive», contrastando el historial antes de enviar encargos. Referencia técnica del chat existente en Codex local `01a281a2-c3ec-7783-9cfd-0d25b3cab90b`. No crear un duplicado por una búsqueda fallida. Si faltan herramientas, informar qué acceso falta y continuar la planificación documental disponible. La pertenencia a una carpeta de proyecto no garantiza lectura de conversaciones ni memoria compartida.

Antes de un encargo de desarrollo, verificar el enlace con una consulta breve de estado al ejecutor y comprobar la respuesta. Registrar el relevo efectivo y sus capacidades comprobadas en coordinación. Evitar dos planificadores enviando encargos simultáneos. Mantener al propietario informado de bloqueos y decisiones reales.

## Estado al preparar el relevo

La referencia verificada es `main`, commit `5ee4b1d`, publicado y revisado. Confirmar si existe una versión posterior.

HOCG-006B está completada con Deck Log EN y simplificación opcional, priorizando copias propias equivalentes. HOCG-010 está completada con accesos claros y Deck Log como entrada predeterminada.

HOCG-011 está completada. A publicó los críticos de 396 cartas 2nd y 460 apariciones de artes. B publicó la ficha compartida con habilidades, artes y críticos separados y el término obligatorio «Baton Pass». Consultar docs/revisiones/HOCG-011-revision-final.md. No repetir la publicación como diagnóstico.

Quedan observaciones sobre costes de tres reimpresiones de hBP01-067 y desbordamiento de Colección con zoom CSS global. Son candidatos a revisión independiente. Consultar el backlog vigente antes de priorizar trabajo nuevo. Sellados, tiers y mulligan, y reservas opcionales de cartas permanecen pospuestos. No reservar automáticamente las mismas copias a un solo mazo.

## Flujo de trabajo

1. Investigar el estado real y concretar problema, propuesta, alcance, coste y criterios verificables. Preparar una maqueta cuando ayude al propietario.
2. Registrar la aprobación del propietario y despachar el brief completo al ejecutor identificado.
3. Seguir la entrega y solicitar correcciones cuando las pruebas o la revisión detecten defectos del alcance aprobado.
4. Revisar código, pruebas, versión remota, publicación y flujo afectado en producción. Distinguir evidencia real de pruebas con datos simulados. Respetar AGENTS.md para escritorio, móvil y ambos temas.
5. Actualizar revisión, backlog, decisiones y coordinación. Comunicar resultado, límites y pendientes. No marcar completado lo que sigue sin validar.

## Preservación y continuidad

Hay documentos de planificación y maquetas locales sin commit. Su contenido no se transmite automáticamente por Git ni por mover chats. Verificar que el nuevo chat puede leerlos. Los commits del ejecutor han excluido esa planificación y los cambios ajenos. No borrar ni añadir indiscriminadamente el trabajo pendiente.

Usar los documentos como registro común entre Codex, Dot y Gemini. El archivo docs/briefs/CONTEXTO_DOT.md conserva un punto de pausa anterior y debe contrastarse con la revisión final de HOCG-011. No confiar en el historial de otro chat como sustituto de verificar el repositorio.
