# HOCG-006B · Informe y Documentación de G1 · Índice Auxiliar EN

- **Fecha:** 2026-12-18
- **Base Git:** `006c90e` (`main`)
- **Alcance:** Exclusivamente Brief **G1** ([`HOCG-006B-G1-indice.md`](../briefs/HOCG-006B-G1-indice.md))
- **Generador:** [`scripts/build_decklog_en_index.py`](../../scripts/build_decklog_en_index.py)
- **Pruebas sintéticas y de contrato:** [`tests/test_decklog_en_index.py`](../../tests/test_decklog_en_index.py), [`tests/decklog-index-contract.test.mjs`](../../tests/decklog-index-contract.test.mjs)

---

## 1. Fuentes, Procedencia y Condiciones de Redistribución

| Insumo | Origen / Versión | SHA-256 verificado |
| --- | --- | --- |
| Modelo Qrimpuff | `Qrimpuff/hocg-fan-sim-assets` · commit `ef28b1ac80953f3131756b2e94b01afd45621ac8` ([`model/src/lib.rs#L604-L645`](https://github.com/Qrimpuff/hocg-fan-sim-assets/blob/ef28b1ac80953f3131756b2e94b01afd45621ac8/model/src/lib.rs#L604-L645)) | `2ace17a63b15c433a7a326e82ed96fcf7909aabcd4dcbff4763e17737295b0c4` |
| Licencia código Qrimpuff | [`LICENSE`](https://github.com/Qrimpuff/hocg-fan-sim-assets/blob/ef28b1ac80953f3131756b2e94b01afd45621ac8/LICENSE) (MIT License, *Copyright (c) 2025 hocg-fan-sim-assets Contributors*) | `d914d368b2ed2d52f961c4d8ccb568267f2ee2dba43ab0eb902bda38a35c108f` |
| Cartas (`hocg_cards.json`) | `https://qrimpuff.github.io/hocg-fan-sim-assets/hocg_cards.json` | `1352ee221769980a4695af8ceb60913247cbcd12ab897263f210cbb4a4c6a1e7` |
| Productos (`hocg_products.json`) | `https://qrimpuff.github.io/hocg-fan-sim-assets/hocg_products.json` | `620e2573968623bd1a89bfdabfc88a029c19315240b507797950e55a74611310` |
| Proyección catálogo local | `resources/cards_cleaned.json` (`2.367` registros: `2.304` cartas + `63` sellados) | `43cd1cdf6f5b9b690fe80a3b0295e6dac03e9a78e3d534c21074028a18aea773` |

### Atribución y límite de redistribución
- El código de `Qrimpuff/hocg-fan-sim-assets` se distribuye bajo **MIT License**.
- Las tablas de datos en `hocg_cards.json` y `hocg_products.json` consolidan información proveniente de terceros (Bushiroad Deck Log / sitio oficial, hoja de traducción de `@ogbajoj`, `holoDelta`, `holoBuri`, `Yuyu-tei` y `TCGplayer`).
- Mientras no se confirmen los términos de redistribución de los datos derivados, **el índice real generado con datos de Qrimpuff NO se commitea en Git ni se sube a Firebase Hosting**. El repositorio incluye únicamente el generador, pruebas sintéticas, documentación e informe de cobertura.
- Además, el esquema excluye por diseño URLs/archivos de imagen, textos/efectos de cartas, precios y datos privados de usuarios (`assert_no_forbidden_keys`).

---

## 2. Instrucciones de Ejecución (Obtención Separada de la Generación)

### Paso A — Obtener fuentes externas por separado (solo cuando se desee regenerar localmente)
Descargar los insumos fuera del árbol versionado (por ejemplo, dentro de una carpeta local de trabajo como `resources/.holoarchive_work/decklog_g1/` o una ruta privada de compilación):

```bash
mkdir -p resources/.holoarchive_work/decklog_g1
curl -fsSL https://qrimpuff.github.io/hocg-fan-sim-assets/hocg_cards.json -o resources/.holoarchive_work/decklog_g1/hocg_cards.json
curl -fsSL https://qrimpuff.github.io/hocg-fan-sim-assets/hocg_products.json -o resources/.holoarchive_work/decklog_g1/hocg_products.json
sha256sum resources/.holoarchive_work/decklog_g1/hocg_cards.json resources/.holoarchive_work/decklog_g1/hocg_products.json
```

### Paso B — Generar el índice determinista en modo 100% offline

```bash
python3 scripts/build_decklog_en_index.py \
  --cards resources/.holoarchive_work/decklog_g1/hocg_cards.json \
  --products resources/.holoarchive_work/decklog_g1/hocg_products.json \
  --catalog resources/cards_cleaned.json \
  --output resources/.holoarchive_work/decklog_g1/decklog_en_index.json \
  --report resources/.holoarchive_work/decklog_g1/coverage_report.md
```

El script no realiza llamadas de red, no depende de `/tmp` ni de estado previo en disco, no incluye marcas temporales variables en el JSON y produce exactamente el mismo SHA-256 ante los mismos insumos.

---

## 3. Reglas de Normalización, Cruce e Incertidumbre

### Tabla explícita de normalización de códigos de set (`CATALOG_EDITION_TO_EXPANSION`)

| Código Catálogo | Código Canónico | Código Catálogo | Código Canónico | Código Catálogo | Código Canónico |
| --- | --- | --- | --- | --- | --- |
| `BP01E` | `hBP01` | `S01E` | `hYS01` | `SD14E` | `hSD14` |
| `BP02E` | `hBP02` | `SD01E` | `hSD01` | `SD15E` | `hSD15` |
| `HBP03E` | `hBP03` | `SD02E` | `hSD02` | `SD16E` | `hSD16` |
| `HBP04E` | `hBP04` | `SD03E` | `hSD03` | `SD17E` | `hSD17` |
| `HBP05E` | `hBP05` | `SD04E` | `hSD04` | `SD18E` | `hSD18` |
| `HBP06E` | `hBP06` | `SD05E` | `hSD05` | `SD19E` | `hSD19` |
| `hBP07e` | `hBP07` | `SD06E` | `hSD06` | `hOCGP` | `hPR` |
| `hBP08e` | `hBP08` | `SD07E` | `hSD07` | — | — |
| `HEB01` | `hEB01` | `SD012E` | `hSD12` | — | — |
| — | — | `SD013E` | `hSD13` | — | — |

Si aparece una abreviatura desconocida en catálogo o un código desconocido en `products.en` de la fuente, se registra explícitamente en `diagnostics.unknownCatalogEditions` / `diagnostics.unknownSourceEditions` sin forzar coincidencias.

### Verificación de grupo de arte idéntico e impresión base
1. **Grupo de arte idéntico (`art`):**
   - `art.ref` conserva únicamente la ruta textual de Deck Log (`img_path.en`, sin dominio ni binario de imagen) para contraste directo con `line.img` del contrato del Worker.
   - `art.qrimpuffSimilarityIndex` registra el índice de similitud visual de Qrimpuff, pero `art.artGroupVerified` permanece en **`false`** porque la similitud visual heurística o un `tcgplayer_product_ids` sugerido por terceros **no prueban por sí solos** equivalencia bajo [DEC-011](../DECISIONES.md#dec-011).
   - Para confirmar equivalencia de intercambio fiel entre ediciones, G2 debe comprobar igualdad de `cardNumber`, `rarity` y edición perteneciente a `possibleEditions` (o verificación visual directa cuando son impresiones con distinto `manageId`).
2. **Impresión base (`basePrinting`, para G3 «Simplificar rarezas»):**
   - Rarezas base reconocidas: `C`, `U`, `R`, `RR`, `OC`, `OSR`.
   - Rarezas paralelas/promo: `S`, `SR`, `UR`, `OUR`, `SEC`, `SY`, `HR`, `P`.
   - Si la entrada ya es base → `status: "already_base"`, `verified: true`.
   - Si existe exactamente **una** impresión EN base para ese `cardNumber` y resuelve a un único `productId` → `status: "unique_base_for_card_number"`, `verified: true`.
   - Si existen múltiples artes base para el mismo `cardNumber` (caso real de `hBP05-074`, con `1231 C` en `hBP05`, `1702 C` en `hSD12/hSD13` y `1834 C` en `hEB01`) y el `similarity_index` apunta a una sola → `status: "same_sim_base_unverified"`, `verified: false`, preservando la incertidumbre hasta contar con verificación visual/de arte confirmada.
   - Si hay varias candidatas base ambiguas o ninguna → `ambiguous_multiple_base` o `none_in_source` con `verified: false`.

---

## 4. Resultados de Cobertura y Contraste con las 63 Excepciones Históricas

Al ejecutar el generador con los archivos locales verificados (`hocg_cards.json`, `hocg_products.json` y `resources/cards_cleaned.json`):

- **SHA-256 determinista del índice generado (validado idéntico en 2 ejecuciones):** `5eba51057ad079cd8ed2af44e1d5eaaf92e9dcf8f5fead0528ece1dbc5eba38b`
- **Tamaño (2.282 claves EN):**
  - JSON legible (`indent=2`): **3.430.939 bytes** (**120.136 bytes** gzip nivel 9)
  - JSON compacto (`--compact`): **2.321.788 bytes** (**110.740 bytes** gzip nivel 9)
  - *Nota sobre variación de tamaño:* La prueba preliminar citada en la investigación (~88 KB / ~17 KB gzip) incluía únicamente el subconjunto mínimo de 2.219 coincidencias simples sin metadatos de arte, base printing, candidatos multi-edición, diagnósticos ni índice `byManageId`. Este índice completo conserva todas las excepciones y trazabilidad para G2 y G3 en ~108 KiB comprimido.

| Clasificación | Catálogo Web (ref. histórica) | Catálogo Local (`resources/cards_cleaned.json`) | Motivo de variación / nota |
| --- | ---: | ---: | --- |
| `unique_edition` | 2.077 | **2.077** | Coincidencia exacta |
| `unique_promo_group` | 142 | **141** | En local falta el producto `737919` (`hBP07-100 P`, `manage_id=2283`) |
| `multi_edition` | 41 | **41** | Coincidencia exacta; en local `1702 C` resuelve `707388` (`hSD12`) y `707411` (`hSD13`), mientras en Web faltaba `707411` |
| `multi_product_same_edition` | 14 | **14** | 7 pares de promos `hPR` con dos productos bajo el mismo `(número, P, hPR)` |
| `discrepancy` | 8 | **8** | Exactamente los 8 casos históricos (`6` discrepancias de rareza `C/U != P` y `2` de edición `hBP03/hBP04 != hPR`) |
| `missing_product` | 0 | **1** | `8:en:hBP07-100:2283` (propuesto `737919` ausente en el catálogo local) |
| `collision` | 0 | **0** | Sin colisiones de `compositeKey` ni de `manageId` en EN |
| **Total claves EN** | **2.282** | **2.282** | Denominador idéntico; `1.195` ilustraciones solo-JP y `3.318` IDs `jp` excluidos limpiamente |

---

## 5. Contrato Consumible por G2 (`HOCG-006B-G2-impresiones.md`) y Ejemplo Mínimo

Desde el contrato de [`normalizeRecipe`](../../pilots/decklog-worker/normalize.mjs) (`{ title, code, region: "en", gameTitleId: 8, lines: [{ zone, cardNumber, quantity, manage_id, rare, img }] }`), cada línea construye la clave compuesta:

```js
const compositeKey = `${recipe.gameTitleId}:${recipe.region}:${line.cardNumber}:${line.manage_id}`;
```

### Ejemplo mínimo de índice (ilustración de contrato)

```json
{
  "schema": "hocg-decklog-en-index",
  "schemaVersion": "1.0.0",
  "gameTitleId": 8,
  "region": "en",
  "entries": {
    "8:en:hBP05-074:1231": {
      "compositeKey": "8:en:hBP05-074:1231",
      "key": { "game": "hololive_ocg", "gameTitleId": 8, "region": "en", "cardNumber": "hBP05-074", "manageId": "1231" },
      "rarity": "C",
      "art": { "ref": "hBP05/EN_hBP05-074_C.webp", "artGroupKey": "hBP05-074#sim:1", "artGroupVerified": false },
      "possibleEditions": ["hBP05"],
      "editionsWithCatalogProduct": ["hBP05"],
      "editionsWithoutCatalogProduct": [],
      "candidateProducts": [{ "productId": 690108, "editionCode": "hBP05", "catalogEditionAbbr": "HBP05E", "rarity": "C", "proposedBySource": true }],
      "resolvedProductId": 690108,
      "classification": "unique_edition",
      "classificationReason": "verified_unique_edition_match",
      "basePrinting": { "status": "already_base", "verified": true }
    },
    "8:en:hBP05-074:1702": {
      "compositeKey": "8:en:hBP05-074:1702",
      "key": { "game": "hololive_ocg", "gameTitleId": 8, "region": "en", "cardNumber": "hBP05-074", "manageId": "1702" },
      "rarity": "C",
      "art": { "ref": "hSD12/EN_hBP05-074_C_02.webp", "artGroupKey": "hBP05-074#sim:3", "artGroupVerified": false },
      "possibleEditions": ["hSD12", "hSD13"],
      "editionsWithCatalogProduct": ["hSD12", "hSD13"],
      "editionsWithoutCatalogProduct": [],
      "candidateProducts": [
        { "productId": 707388, "editionCode": "hSD12", "catalogEditionAbbr": "SD012E", "rarity": "C", "proposedBySource": true },
        { "productId": 707411, "editionCode": "hSD13", "catalogEditionAbbr": "SD013E", "rarity": "C", "proposedBySource": false }
      ],
      "resolvedProductId": null,
      "classification": "multi_edition",
      "classificationReason": "same_printing_spans_multiple_en_editions",
      "basePrinting": { "status": "already_base", "verified": true }
    }
  }
}
```
