"""Contrôle indépendant du filtre de contenance, sans adresses ni noms dans les sorties.

Données DVF géolocalisées (DGFiP/data.gouv.fr) et cadastre Etalab, licence
ouverte 2.0 et conditions DVF (pas de ré-identification de personnes/indexation).
Ce ne sont PAS des annonces, ni le classement complet du moteur.
"""
import csv
import gzip
import hashlib
import io
import json
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen

DEPS = ('13', '14', '59', '63', '69')
# Départements distincts du banc 0.12.0. Les communes des 30 contrôles
# issus d'annonces ne figurent pas dans ces cinq départements.
SEED = 'Parcelle360-DVF-V2-2024'
def order(s):
    return hashlib.sha256((SEED + '|' + s).encode()).hexdigest()

def download(url):
    with urlopen(url, timeout=40) as response:
        payload = response.read()
    return (gzip.decompress(payload) if payload[:2] == b'\x1f\x8b' else payload,
            hashlib.sha256(payload).hexdigest())

def sample_department(dep):
    url = f'https://files.data.gouv.fr/geo-dvf/latest/csv/2024/departements/{dep}.csv.gz'
    data, digest = download(url)
    rows = list(csv.DictReader(io.StringIO(data.decode('utf-8-sig'))))
    count = Counter(r['id_mutation'] for r in rows)
    # Une mutation sur une parcelle, avec une seule habitation.
    by_commune = defaultdict(dict)
    for r in rows:
        try:
            code, ident = r['code_commune'], r['id_parcelle']
            terrain, bati = float(r['surface_terrain'] or 0), float(r['surface_reelle_bati'] or 0)
            if (not ident or not code.startswith(dep) or count[r['id_mutation']] != 1
                or r['nature_mutation'] != 'Vente' or r['type_local'] != 'Maison'
                or r['nombre_lots'] not in ('0', '') or r['numero_volume']
                or not (50 <= terrain <= 3000 and 20 <= bati <= 500)):
                continue
            # En cas de vente répétée de la même parcelle, retenir la mutation
            # déterministe. Aucun identifiant ne sort du traitement.
            previous = by_commune[code].get(ident)
            chosen = (r['id_mutation'], terrain)
            if previous is None or order(chosen[0]) < order(previous[0]):
                by_commune[code][ident] = chosen
        except (ValueError, KeyError):
            continue
    codes = sorted((c for c, v in by_commune.items() if len(v) >= 20), key=order)[:5]
    return digest, [(code, [(ident, by_commune[code][ident][1])
                            for ident in sorted(by_commune[code], key=order)[:20]]) for code in codes]

def evaluate_commune(item):
    code, cases = item
    n = len(cases)
    out = dict(n=n, communes=1, sources_ok=0, connues=0, dans_marge=0,
               top1_unique=0, top3_pire_rang=0, top20_pire_rang=0,
               top60_pire_rang=0, source_echec=0)
    try:
        # Aucun enrichissement d'identité/adresse.
        path = f'{code[:2]}/{code}/cadastre-{code}-parcelles.json.gz'
        data, _ = download('https://cadastre.data.gouv.fr/data/etalab-cadastre/latest/geojson/communes/' + path)
        features = json.loads(data)['features']
        parcels = {}
        for f in features:
            p = f.get('properties') or {}
            ident = p.get('id')
            a = p.get('contenance')
            if ident and isinstance(a, (int, float)) and a > 0:
                parcels[ident] = a
        if not parcels:
            raise ValueError('cadastre vide')
        out['sources_ok'] = 1
        for ident, t in cases:
            if ident not in parcels:
                continue
            out['connues'] += 1
            # Terrain d'une annonce arrondi à la dizaine, tolérance de 5 %.
            target = int(t / 10 + .5) * 10
            margin = max(3, target * .05)
            dist = abs(parcels[ident] - target)
            if dist > margin:
                continue
            out['dans_marge'] += 1
            # Une égalité prend le pire rang. Filtre contenance SEULEMENT.
            rank = sum(abs(a-target) <= dist for a in parcels.values())
            out['top1_unique'] += rank == 1
            for k in (3, 20, 60):
                out[f'top{k}_pire_rang'] += rank <= k
    except Exception:
        out['source_echec'] = 1
    return out

def main():
    report = {'source': 'DVF geolocalisees 2024 + Cadastre Etalab latest',
              'seed': SEED, 'objectif': 500, 'departements': {}, 'total': {}, 'limite': 'filtre contenance uniquement; pas des annonces'}
    for dep in DEPS:
        try:
            sha, groups = sample_department(dep)
            with ThreadPoolExecutor(max_workers=2) as pool:
                results = list(pool.map(evaluate_commune, groups))
            summed = dict(Counter({k: sum(x[k] for x in results) for k in results[0]}) if results else {})
            summed['sha256_dvf'] = sha
            report['departements'][dep] = summed
        except Exception as e:
            report['departements'][dep] = {'erreur_source': type(e).__name__}
    total = Counter()
    for v in report['departements'].values():
        total.update({k: x for k, x in v.items() if type(x) is int})
    report['total'] = dict(total)
    print(json.dumps(report, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    main()
