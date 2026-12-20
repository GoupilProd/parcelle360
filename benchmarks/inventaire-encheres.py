"""Inventaire agrégé du CSV ouvert Enchères-Publiques.com (aucune ligne publiée).

Utilisation : python3 benchmarks/inventaire-encheres.py chemin-du-csv
Ne télécharge pas les fiches liées ; elles ont leurs propres conditions.
"""
import csv
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

def inventaire(path):
    p = Path(path)
    with p.open(encoding='utf-8-sig', newline='') as f:
        rows = csv.DictReader(f)
        columns = list(rows.fieldnames or [])
        if not {'Categorie', 'Url'}.issubset(columns):
            raise ValueError('Colonnes Categorie/Url absentes')
        counts = Counter()
        links = set()
        house_links = set()
        no_links_houses = 0
        for row in rows:
            cat = row['Categorie'].strip().lower() or 'non_renseignee'
            # Seules les catégories connues de cette édition sont publiées.
            if cat not in {'appartements', 'maisons', 'autres-biens-immobiliers',
                           'locaux-commerciaux', 'parkings', 'terrains', 'immeubles',
                           'entrepots-locaux-activites', 'biens-exception', 'non_renseignee'}:
                cat = 'autre_categorie'
            counts[cat] += 1
            url = row['Url'].strip()
            if url:
                links.add(url)
            if cat == 'maisons':
                if url:
                    house_links.add(url)
                else:
                    no_links_houses += 1
    return {'source': 'Encheres-Publiques.com / data.gouv.fr, licence ouverte 2.0',
            'sha256': hashlib.sha256(p.read_bytes()).hexdigest(),
            'colonnes': columns, 'lignes': sum(counts.values()), 'categories': dict(counts),
            'urls_distinctes': len(links), 'urls_maisons_distinctes': len(house_links),
            'maisons_sans_url': no_links_houses,
            'annonces_entrainement_validees': 0, 'parcelles_annonces_confirmees': 0,
            'limite': 'Index de résultats; pas un corpus de descriptions ou de références cadastrales vérifiées.'}

if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python3 benchmarks/inventaire-encheres.py fichier.csv')
    print(json.dumps(inventaire(sys.argv[1]), ensure_ascii=False, indent=2))
