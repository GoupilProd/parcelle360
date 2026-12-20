"""Échantillon DVF 2024, uniquement en mémoire. Aucun détail dans les logs."""
import csv, gzip, io, json, sys
from collections import Counter, defaultdict
from urllib.request import urlopen

exclus = set(sys.argv[1:])
sortie = []
for dep in ('35','44','56','49','29','22','85','17'):
    try:
        url = f'https://files.data.gouv.fr/geo-dvf/latest/csv/2024/departements/{dep}.csv.gz'
        with urlopen(url, timeout=25) as f:
            data = gzip.decompress(f.read()).decode('utf-8-sig')
        def rows():
            return csv.DictReader(io.StringIO(data))
        count = Counter(r['id_mutation'] for r in rows())
        villes = defaultdict(dict)
        for r in rows():
            code, ident = r['code_commune'], r['id_parcelle']
            if (code in exclus or not ident or count[r['id_mutation']] != 1
                or r['nature_mutation'] != 'Vente' or r['type_local'] != 'Maison'
                or r['nombre_lots'] not in ('0','') or r['numero_volume']):
                continue
            terrain, bati = (float(r[k] or 0) for k in ('surface_terrain','surface_reelle_bati'))
            if 50 <= terrain <= 3000 and 20 <= bati <= 500:
                villes[code][ident] = [ident, terrain, bati]
        for code in sorted(villes, key=lambda c: (-len(villes[c]), c))[:3]:
            sortie.append([code, list(villes[code].values())])
    except Exception as e:
        print('DVF indisponible',dep,type(e).__name__,file=sys.stderr)
print(json.dumps(sortie))
