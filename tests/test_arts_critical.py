import copy
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))

import arts_critical as critical
import audit_arts as audit
import sync_tcgcsv_to_firestore as sync


def official(icon):
    return ('<p class="number">Card Number: <span>hBP01-037</span></p>'
            '<div class="sp arts"><p>Arts</p><p><span>'
            '<img src="/texticon/arts_green.png" />Test　70+' + icon +
            '</span>If a tool is attached, this Arts gets +50.</p></div>')


class TestEvidence(unittest.TestCase):
    def test_bonus_must_be_in_attack_header(self):
        icon = '<span class="tokkou"><img src="/texticon/tokkou_50_white.png" /></span>'
        self.assertEqual(audit.parse_page(official(icon), 'hBP01-037'),
                         [('G', 'Test', '70+', ['white', 50])])
        self.assertIsNone(audit.parse_page(icon + official(''), 'hBP01-037')[0][-1])
        for page in [official(icon.replace('50_white', 'bad')), official(icon + icon),
                     official(icon).replace('037', '038'), '']:
            with self.assertRaises(ValueError):
                audit.parse_page(page, 'hBP01-037')

    def test_disagreement_between_prints_is_not_absence(self):
        pages = {str(i): {'number': 'X', 'resolvedProductId': 1, 'arts': [('G', 'Test', '70+', bonus)]}
                 for i, bonus in enumerate([['white', 50], None])}
        rows = {1: dict(cardNumber='X', arts1='[G] Test (70+)')}
        ref = {'X': {'arts': [{'cheers': ['green'], 'name': {'en': 'Test'}, 'power': '70+'}]}}
        rules, _, pending = audit.build_rules(rows, ref, pages)
        self.assertFalse(rules)
        self.assertEqual(pending[0]['error'], 'printing conflict')
        pages.pop('0')
        rules, _, pending = audit.build_rules(rows, ref, pages)
        self.assertFalse(pending)
        self.assertIsNone(rules['X']['1']['bonus'])


