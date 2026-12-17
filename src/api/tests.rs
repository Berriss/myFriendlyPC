use super::*;

#[tokio::test]
async fn purchase_price_can_be_cleared_or_omitted_without_losing_collection_data() {
    let tmp = tempfile::tempdir().unwrap();
    let db = Database::open(tmp.path().join("collection.db")).unwrap();
    crate::db::init_schema(&db).unwrap();
    db.execute_batch(
        "INSERT INTO editions (group_id, name) VALUES (1, 'Test');
         INSERT INTO cards (product_id, group_id, edition_name, name, clean_name, market_price)
         VALUES (1, 1, 'Test', 'Card', 'Card', 9.0);",
    )
    .unwrap();
    let state = AppState {
        db,
        resources_dir: tmp.path().to_owned(),
        shutdown_notify: Arc::new(Notify::new()),
    };

    let seed = r#"{"quantity":2,"purchasePrice":7.5,"notes":"Test","language":"JP",
                   "condition":"LP","isFavorite":true,"isWishlist":false,"wishlistTargetQty":1}"#;
    let save = |json: &str| {
        upsert_collection(
            State(state.clone()),
            Path(1),
            Json(serde_json::from_str(json).unwrap()),
        )
    };

    for (payload, price, wishlist, target) in [
        (
            r#"{"isWishlist":true,"wishlistTargetQty":4}"#,
            Some(7.5),
            true,
            4,
        ),
        (r#"{"purchasePrice":null}"#, None, false, 1),
        (r#"{"purchasePrice":0}"#, Some(0.0), false, 1),
        (r#"{"purchasePrice":3.25}"#, Some(3.25), false, 1),
    ] {
        let Json(initial) = save(seed).await.unwrap();
        assert_eq!(initial.purchase_price, Some(7.5));
        let Json(saved) = save(payload).await.unwrap();
        let Json(read) = get_card_detail(State(state.clone()), Path(1))
            .await
            .unwrap();
        for card in [saved, read] {
            assert_eq!(card.purchase_price, price, "{payload}");
            assert_eq!(card.total_owned, 2);
            assert_eq!(card.notes, "Test");
            assert_eq!(card.language, "JP");
            assert_eq!(card.condition, "LP");
            assert!(card.is_favorite);
            assert_eq!(card.is_wishlist, wishlist);
            assert_eq!(card.wishlist_target_qty, target);
        }
        let kpis = compute_kpis(&state.db).unwrap();
        assert_eq!(kpis.collection_market_value_usd, 18.0);
        assert_eq!(
            kpis.collection_cost_basis_usd,
            2.0 * price.unwrap_or_default()
        );
        if price.is_none() {
            let Json(cleared) = save(payload).await.unwrap();
            assert_eq!(cleared.purchase_price, None);
            let Json(updated) = save(r#"{"isWishlist":true}"#).await.unwrap();
            assert_eq!(updated.purchase_price, None);
        }
    }
}

#[test]
fn purchase_price_rejects_non_numeric_values() {
    for payload in [r#"{"purchasePrice":"7.5"}"#, r#"{"purchasePrice":false}"#] {
        assert!(serde_json::from_str::<UpsertCollectionRequest>(payload).is_err());
    }
}
