"""Build and reverse a field-scoped projection of public Firestore documents offline."""
import copy
import json

from arts_critical import apply_verified
from sync_tcgcsv_to_firestore import MAX_DOC_JSON_BYTES, sha256_json

ALLOWED = {'arts1', 'arts2', 'effectText', 'artsCritical'}


def edition_hash(fields, cards):
    meta = {k: next(iter(fields[k].values())) for k in
            ('groupId', 'name', 'abbreviation', 'isSupplemental', 'publishedOn')}
    meta['groupId'] = int(meta['groupId'])
    return sha256_json({'meta': meta, 'cards': cards})


def project(documents, catalog, resource):
    metadata = catalog['fields']
    hashes = {gid: obj['stringValue'] for gid, obj in metadata['editionHashes']['mapValue']['fields'].items()}
    if set(hashes) != {doc['name'].split('/')[-1] for doc in documents}:
        raise ValueError('edition set drift')
    baseline = sha256_json(sorted(hashes.items()))
    if metadata['catalogHash']['stringValue'] != baseline:
        raise ValueError('catalog hash mismatch')
    changes = []
    for doc in documents:
        gid = doc['name'].split('/')[-1]
        fields = doc['fields']
        field = fields['cardsJson']['stringValue']
        before = json.loads(field)
        if hashes[gid] != fields['contentHash']['stringValue'] or edition_hash(fields, before) != hashes[gid]:
            raise ValueError('edition hash mismatch: ' + gid)
        after = copy.deepcopy(before)
        apply_verified(after, resource)
        if after == before:
            continue
        size = len(json.dumps(after, ensure_ascii=False, separators=(',', ':')).encode())
        if size >= MAX_DOC_JSON_BYTES:
            raise ValueError('edition too large: ' + gid)
        delta = []
        for old, new in zip(before, after, strict=True):
            modified = {k for k in old.keys() | new.keys() if old.get(k) != new.get(k)}
            if not modified:
                continue
            if modified - ALLOWED or old.get('bloomLevel') != '2nd':
                raise ValueError('unexpected change')
            delta.append({'productId': old['productId'],
                          'before': {k: old[k] for k in modified if k in old},
                          'after': {k: new[k] for k in modified if k in new}})
        again = copy.deepcopy(after)
        apply_verified(again, resource)
        if again != after:
            raise ValueError('not idempotent')
        rollback = {d['productId']: d for d in delta}
        for item in again:
            patch = rollback.get(item['productId'])
            if patch:
                for key in patch['after']:
                    del item[key]
                item.update(patch['before'])
        if again != before:
            raise ValueError('rollback failed')
        new_hash = edition_hash(fields, after)
        changes.append(dict(id=gid, version=doc['updateTime'], before=len(field.encode()), after=size,
                            oldHash=hashes[gid], newHash=new_hash, products=delta))
        hashes[gid] = new_hash
    return dict(catalogVersion=catalog['updateTime'], before=baseline,
                after=sha256_json(sorted(hashes.items())), editions=changes)
