"""Read-only EN audit. Use a fresh private directory outside the checkout.

python3 -B scripts/audit_arts.py CACHE REFERENCE.json --fetch
Omit --fetch to reproduce offline. Retain the original input files and cache.
REFERENCE.json is Qrimpuff hocg_cards.json. The index supplies printing IDs.
candidate.json is inactive. Never deploy the cache or the report. Review unknown
rows and reversal.json before any approval. No Admin credentials are needed.
"""
import argparse
import hashlib
import json
import re
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / 'static/data/decklog_en_index.json'
OFFICIAL = 'https://en.hololive-official-cardgame.com/cardlist/'
CLOUD = 'https://firestore.googleapis.com/v1/projects/hololive-ocg-tracker-sb/databases/(default)/documents/editions?pageSize=100'


def entries():
    cards = json.loads((ROOT / 'static/data/cards_cleaned.json').read_bytes())
    numbers = {c['cardNumber'] for c in cards if c.get('bloomLevel') == '2nd'}
    return [e for e in json.loads(INDEX.read_bytes())['entries'].values()
            if e['key']['cardNumber'] in numbers]


def url(entry):
    expansion = entry['art']['ref'].split('/')[0]
    return f"{OFFICIAL}?expansion={expansion}&id={entry['key']['manageId']}&view=text"


def download(cache):
    cache.mkdir(parents=True, exist_ok=True)
    from urllib.robotparser import RobotFileParser
    policy = RobotFileParser('https://en.hololive-official-cardgame.com/robots.txt')
    policy.read()
    agent = 'HololiveOCGTracker'
    delay = max(1, policy.crawl_delay(agent) or 0)
    for entry in entries():
        if not policy.can_fetch(agent, url(entry)):
            raise ValueError('Excluded by robots.txt')
        target = cache / (entry['key']['manageId'] + '.html')
        if target.exists():
            continue
        time.sleep(delay)
        request = urllib.request.Request(url(entry), headers={'User-Agent': 'HololiveOCGTracker/1.0 (EN catalog verification)'})
        with urllib.request.urlopen(request, timeout=25) as response:
            if not response.url.startswith(OFFICIAL):
                raise ValueError('Unexpected destination')
            data = response.read()
        target.write_bytes(data)


def cloud_snapshot(cache, fetch=False):
    from urllib.parse import quote
    page = 0
    token = ''
    documents = []
    while True:
        path = cache / ('cloud.json' if not page else f'cloud-{page}.json')
        if not path.exists() and fetch:
            endpoint = CLOUD + ('&pageToken=' + quote(token, safe='') if token else '')
            with urllib.request.urlopen(endpoint, timeout=30) as res:
                path.write_bytes(res.read())
        body = json.loads(path.read_bytes())
        documents.extend(body['documents'])
        token = body.get('nextPageToken')
        if not token:
            break
        page += 1
    if len({d['name'] for d in documents}) != len(documents):
        raise ValueError('Duplicate editions')
    return documents


