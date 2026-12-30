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

#[tokio::test]
async fn gallery_counts_printings_per_deck_and_keeps_unknown_numbers() {
    let tmp = tempfile::tempdir().unwrap();
    let db = Database::open(tmp.path().join("gallery.db")).unwrap();
    crate::db::init_schema(&db).unwrap();
    db.execute_batch(
        "INSERT INTO editions (group_id, name) VALUES (1, 'Test');
         INSERT INTO cards (product_id, group_id, edition_name, name, clean_name, card_number)
         VALUES (1, 1, 'Test', 'A', 'A', 'hBP01-030'),
                (2, 1, 'Test', 'B', 'B', 'hBP01-030'),
                (3, 1, 'Test', 'C', 'C', '');",
    )
    .unwrap();
    let state = AppState {
        db,
        resources_dir: tmp.path().to_owned(),
        shutdown_notify: Arc::new(Notify::new()),
    };
    for ids in [vec![1, 2, 3], vec![1]] {
        let cards: Vec<_> = ids
            .into_iter()
            .map(|product_id| crate::models::DeckCardInput {
                product_id,
                quantity: 1,
                zone: "main".into(),
            })
            .collect();
        let request = SaveDeckRequest {
            name: format!("Test {}", cards.len()),
            oshi_product_id: None,
            description: None,
            cards: Some(cards),
        };
        let _ = create_deck(State(state.clone()), Json(request))
            .await
            .unwrap();
    }
    let Json(decks) = list_decks(State(state)).await.unwrap();
    assert_eq!(decks.len(), 2);
    for deck in decks {
        let counts = deck.card_quantities;
        match deck.main_count {
            3 => {
                assert_eq!(counts["hBP01-030"], 2);
                assert_eq!(counts[""], 1);
            }
            1 => assert_eq!(counts["hBP01-030"], 1),
            _ => panic!("Unexpected gallery count"),
        }
    }
}

#[test]
fn decklog_response_preserves_manage_id_text_and_distinct_printings() {
    let script_json = r#"{
        "code": "3WACT",
        "region": "en",
        "title": "Test Deck",
        "gameTitleId": 8,
        "oshiCardNumber": "hBP06-003",
        "cards": [
            { "cardNumber": "hBP05-074", "zone": "main", "quantity": 3 }
        ],
        "lines": [
            { "zone": "oshi", "cardNumber": "hBP06-003", "quantity": 1, "manage_id": "1449", "rare": "OSR", "img": "hBP06/EN_hBP06-003_OSR.webp" },
            { "zone": "main", "cardNumber": "hBP05-074", "quantity": 1, "manage_id": "1231", "rare": "C", "img": "hBP05/EN_hBP05-074_C.webp" },
            { "zone": "main", "cardNumber": "hBP05-074", "quantity": 1, "manage_id": "1702", "rare": "C", "img": "hSD12/EN_hBP05-074_C_02.webp" },
            { "zone": "main", "cardNumber": "hBP05-074", "quantity": 1, "manage_id": "1354", "rare": "S", "img": "hBP05/EN_hBP05-074_S.webp" }
        ]
    }"#;
    let parsed: DeckLogScriptOutput = serde_json::from_str(script_json).expect("deserialize script json");
    assert_eq!(parsed.game_title_id, Some(8));
    assert_eq!(parsed.lines.len(), 4);
    assert_eq!(parsed.lines[1].manage_id, "1231");
    assert_eq!(parsed.lines[2].manage_id, "1702");
    assert_eq!(parsed.lines[3].manage_id, "1354");

    let resp = ImportDeckLogResponse {
        code: parsed.code,
        region: parsed.region,
        title: parsed.title,
        game_title_id: parsed.game_title_id,
        oshi_card: None,
        cards: vec![],
        lines: parsed.lines,
        unresolved_codes: vec![],
    };
    let serialized = serde_json::to_value(&resp).expect("serialize response");
    assert_eq!(serialized["gameTitleId"], 8);
    assert_eq!(serialized["lines"][1]["manage_id"], "1231");
    assert_eq!(serialized["lines"][2]["cardNumber"], "hBP05-074");
    assert_eq!(serialized["lines"][3]["rare"], "S");
}

