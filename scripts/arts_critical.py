"""Apply reviewed, exact header substitutions. Never derive a target from card color."""
import json
from pathlib import Path

RESOURCE = Path(__file__).with_name('arts_critical.json')


def apply_verified(cards, resource=None):
    if resource is None:
        resource = json.loads(RESOURCE.read_bytes())
        if resource.get('approved') is not True:
            return
    for card in cards:
        if card.get('bloomLevel') != '2nd':
            continue
        rules = resource['rules'].get(card['cardNumber'], {})
        critical = {}
        for position, rule in rules.items():
            if card['productId'] not in rule['products']:
                continue
            field = 'arts' + position
            art = card.get(field, '')
            effect = card.get('effectText', '')
            section = f'Arts {position}: ' + art
            if not art or effect.count(section) != 1:
                continue
            header, newline, rest = art.partition('\n')
            overrides = rule.get('productHeaders', {}).get(str(card['productId']), {})
            replacement = overrides.get(header, rule['headers'].get(header))
            if replacement is None:
                continue
            updated = replacement + newline + rest
            card[field] = updated
            card['effectText'] = effect.replace(section, f'Arts {position}: ' + updated, 1)
            critical[position] = rule['bonus']
        if critical:
            card['artsCritical'] = critical
