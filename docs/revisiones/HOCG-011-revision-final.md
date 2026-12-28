# HOCG-011 · Publicación y revisión final

[DEC-020](../DECISIONES.md#dec-020) · [Brief](../briefs/HOCG-011-detalle.md) · [Web](https://hololive-ocg-tracker-sb.web.app/)

## Datos · 457df03

Comparé una lectura independiente de las 26 ediciones antes y después de publicar con el resultado esperado del manifiesto. Coincidieron los 2.349 productos. Se actualizaron 396 productos en 24 ediciones, 310 con cambios de texto. Se conservaron los productos exclusivos de cada fuente. Los 460 bonos incluyen 454 de +50 y seis de +30. Los costes discrepantes de hBP01-067 siguen pendientes de revisión independiente según el [informe inicial](HOCG-011A-revision-01.md).

## Ficha · 5ee4b1d

El primer renderizado dejó siete artes sin distintivo en hBP01-020, hBP01-031, hSD01-011 y hBP04-038. Tras la corrección comprobé el componente con las 396 cartas, los 460 distintivos y el título Gothic Doll. La ficha de One for All muestra Baton Pass · 2 y 180 contra azul antes de otros efectos. Los efectos condicionales se explican aparte.

Verifiqué el SHA remoto y los siete archivos de Hosting frente a Git. Repetí 17 pruebas Rust, 16 Python y 55 JS incluidos los Workers. Los 56 módulos son alcanzables y las 39 acciones están registradas. El ejecutor verificó Catálogo, Colección, Wishlist, Mazos y Simulador en 1440 y 393 px, ambos temas, sin errores HTTP ni de consola. Revisé las capturas de producción. Las acciones de escritura del usuario se probaron con datos simulados.

La ficha pasó al 200 % y con ventana reducida. El ejecutor reportó desbordamiento horizontal al aplicar zoom CSS global a Colección. Revisar por separado.