#[tokio::test]
async fn wishlist_goal_survives_manual_quantity_and_trade_reversal() {
    let tmp = tempfile::tempdir().unwrap();
    let db = Database::open(tmp.path().join("wishlist.db")).unwrap();
    crate::db::init_schema(&db).unwrap();
    db.execute_batch("INSERT INTO editions (group_id,name) VALUES (1,'Test');
        INSERT INTO cards (product_id,group_id,edition_name,name,clean_name,market_price)
        VALUES (1,1,'Test','Card','Card',9.0);").unwrap();
    let state = AppState { db: db.clone(), resources_dir: tmp.path().to_owned(), shutdown_notify: Arc::new(Notify::new()) };
    let seed = r#"{"quantity":3,"wishlistTargetQty":4,"isWishlist":true,"isFavorite":true,"notes":"keep","condition":"LP","purchasePrice":7.5}"#;
    upsert_collection(State(state.clone()), Path(1), Json(serde_json::from_str(seed).unwrap())).await.unwrap();
    for quantity in [4,5,3] {
        let Json(row) = upsert_collection(State(state.clone()), Path(1), Json(serde_json::from_value(serde_json::json!({"quantity":quantity})).unwrap())).await.unwrap();
        assert!(row.is_wishlist && row.is_favorite);
        assert_eq!(row.wishlist_target_qty, 4);
        assert_eq!(row.total_owned,quantity);
        assert_eq!(row.purchase_price,Some(7.5));
        assert_eq!(row.notes,"keep");
    }
    let item = TradeItemStored { product_id:1, quantity:1, unit_market_usd:9.0, unit_cost_usd:None, condition:"NM".into() };
    // Reversing an old trade must preserve a user's subsequent explicit removal.
    db.execute("UPDATE collection SET is_wishlist=0 WHERE product_id=1", &[]).unwrap();
    revert_trade_from_collection(&db,true,&[item],&[],&[1]).unwrap();
    let row=fetch_single_card_with_collection(&db,1).unwrap().unwrap();
    assert!(!row.is_wishlist);
    assert_eq!(row.total_owned,2);
    assert!(row.is_favorite);
    assert_eq!(row.notes,"keep");
    assert_eq!(row.purchase_price,Some(7.5));
}

#[test]
fn clear_wishlist_is_scoped_and_version_guarded() {
    let tmp = tempfile::tempdir().unwrap();
    let db = Database::open(tmp.path().join("clear.db")).unwrap();
    crate::db::init_schema(&db).unwrap();
    db.execute_batch("INSERT INTO editions (group_id,name) VALUES (1,'Test');").unwrap();
    for id in 1..=260 {
        db.execute("INSERT INTO cards (product_id,group_id,edition_name,name,clean_name) VALUES (?1,1,'Test','Card','Card')", &[SqlValue::from(id as i64)]).unwrap();
        persist_collection_state(&db,id,if id%2==0 {4} else {3},0,"LP","JP",Some(7.5),true,id<260,4,"keep").unwrap();
    }
    let snapshot=wishlist_clear_snapshot(&db).unwrap();
    assert_eq!(snapshot.len(),259);
    db.execute("UPDATE collection SET quantity_normal=5,updated_at='changed' WHERE product_id=1",&[]).unwrap();
    db.execute("UPDATE collection SET wishlist_target_qty=5,updated_at='changed' WHERE product_id=2",&[]).unwrap();
    db.execute("UPDATE collection SET is_wishlist=1,updated_at='new' WHERE product_id=260",&[]).unwrap();
    let result=apply_wishlist_clear(&db,&snapshot,false).unwrap();
    assert_eq!(result.cleared.len(),257);
    assert_eq!(result.skipped,vec![1,2]);
    assert!(result.failed.is_empty());
    let remaining=wishlist_clear_snapshot(&db).unwrap();
    assert_eq!(remaining.iter().map(|entry|entry.product_id).collect::<Vec<_>>(),vec![1,2,260]);
    assert_eq!(apply_wishlist_clear(&db,&snapshot,false).unwrap().cleared.len(),0);
    assert_eq!(db.query_map("SELECT product_id FROM collection WHERE notes='keep' AND condition='LP' AND language='JP' AND purchase_price=7.5 AND is_favorite=1",&[],|r|Ok(r.get_i64(0))).unwrap().len(),260);
    assert_eq!(apply_wishlist_clear(&db,&remaining,false).unwrap().cleared.len(),3);
    assert!(wishlist_clear_snapshot(&db).unwrap().is_empty());
}

#[test]
fn clear_completed_rechecks_stock_and_rejects_restored_versions() {
    let tmp = tempfile::tempdir().unwrap();
    let db = Database::open(tmp.path().join("completed.db")).unwrap();
    crate::db::init_schema(&db).unwrap();
    db.execute_batch("INSERT INTO editions (group_id,name) VALUES (1,'Test');").unwrap();
    for id in 1..=8 {
        db.execute("INSERT INTO cards (product_id,group_id,edition_name,name,clean_name) VALUES (?1,1,'Test','Card','Card')", &[SqlValue::from(id as i64)]).unwrap();
        persist_collection_state(&db, id, if id <= 3 { 2 } else { 0 }, 1, "LP", "JP", Some(7.5), true, id != 8, 3, "keep").unwrap();
    }
    let snapshot = wishlist_clear_snapshot(&db).unwrap();
    db.execute_batch("UPDATE collection SET quantity_normal=0 WHERE product_id=1;
        UPDATE collection SET wishlist_target_qty=4 WHERE product_id=2;
        UPDATE collection SET is_wishlist=1, quantity_normal=2 WHERE product_id=8;").unwrap();
    let result = apply_wishlist_clear(&db, &snapshot, true).unwrap();
    assert_eq!(result.cleared, vec![3]);
    assert_eq!(result.skipped, vec![1, 2, 4, 5, 6, 7]);
    let later = wishlist_clear_snapshot(&db).unwrap();
    db.execute_batch("UPDATE collection SET is_wishlist=0 WHERE product_id=8;
        UPDATE collection SET is_wishlist=1 WHERE product_id=8;").unwrap();
    assert!(apply_wishlist_clear(&db, &later, true).unwrap().cleared.is_empty());
    assert_eq!(wishlist_clear_snapshot(&db).unwrap().len(), 7);
}
