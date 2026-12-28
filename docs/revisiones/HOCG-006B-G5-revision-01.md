# HOCG-006B G5 · Revisión de Codex Planificador · 19 de diciembre de 2026

[Brief aprobado](../briefs/HOCG-006B-G5-worker-permanente.md) · [DEC-015](../DECISIONES.md#dec-015) · [Commit](https://github.com/Berriss/myFriendlyPC/commit/06b4e51e6fcb914272b914aed96005ff8a15344d)

**Publicado. Validación autenticada añadida al final.** Verifiqué el SHA de origin/main y la coincidencia byte a byte de los cinco recursos cambiados en [Hosting](https://hololive-ocg-tracker-sb.web.app). El ejecutor publicó primero el Worker y luego Hosting. Sin cambios de Firestore, catálogo ni planes.

| Criterio | Evidencia | Estado |
| --- | --- | --- |
| G5-1 | Ocho pruebas del Worker. Repetí el límite con SQLite en memoria, sexta denegada, reinicio y vencimiento. El ejecutor verificó workerd con dos usuarios simulados. | Cumple |
| G5-2 | Versión 8d821b30-2bbd-442f-be11-b610549807c1. La primera petición con el cliente Python por defecto recibió 403 sin versión. Al identificar al cliente de revisión comprobé 204 para ambos preflight, 401 sin sesión y 403 para origen ajeno. | Cumple |
| G5-3 | Código y pruebas de sesión simulada. Invitado y anónimo excluidos, destino fijo, caché por sesión y editor Admin protegido. El editor heredado resuelve por número. | Cumple en pruebas aisladas |
| G5-4 | Revisé las cuatro ejecuciones públicas en modo invitado con 59 recursos, escritorio y móvil en ambos temas. Sin errores. El flujo con Google se simuló en local. Falta importar 3WACT en vivo, alternar simplificación y abrir en Studio sin guardar. | Parcial |
| G5-5 | Repetí 16 pruebas Rust, 32 JS, 7 Python, 8 del piloto y 8 del Worker. Todas pasaron. El ejecutor verificó 54 módulos y 39 acciones. | Cumple |
| G5-6 | Publicación y smoke públicos verificados. Los 0 ms de CPU reportados para controles públicos no representan una consulta real. Medir CPU y latencia durante la prueba autenticada, sin registrar tokens ni información personal. | Parcial |

Estado previo a la validación autenticada. [Procedimiento del Worker](../../workers/decklog-en-proxy/README.md).

## Validación autenticada · 19 de diciembre de 2026

Con sesión Google Admin en Mis Mazos de producción importé 3WACT y forcé una actualización. Ambas vistas fieles coincidieron, con 21 líneas, Kazama Iroha OSR, 50 Main y 20 Cheer. Verifiqué cinco copias S, cinco P y tres Friendly PC C. Abrí Studio en modo fiel sin guardar. G5-4 confirmado en la sesión disponible. La matriz de cuatro pantallas y temas anterior usó invitado o sesión simulada.

G5-6 cumplido. Wrangler registró en la versión 8d821b30 dos POST HTTP 200, con 4 y 2 ms de CPU y 1582 y 903 ms de duración respectivamente. Cada preflight y control de cuota 204 registró 0 ms de CPU. Muestra limitada a dos consultas, sin extrapolar percentiles. [Límite Free](https://developers.cloudflare.com/workers/platform/limits/).

**Hallazgo G3/G4.** Simplificar mantuvo las seis líneas S/P. Normal PC tiene varias artes base. En otras cinco aparece literalmente `sole_en_base_printing_for_card_number`. Para Sub PC 570 el índice indica base 19 y productos 646608 y 718896 sin ID único. Revisar equivalencias verificadas en el catálogo activo y traducir el motivo. No elegir automáticamente artes dudosas. Desactivar restauró la vista fiel. Pendiente comprobar una sustitución efectiva en producción y completar la matriz autenticada.

## Cierre de infraestructura · 19 de diciembre de 2026

El propietario acepta la infraestructura de G5 según [DEC-016](../DECISIONES.md#dec-016). Las limitaciones de la muestra quedan registradas. El seguimiento funcional de simplificación y la matriz autenticada pasan a [G6](../briefs/HOCG-006B-G6-simplificacion.md).