COLORS = dict(white='W', green='G', red='R', blue='B', purple='P', yellow='Y')
COSTS = {**COLORS, 'null': 'N', 'colorless': 'N'}
HEADER = re.compile(r'^\[?([WGRBPYN]+)\]? (.+?)\s*\((\d+\+?)\)( \[([WGRBPY])\+(\d+)\])?(?= |$)')
# Human-reviewed English typography differences, scoped to a single number/position.
ALIASES = {
    ('hBP03-056', 2): {'breakyourxxx', 'breakyour'},
    ('hBP06-045', 2): {'doppelschuss', 'sshso'},
    ('hBP06-066', 1): {'sealeddarkbridal', 'darkbridal'},
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def normalized(text):
    return re.sub('[^a-z0-9]', '', text.lower())


def parse_page(text, number):
    import html
    if re.findall(r'<p class="number">Card Number: <span>([^<]+)</span>', text) != [number]:
        raise ValueError('number')
    blocks = re.findall(r'<div class="sp arts">(.*?)</div>', text, re.S)
    if not blocks:
        raise ValueError('missing Arts')
    result = []
    for block in blocks:
        header = re.match(r'<p>Arts</p><p><span>(.*?)</span>', block, re.S)
        if not header:
            raise ValueError('Arts markup')
        raw = header[1]
        tokens = re.findall(r'/texticon/arts_(\w+)\.png', raw)
        cost = ''.join(COSTS[t] for t in tokens)
        critical = re.findall(r'<span class="tokkou"><img [^>]*?/texticon/tokkou_(\d+)_(\w+)\.png"', raw)
        if 'tokkou' in block and (len(critical) != 1 or block.count('class="tokkou"') != 1):
            raise ValueError('unrecognized tokkou')
        bonus = None
        if critical:
            amount, color = critical[0]
            if color not in COLORS or int(amount) <= 0:
                raise ValueError('unknown bonus')
            bonus = [color, int(amount)]
        name_power = html.unescape(re.sub('<[^>]*>', '', raw)).strip()
        m = re.fullmatch(r'(.+?)\s+(\d+\+?)', name_power)
        if not cost or not m:
            raise ValueError('missing cost/name/power: ' + name_power)
        result.append((cost, m[1], m[2], bonus))
    return result


def sqlite_cards():
    import sqlite3
    db = sqlite3.connect((ROOT / 'resources/hololive_ocg.db').as_uri() + '?mode=ro', uri=True)
    db.row_factory = sqlite3.Row
    try:
        return [dict(r) for r in db.execute("""SELECT product_id productId, card_number cardNumber,
            bloom_level bloomLevel, arts1, arts2, effect_text effectText FROM cards WHERE bloom_level='2nd'""")]
    finally:
        db.close()


def catalog(cards):
    return {c['productId']: {k: c.get(k, '') for k in
            ('productId', 'cardNumber', 'bloomLevel', 'arts1', 'arts2', 'effectText')}
            for c in cards if c.get('bloomLevel') == '2nd'}


def validate(row, pos, art, reference, ids):
    key = row['cardNumber'], pos
    header = row[f'arts{pos}'].split('\n')[0]
    match = HEADER.match(header)
    if not match:
        raise ValueError('header: ' + header)
    cost, name, power, bonus = art
    names = {normalized(n) for n in [name, match[2], reference['name']['en']]}
    if len(names) != 1 and not names <= ALIASES.get(key, set()):
        raise ValueError(f'name: {name} / {match[2]} / {reference["name"]["en"]}')
    # Reviewed Summer hologram reprints: six EN prints agree on both costs and bonuses.
    cost_exception = (key[0] == 'hBP01-067' and row['productId'] in {718736, 718737, 718738}
                      and set(ids) == {'95','216','217','1785','1886','1940'}
                      and (cost, match[1], name, power) == {
                          1: ('RR', 'NN', 'Guidance of the Flame', '70'),
                          2: ('RRR', 'NNN', 'Majestic Phoenix', '80+')}[pos]
                      and bonus == ['green', 50])
    if cost != ''.join(COSTS[c] for c in reference['cheers']) or (cost != match[1] and not cost_exception):
        raise ValueError('cost: ' + cost + ' / ' + match[1])
    if not (power == match[3] == str(reference['power'])):
        raise ValueError('power: ' + power + ' / ' + match[3])
    marker = f' [{COLORS[bonus[0]]}+{bonus[1]}]' if bonus else ''
    end = match.end()
    updated = header[:end - len(match[4] or '')] + marker + header[end:]
    if cost_exception:
        updated = updated.replace('[' + match[1] + ']', '[' + cost + ']', 1)
    return header, updated, cost_exception, ('match' if updated == header else 'conflict' if match[4] else 'missing')


# Independent visual checks by two AI agents, 2026-12-19. Only these exact
# official images qualify. The HTML provides the number and path, not the Arts.
VISUAL = {
    '486': ('hSD03-009', 'f7491c24c86d6b176b912c24296b4c34fbdf2dabb185726c0b63c0f5b9b337df',
            [('BN', 'Nom Nom', '60', ['white', 50]), ('BBNN', 'Okayu~', '100', ['white', 50])]),
    '487': ('hSD04-009', '7769645d594cd62659a0ad2fe07ecbb79c3298838becff23f91660ef48152a4e',
            [('PN', '33… 22… 11…', '50', ['green', 50]), ('PPN', 'Act-', '60+', ['green', 50])]),
}


def visual_evidence(mid, number, printing, path):
    expected, checksum, arts = VISUAL[mid]
    if number != expected or printing != f'hBP02/EN_{expected}_SR.png' or not path.is_file() or digest(path) != checksum:
        raise ValueError('missing or changed visual evidence')
    return dict(arts=arts, method='visual_ai', imageSha256=checksum,
                imageUrl='https://en.hololive-official-cardgame.com/wp-content/images/cardlist/' + printing)


def read_pages(cache):
    pages = {}
    for e in entries():
        key = e['key']
        pid = str(key['manageId'])
        path = cache / (pid + '.html')
        if pid in pages or key['region'] != 'en' or key['gameTitleId'] != 8:
            raise ValueError('invalid printing index')
        record = {'number': key['cardNumber'], 'url': url(e), 'link': e['classification'],
                  'resolvedProductId': e['resolvedProductId'], 'proposedProductIds': e['proposedProductIds']}
        pages[pid] = record
        if not path.exists():
            record['error'] = 'not downloaded'
            continue
        record['sha256'] = digest(path)
        try:
            text = path.read_text()
            # Verify the printing reference from HTML, without requesting image bytes.
            image = re.search(r'<div class="img w100"><img src="/wp-content/images/cardlist/([^"]+)', text)
            if not image or Path(image[1]).with_suffix('.webp').as_posix() != e['art']['ref']:
                raise ValueError('printing mismatch')
            record['printing'] = image[1]
            try:
                record['arts'] = parse_page(text, key['cardNumber'])
                record['method'] = 'html'
            except ValueError as exc:
                if str(exc) != 'missing Arts' or pid not in VISUAL:
                    raise
                record.update(visual_evidence(pid, key['cardNumber'], image[1], cache / (pid + '.png')))
        except (ValueError, KeyError) as exc:
            record['error'] = str(exc)
    return pages


def build_rules(rows, ref, pages):
    from collections import defaultdict
    by_number = defaultdict(dict)
    for mid, page in pages.items():
        by_number[page['number']][mid] = page
    rules, trace, pending = {}, [], []
    for product, row in sorted(rows.items()):
        number = row['cardNumber']
        group = by_number[number]
        for pos in (1, 2):
            if not row.get(f'arts{pos}'):
                continue
            record = dict(number=number, position=pos, product=product, ids=sorted(group))
            trace.append(record)
            try:
                record['matchedIds'] = [mid for mid, page in group.items()
                                        if product == page.get('resolvedProductId')]
                record['proposedIds'] = [mid for mid, page in group.items()
                                         if product in page.get('proposedProductIds', [])]
                if not record['matchedIds'] and not record['proposedIds']:
                    raise ValueError('no product reference')
                available = {mid: page for mid, page in group.items() if 'arts' in page}
                # An incomplete variant cannot inherit another print's bonus.
                # A directly identified sibling with a full EN block can stand alone.
                if len(available) != len(group) and not (
                    len(record['matchedIds']) == 1 and record['matchedIds'][0] in available
                ):
                    raise ValueError('incomplete evidence')
                expected = 2 if row.get('arts2') else 1
                if any(len(p['arts']) != expected for p in available.values()) or len(ref[number]['arts']) != expected:
                    raise ValueError('art count')
                candidate = ref[number]['arts'][pos - 1]
                versions = [p['arts'][pos - 1] for p in available.values()]
                # Require consensus even when two products cannot be mapped to individual prints.
                if any(art[3] != versions[0][3] for art in versions):
                    raise ValueError('printing conflict')
                for art in versions:
                    before, after, exception, state = validate(row, pos, art, candidate, available)
                bonus = versions[0][3]
                record.update(costException=exception, before=before, after=after, status=state, official=bonus,
                              reference=candidate.get('advantage'), name=versions[0][1])
                rule = rules.setdefault(number, {}).setdefault(str(pos), {
                    'products': [], 'headers': {}, 'ids': sorted(available),
                    'bonus': {'color': bonus[0], 'amount': bonus[1]} if bonus else None,
                })
                if exception:
                    rule['reviewedCostCorrection'] = 'Summer hologram RR/SR/UR: official EN 1785, 1886, 1940 agree; JP SR 2623 and UR 2601 supplied for review'
                    # Keep cost-changing substitutions scoped to the reviewed product.
                    headers = rule.setdefault('productHeaders', {}).setdefault(str(product), {})
                    marker = f' [{COLORS[bonus[0]]}+{bonus[1]}]'
                    if not before.endswith(marker):
                        headers[before + marker] = after
                else:
                    headers = rule['headers']
                rule['products'].append(product)
                headers[before] = after
                # Accept the already normalized header on the next pass.
                rule['headers'][after] = after
            except (ValueError, KeyError, IndexError) as exc:
                record.update(status='unknown', error=str(exc))
                pending.append(record)
    return rules, trace, pending


def write(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, sort_keys=True, indent=2) + '\n')


