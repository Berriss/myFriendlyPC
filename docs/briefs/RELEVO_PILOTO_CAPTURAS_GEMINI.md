# Relevo para Gemini · Importación de mazos desde capturas

**Estado al 20 de diciembre de 2026:** piloto local, sin commit, push ni despliegue. La base Git de la sesión es `539890b`; los cambios del piloto están en el árbol de trabajo de Amadeus y no en el remoto. Comprobar `HEAD` y `git status --short` al retomar. Preservar cambios locales ajenos. No guardar mazos ni tocar datos reales de prueba.

## Dónde retomar

- [Informe técnico, metodología y evidencias](../../pilots/capture-import/README.md) · [Bitácora de coordinación](../../COORDINACION_AGENTES.md#relevo-del-piloto-a-gemini) · [Reglas del proyecto](../../AGENTS.md).
- Entrada local: **Mis Mazos → Importar mazo → Captura (piloto)**. Detecta Oshi, principal y Cheer; lee cantidades en una pasada separada. Un contador permite ir a la siguiente cantidad dudosa. Enter registra el valor y mueve el foco, sin confirmar la carta.
- Comparador visual opcional: se anota una pequeña muestra de referencias en capturas distintas. Procesa recortes y huellas en memoria, sin servicios externos ni persistencia. Sugiere identidad por arte, no impresión ni cantidad. Lo dudoso queda vacío o pendiente. El borrador de Studio se abre después de la revisión, sin guardado automático.
- Las 24 imágenes de trabajo están fuera del repositorio, en `~/Documentos/repos/piloto-importacion-mazos/`. No copiar ni adjuntar los originales a otros servicios. Los datos sintéticos del piloto son un conjunto distinto de las pruebas con capturas reales.

## Resultados comprobados

| Tanda | Recorte y lectura | Identidad visual / límites |
| --- | --- | --- |
| 3 capturas originales EN/JP | 60/60 recortes; 54/57 cantidades impresas correctas, más 3 Oshi propuestas por regla. Tres lecturas dudosas de la EN pequeña se completaron a mano (2, 1 y 20). | Las primeras coincidencias por nombre/ilustración se revisaron visualmente. |
| Corrección manual | En la EN pequeña, recuperar los tres valores pasó de 151 Tab a 4 Tab y 4 Enter, excluido el tecleo de números. | Se midieron pulsaciones, no tiempo humano. Borrador parcial sin guardar verificado. |
| Comparación real inicial | Dos capturas de consulta distintas de la referencia Shion EN. | 13 controles: 4/4 coincidencias, 8/8 descartes de otra carta, 1 abstención con Blue Cheer de otro arte. |
| Tanda de 15 imágenes | 12 exportaciones evaluadas. Desarrollo EN: 98/118 → 118/118 recortes y 93/113 → 112/113 cantidades. Reserva EN: 80/81 y 76/77, sin cambios; Subaru se recuperó manualmente. Se recuperaron los 20 recortes de Koyori. | 55 controles: 22/22 aciertos con referencia y 33/33 abstenciones sin referencia. Cero falsos candidatos observados. |
| 9 imágenes JP adicionales | Seis exportaciones directas: 132/132 recortes. Desarrollo 84/86 → 86/86 cantidades; reserva 40/40 sin cambios. Se recuperó una cantidad de Watame y una de Kronii. | 30 controles evaluables: 7 aciertos, 23 abstenciones y 0 falsos candidatos; 10 no evaluables. Dos pósteres WGP y una captura incrustada no se segmentan automáticamente. |

Las cantidades impresas excluyen Oshi. Los controles seleccionados no constituyen una estimación general de precisión ni acreditan equivalencia o impresión exacta JP/EN. No sumar los recuentos de distintas rondas como si fueran pruebas independientes.

## Próximo paso propuesto

1. Conservar el piloto local y la selección manual. Priorizar nuevas exportaciones JP directas de baja resolución y EN pequeñas, de mazos distintos. Reservar ejemplos completos antes de ajustar.
2. Medir antes/después por separado: recortes, cantidades correctas/erróneas/sin lectura e identidad correcta/falso candidato/abstención/sin referencia. Mantener los pósteres y las capturas incrustadas como formato aparte; usar código Deck Log si está visible.
3. Comparar el tiempo hasta el borrador revisado frente a ingresarlo en Studio desde cero. No se ha medido ese ahorro. Cualquier implementación o publicación adicional necesita alcance acordado.
