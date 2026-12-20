//! Exact header substitutions shared with the daily sanitizer. The reviewed
//! manifest is the only source of bonus values, product scope and activation.
use crate::models::CardRecord;
use serde::Deserialize;
use serde_json::Value;
use std::collections::BTreeMap;
use std::sync::LazyLock;

#[derive(Deserialize)]
struct Rule {
    products: Vec<i64>,
    headers: BTreeMap<String, String>,
    #[serde(default, rename = "productHeaders")]
    product_headers: BTreeMap<i64, BTreeMap<String, String>>,
    bonus: Value,
}

#[derive(Deserialize)]
struct Manifest {
    approved: bool,
    rules: BTreeMap<String, BTreeMap<String, Rule>>,
}

static MANIFEST: LazyLock<Manifest> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../scripts/arts_critical.json"))
        .expect("invalid EN Arts manifest")
});

fn apply(card: &mut CardRecord, manifest: &Manifest) -> Option<Value> {
    if !manifest.approved || card.bloom_level != "2nd" {
        return None;
    }
    let rules = manifest.rules.get(&card.card_number)?;
    let mut bonuses = serde_json::Map::new();
    for (position, art) in [("1", &mut card.arts1), ("2", &mut card.arts2)] {
        let Some(rule) = rules.get(position) else {
            continue;
        };
        if art.is_empty() || !rule.products.contains(&card.product_id) {
            continue;
        }
        let header = art.split('\n').next().unwrap_or_default();
        let Some(replacement) = rule
            .product_headers
            .get(&card.product_id)
            .and_then(|headers| headers.get(header))
            .or_else(|| rule.headers.get(header))
        else {
            continue;
        };
        let section = format!("Arts {position}: {art}");
        if card.effect_text.matches(&section).count() != 1 {
            continue;
        }
        if header != replacement {
            art.replace_range(..header.len(), replacement);
            card.effect_text =
                card.effect_text
                    .replacen(&section, &format!("Arts {position}: {art}"), 1);
        }
        bonuses.insert(position.into(), rule.bonus.clone());
    }
    (!bonuses.is_empty()).then_some(Value::Object(bonuses))
}

pub(crate) fn reconcile(card: &mut CardRecord) -> Option<Value> {
    apply(card, &MANIFEST)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_headers_preserve_effects_and_repeat_without_duplicate_bonuses() {
        let mut manifest: Manifest =
            serde_json::from_str(include_str!("../scripts/arts_critical.json")).unwrap();
        let mut cards: Vec<CardRecord> =
            serde_json::from_slice(&std::fs::read("resources/cards_cleaned.json").unwrap())
                .unwrap();
        manifest.approved = true;
        let mut seen = 0;
        for card in &mut cards {
            let original = serde_json::to_value(&*card).unwrap();
            let first = apply(card, &manifest);
            let updated = serde_json::to_value(&*card).unwrap();
            assert_eq!(first, apply(card, &manifest));
            assert_eq!(updated, serde_json::to_value(&*card).unwrap());
            for (key, value) in original.as_object().unwrap() {
                if !matches!(key.as_str(), "arts1" | "arts2" | "effectText") {
                    assert_eq!(&updated[key], value);
                }
            }
            if [718736, 718737, 718738].contains(&card.product_id) {
                assert!(card
                    .arts1
                    .starts_with("[RR] Guidance of the Flame (70) [G+50]"));
                assert!(card
                    .arts2
                    .starts_with("[RRR] Majestic Phoenix (80+) [G+50]"));
                assert_eq!(
                    first,
                    Some(serde_json::json!({
                        "1": {"color": "green", "amount": 50},
                        "2": {"color": "green", "amount": 50}
                    }))
                );
            } else if card.card_number == "hBP01-067" {
                assert_eq!(original, updated);
            }
            if let Some(bonuses) = first {
                for (position, _) in bonuses.as_object().unwrap() {
                    let art = &updated[format!("arts{position}")];
                    assert!(card
                        .effect_text
                        .contains(&format!("Arts {position}: {}", art.as_str().unwrap())));
                    seen += 1;
                }
            }
        }
        assert_eq!(
            seen,
            manifest
                .rules
                .values()
                .flat_map(|r| r.values())
                .map(|rule| rule.products.len())
                .sum::<usize>()
        );
        assert!(seen > 0);
    }
}