class TestCritical(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads(critical.RESOURCE.read_bytes())
        cls.cards = json.loads((ROOT / 'resources/cards_cleaned.json').read_bytes())

    def test_inactive_manifest_is_a_noop(self):
        cards = copy.deepcopy(self.cards)
        with patch.object(critical, 'RESOURCE') as source:
            source.read_bytes.return_value = json.dumps(dict(self.manifest, approved=False))
            critical.apply_verified(cards)
        self.assertEqual(cards, self.cards)

    def test_controls_and_preserved_effect(self):
        cards = copy.deepcopy(self.cards)
        critical.apply_verified(cards, self.manifest)
        for mid, number, color in [('66', 'hBP01-037', 'white'), ('1166', 'hBP05-027', 'blue'),
                                   ('694', 'hSD06-007', 'blue'), ('841', 'hSD06-007', 'blue')]:
            rule = self.manifest['rules'][number]['1']
            self.assertIn(mid, rule['ids'])
            self.assertEqual(rule['bonus'], dict(color=color, amount=50))
            for c in cards:
                if c['cardNumber'] != number:
                    continue
                marker = '[' + audit.COLORS[color] + '+50]'
                self.assertEqual(c['arts1'].count(marker), 1)
                self.assertEqual(c['effectText'].count(marker), 1)
                if mid == '66':
                    self.assertIn('If a tool is attached to this holomem, this Arts gets +50.', c['arts1'])
                if number == 'hSD06-007':
                    self.assertNotIn('[G+50]', c['effectText'])

    def test_visual_exceptions_are_bound_to_exact_images(self):
        for mid, pid, color in [('486', 657738, 'white'), ('487', 657739, 'green')]:
            evidence = self.manifest['visualEvidence'][mid]
            self.assertEqual(evidence['method'], 'visual_ai')
            self.assertEqual(evidence['imageSha256'], audit.VISUAL[mid][1])
            with self.assertRaises(ValueError):
                audit.visual_evidence(mid, evidence['number'], 'hBP02/EN_' + evidence['number'] + '_SR.png',
                                      Path(__file__))
            row = next(c.copy() for c in self.cards if c['productId'] == pid)
            critical.apply_verified([row], self.manifest)
            for pos in ('1', '2'):
                self.assertEqual(row['artsCritical'][pos], dict(color=color, amount=50))

    def test_starters_and_second_art(self):
        cards = copy.deepcopy(self.cards)
        critical.apply_verified(cards, self.manifest)
        for i, color in enumerate(['red', 'blue', 'yellow', 'purple', 'green', 'white'], 14):
            starter = next(c for c in cards if c['cardNumber'] == f'hSD{i}-009')
            self.assertEqual(starter['artsCritical']['1'], dict(color=color, amount=30))
        for c in cards:
            if c['productId'] in (718736, 718737, 718738):
                self.assertTrue(c['arts1'].startswith('[RR]'))
                self.assertTrue(c['arts2'].startswith('[RRR]'))
                for i in ('1', '2'):
                    self.assertEqual(c['artsCritical'][i], dict(color='green', amount=50))
                    self.assertEqual(c['arts'+i].count('[G+50]'), 1)

    def test_summer_cost_scope_and_static_parity(self):
        targets = {718736, 718737, 718738}
        prior = copy.deepcopy(self.manifest)
        for rule in prior['rules']['hBP01-067'].values():
            rule.pop('productHeaders')
        before = copy.deepcopy(self.cards)
        critical.apply_verified(before, prior)
        after = copy.deepcopy(before)
        critical.apply_verified(after, self.manifest)
        self.assertEqual({a['productId'] for a, b in zip(before, after) if a != b}, targets)
        for old, new in zip(before, after):
            if old['productId'] not in targets:
                continue
            expected = copy.deepcopy(old)
            expected['arts1'] = old['arts1'].replace('[NN]', '[RR]', 1)
            expected['arts2'] = old['arts2'].replace('[NNN]', '[RRR]', 1)
            expected['effectText'] = old['effectText'].replace(
                'Arts 1: ' + old['arts1'], 'Arts 1: ' + expected['arts1'], 1).replace(
                'Arts 2: ' + old['arts2'], 'Arts 2: ' + expected['arts2'], 1)
            self.assertEqual(new, expected)
        raw = copy.deepcopy(self.cards)
        critical.apply_verified(raw, self.manifest)
        self.assertEqual(after, raw)
        critical.apply_verified(after, self.manifest)
        self.assertEqual(after, raw)
        static = json.loads((ROOT / 'static/data/cards_cleaned.json').read_bytes())
        self.assertEqual({c['productId']: c for c in raw if c['productId'] in targets},
                         {c['productId']: c for c in static if c['productId'] in targets})

    def test_exact_scope_and_repeatability(self):
        cards = copy.deepcopy(self.cards)
        critical.apply_verified(cards, self.manifest)
        first = copy.deepcopy(cards)
        critical.apply_verified(cards, self.manifest)
        self.assertEqual(cards, first)
        for a, b in zip(self.cards, cards):
            changed = {k for k in a.keys() | b.keys() if a.get(k) != b.get(k)}
            self.assertFalse(changed - {'arts1','arts2','effectText','artsCritical'})
            if changed:
                self.assertEqual(a['bloomLevel'], '2nd')
        card = next(c for c in self.cards if c['cardNumber'] == 'hBP05-027')
        for altered in [dict(card, arts1='New'), dict(card, productId=-1), dict(card, effectText='Other')]:
            before = altered.copy()
            critical.apply_verified([altered], self.manifest)
            self.assertEqual(before, altered)

    def test_scope_before_any_daily_or_local_write(self):
        live = '{"737919":[]}'
        with self.assertRaises(RuntimeError):
            sync.verify_product_scope(live, '{"707383":[]}', False)
        with self.assertRaises(RuntimeError):
            sync.verify_product_scope(live, '{"737919":[],"707383":[]}', True)
        sync.verify_product_scope(live, live, True)
        sync.verify_product_scope(live, '{"737919":[],"999999":[]}', False)

    def test_daily_packing_twice_without_network(self):
        # Pure payload construction, never call main, fetch_all or push_to_firestore.
        with patch.object(sync.tcgcsv, 'apply_verified', lambda cards: None):
            before = sync.build_sync_payloads()
        with patch.object(sync.tcgcsv, 'apply_verified', lambda cards: critical.apply_verified(cards, self.manifest)):
            first = sync.build_sync_payloads()
            self.assertEqual(first, sync.build_sync_payloads())
        self.assertEqual(first['prices_json'], before['prices_json'])
        self.assertEqual(first['edition_ids'], before['edition_ids'])
        self.assertTrue(any('artsCritical' in e['cardsJson'] for e in first['editions_docs']))
