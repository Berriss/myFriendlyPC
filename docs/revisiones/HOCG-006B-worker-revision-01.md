# HOCG-006B · Revisión 01 del piloto de Cloudflare Workers

**18 de diciembre de 2026 · Codex Planificador** · [Brief v1.1](../briefs/HOCG-006B-worker-deck-log.md) · [DEC-012](../DECISIONES.md#dec-012) · [DEC-013](../DECISIONES.md#dec-013). [Entrega 006c90e](https://github.com/Berriss/myFriendlyPC/commit/006c90ea0d2efefe601e920e5046d8cfca6ffcc3) sobre `97027ad`.

**Piloto aceptado · 6/6 criterios.** Desde Cloudflare se recuperó la receta pública con sus impresiones originales. La salida local y la remota coinciden byte por byte. Se retiró el servicio de prueba. HOCG-006B continúa abierta para la integración.

## Control de impresiones

Comparé la salida normalizada por el ejecutor con la [referencia de Deck Log](../investigaciones/HOCG-006B-impresiones-deck-log.md#recetas-de-control) obtenida antes de implementar el piloto. Para cada línea ordené los campos zona, número, identificador como texto, rareza, referencia de imagen y cantidad. Ordené las filas y calculé SHA-256 del JSON compacto. La huella de referencia es `d69c4e47afe0eca9991bb5d8688f4024846784b2e73c26b6216cf7e28c8ac87c`. El control compara todas las versiones de las cartas sin descargar imágenes.

La receta pública [3WACT](https://decklog-en.bushiroad.com/view/3WACT) contiene la Oshi hBP06-003, 50 Main y 20 Green Cheer. En Main hay 17 C, 13 U, 6 RR, 4 R, 5 S y 5 P. Entre las P se conservan tres Sub PC con identificador 570. Las tres Friendly PC de la receta son C con identificador 1231.

## Comprobaciones

| Criterio | Evidencia | Resultado |
| --- | --- | --- |
| CA-01 | Repetí la carga con el código y el enlace EN y una respuesta simulada a partir del control. Ambos devolvieron las mismas líneas. JP, la ruta internacional japonesa, un dominio ajeno, una ruta inválida y un código distinto se rechazaron antes de consultar. | Cumple |
| CA-02 | El primer intento local recibió HTTP 403. Con el formato de formulario del importador local y el cliente identificado, el ejecutor obtuvo HTTP 200 en el motor local de Workers. Contrasté la salida real y coincidieron las 21 líneas y las 71 copias. | Cumple |
| CA-03 | En una variante sintética repartí las tres Friendly PC entre los identificadores 1231 C, 1702 C y 1354 S. Se mantuvieron como tres líneas con sus respectivas referencias de imagen. El Worker conserva la información para resolver equivalencias posteriormente. | Cumple |
| CA-04 | Probé campos de impresión ausentes y cantidades inválidas. Las pruebas del piloto también cubren juego ajeno, entrada y respuesta excesivas, contenido vacío, caída del proveedor, redirección y espera agotada. | Cumple |
| CA-05 | Revisé los módulos y simulé el preflight, el origen incorrecto, la falta de autorización y el plazo ausente o vencido. Cero consultas a Bushiroad en esos casos. El piloto carece de acceso a Firebase y no utiliza la base local. | Cumple |
| CA-06 | Revisé el registro de la prueba de humo remota y comparé la salida real con la referencia y el motor local. Versión comprobada, una consulta HTTP 200 a Bushiroad y coincidencia de las 21 líneas. Wrangler confirmó la eliminación y el GET posterior devolvió 404 sin versión. | Cumple |

## Mediciones y retirada

| Entorno · una ejecución final de 3WACT | Consultas a Bushiroad | Tiempo al origen | Tiempo total del POST | Bytes recibidos / normalizados |
| --- | ---: | ---: | ---: | ---: |
| Motor local | 1 | 756 ms | 764 ms | 9.992 / 2.552 |
| Red de Cloudflare | 1 | 1.142 ms | 1.319 ms | 9.992 / 2.552 |

La [prueba de humo](../../pilots/decklog-worker/smoke.mjs) verificó el preflight y seis rechazos con cero consultas externas antes del POST válido. En remoto, el [auxiliar de despliegue](../../pilots/decklog-worker/temporary.py) esperó la disponibilidad de la versión `cf85ae52-19e8-4a46-8177-3d01e0181e37` mediante GET, primero 404 y después 405 con el identificador esperado. La prueba confirmó la versión también en el preflight. La clave de acceso tenía una vigencia máxima de cinco minutos. El ejecutor eliminó el Worker y dejó sin reclamar la [cuenta temporal](https://developers.cloudflare.com/workers/platform/claim-deployments/). La caducidad de la cuenta queda a cargo del proveedor.

Confirmé el SHA completo `006c90ea0d2efefe601e920e5046d8cfca6ffcc3` mediante `git ls-remote origin refs/heads/main`. Los diez archivos del commit pertenecen al [piloto](../../pilots/decklog-worker/README.md). Repetí las ocho pruebas del piloto, 15 de Rust y 11 de JavaScript de la aplicación. Pasaron todas, además de la validación sintáctica y `git diff --check`. Sin cambios de interfaz, reglas, catálogo, datos ni despliegue en Firebase. Por ese motivo no se repitió la matriz visual de Hosting.

## Límites

La duración de una petición incluye espera de red. No permite concluir el consumo de CPU por invocación. El piloto solo acepta un control EN. La integración web, la identificación de productos TCGplayer, la simplificación de rarezas, la cobertura JP y el guardado quedan fuera de esta entrega.

**Siguiente paso recomendado.** Validar el cruce de impresiones con el catálogo activo en memoria, usando la receta de referencia y casos sintéticos. Probar la distinción de artes, S y P, la equivalencia confirmada entre ediciones, las cartas ausentes y la reversibilidad de «Simplificar rarezas». Antes de abrir la consulta a jugadores, confirmar condiciones de uso, verificar identidad y cuotas, medir CPU y acordar la infraestructura permanente.