def audit(cache, reference):
    from collections import Counter
    from datetime import datetime, timezone
    from arts_critical import apply_verified
    local, static = [ROOT / d / 'cards_cleaned.json' for d in ('resources', 'static/data')]
    docs = cloud_snapshot(cache)
    cloud = [c for doc in docs for c in json.loads(doc['fields']['cardsJson']['stringValue'])]
    sources = {'sqlite': sqlite_cards(), 'local': json.loads(local.read_bytes()),
               'static': json.loads(static.read_bytes()), 'cloud': cloud}
    snapshot = catalog(sources['sqlite'])
    # During rollout each source may contain the baseline or its exact approved projection.
    active = [dict(row) for row in snapshot.values()]
    apply_verified(active)
    expected = catalog(active)
    # The live catalog may still have the previous approved critical markers.
    # Compare only after the currently approved exact substitutions.
    for cards in sources.values():
        projected_cards = [dict(row) for row in catalog(cards).values()]
        apply_verified(projected_cards)
        if not snapshot or catalog(projected_cards) != expected:
            raise ValueError('2nd source drift: review snapshots before generating rules')
    pages = read_pages(cache)
    rules, trace, pending = build_rules(snapshot, json.loads(reference.read_bytes()), pages)
    retrieved = max((p.stat().st_mtime for p in cache.glob('*.html')), default=None)
    resource = {'approved': False, 'origin': OFFICIAL, 'indexSha256': digest(INDEX),
                'sourceDate': datetime.fromtimestamp(retrieved, timezone.utc).date().isoformat() if retrieved else None,
                'referenceSha256': digest(reference), 'rules': rules,
                'sources': {mid: [p['url'].split('expansion=')[1].split('&')[0], p['sha256']]
                            for mid, p in pages.items() if 'arts' in p}}
    resource['visualEvidence'] = {
        mid: {k: p[k] for k in ('method', 'imageSha256', 'imageUrl', 'number')}
        for mid, p in pages.items() if p.get('method') == 'visual_ai'
    }
    write(cache / 'candidate.json', resource)
    write(cache / 'evidence.json', pages)
    write(cache / 'arts.json', trace)
    write(cache / 'pending.json', pending)
    write(cache / 'before.json', list(snapshot.values()))
    projected = {}
    for key, cards in sources.items():
        apply_verified(cards, resource)
        affected = [c for c in cards if c.get('bloomLevel') == '2nd']
        projected[key] = {c['productId']: [c['arts1'], c.get('arts2',''), c['effectText'], c.get('artsCritical')]
                          for c in affected}
        apply_verified(cards, resource)
        assert projected[key] == {c['productId']: [c['arts1'], c.get('arts2',''), c['effectText'], c.get('artsCritical')]
                                  for c in affected}
    assert all(v == projected['sqlite'] for v in projected.values())
    write(cache / 'after.json', sources['sqlite'])
    from arts_snapshot import project
    plan = project(docs, json.loads((cache / 'catalog.json').read_bytes()), resource)
    write(cache / 'reversal.json', plan)
    editions = [{k:v for k,v in e.items() if k != 'products'} for e in plan['editions']]
    paths = [ROOT / 'resources/hololive_ocg.db', INDEX, local, static, reference,
             cache / 'catalog.json', cache / 'reversal.json', cache / 'candidate.json',
             cache / 'before.json', cache / 'after.json', cache / 'evidence.json', cache / 'arts.json',
             *sorted(cache.glob('cloud*.json'))]
    local_ids = {row['productId'] for row in sources['local']}
    cloud_ids = {row['productId'] for row in cloud}
    write(cache / 'catalog-drift.json', dict(localOnly=sorted(local_ids-cloud_ids), cloudOnly=sorted(cloud_ids-local_ids)))
    report = dict(date=datetime.now(timezone.utc).isoformat(),
                  sha256={str(p.relative_to(ROOT) if p.is_relative_to(ROOT) else p.name): digest(p) for p in paths},
                  catalogDrift=dict(localOnly=len(local_ids-cloud_ids), cloudOnly=len(cloud_ids-local_ids)),
                  products={k: len(v) for k,v in sources.items()}, officialPages=sum('sha256' in p for p in pages.values()), verifiedPages=len(resource['sources']),
                  numbers=len(rules), positions=sum(map(len, rules.values())),
                  products2nd=len(snapshot), appearances=len(trace), states=Counter(r['status'] for r in trace),
                  changedTextProducts=len({r['product'] for r in trace if r['status'] in ('missing','conflict')}),
                  methods=Counter(p.get('method', 'unknown') for p in pages.values()),
                  reviewedCostExceptions=sum(bool(r.get('costException')) for r in trace),
                  confirmedAbsent=sum(r.get('official', 1) is None for r in trace),
                  referenceDisagreements=[r for r in trace if r.get('reference') != r.get('official')],
                  errors=Counter(r['error'] for r in pending), editions=editions)
    write(cache / 'report.json', report)
    print({k: v for k, v in report.items() if k not in ('editions','sha256','referenceDisagreements')})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    parser.add_argument('reference', type=Path)
    parser.add_argument('--fetch', action='store_true', help='Download missing official HTML and cloud pages')
    args = parser.parse_args()
    if args.cache.resolve().is_relative_to(ROOT):
        parser.error('Cache must be outside the checkout')
    if args.fetch:
        download(args.cache)
        cloud_snapshot(args.cache, fetch=True)
        meta = args.cache / 'catalog.json'
        if not meta.exists():
            with urllib.request.urlopen(CLOUD.split('/editions?')[0] + '/metadata/catalog', timeout=25) as res:
                meta.write_bytes(res.read())
        # The two image exceptions are last-resort inputs only for textless blocks.
        for mid, record in read_pages(args.cache).items():
            if mid not in VISUAL or record.get('error') != 'missing or changed visual evidence':
                continue
            path = args.cache / (mid + '.png')
            if not path.exists():
                time.sleep(1)
                image_url = 'https://en.hololive-official-cardgame.com/wp-content/images/cardlist/' + record['printing']
                with urllib.request.urlopen(image_url, timeout=25) as res:
                    path.write_bytes(res.read())
    audit(args.cache, args.reference)
