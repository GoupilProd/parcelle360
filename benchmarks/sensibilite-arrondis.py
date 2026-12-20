"""Comparer deux ordres sur les mêmes vingt candidats, sans modifier l'application."""
from collections import Counter
import json
from pathlib import Path
import re
import sys

source = (Path(__file__).resolve().parents[1] / "src/geo/formeParcelle.ts").read_text()
weights = json.loads(re.search(r"const poids = (\[[^;]+\]);", source).group(1))


def weight(x):
    return 0 if x is None else weights[min(9, max(0, int(x * 10)))]


def compare(cases, exact):
    stats = Counter()
    for t, candidates in cases:
        target = int(t / 10 + 0.5) * 10
        if exact and t != target:
            continue
        stats["n"] += 1
        # Fichiers issus de formes.py, déjà ordonnés par identifiant.
        ordered = sorted(candidates, key=lambda x: abs(x[0] - target))
        # Expérience distincte sur la présélection avec arrondissement explicite.
        # Réserver 30 contenances exactes au maximum, puis diversifier les écarts.
        prefix = [r for r in ordered[:30] if r[0] == target]
        buckets = {}
        for r in ordered[len(prefix):]:
            if int(r[0] / 10 + 0.5) * 10 == target:
                buckets.setdefault(r[0], []).append(r)
        for bucket in buckets.values():
            bucket.sort(key=lambda r: -weight(r[1]))
        diversified = list(prefix)
        i = 0
        while len(diversified) < 60:
            layer = [v[i] for v in buckets.values() if len(v) > i]
            if not layer:
                break
            diversified.extend(layer)
            i += 1
        if len(diversified) < 60:
            diversified.extend(r for r in ordered if int(r[0] / 10 + 0.5) * 10 != target)
        old60 = any(row[2] for row in ordered[:60])
        new60 = any(row[2] for row in diversified[:60])
        stats["avant60"] += old60
        stats["apres60"] += new60
        stats["entrees60"] += new60 and not old60
        stats["sorties60"] += old60 and not new60
        group = ordered[:20]
        if sum(row[2] for row in group) != 1:
            continue
        stats["top20"] += 1
        # Si la surface a été arrondie, toutes les valeurs qui donnent la
        # même dizaine sont plausibles. À poids égal conserver le tri initial.
        def key(row):
            if int(row[0] / 10 + 0.5) * 10 == target:
                return (0, -weight(row[1]))
            return (1, 0)
        new = sorted(group, key=key)
        a = next(i for i, row in enumerate(group, 1) if row[2])
        b = next(i for i, row in enumerate(new, 1) if row[2])
        for k in (1, 3):
            stats[f"avant{k}"] += a <= k
            stats[f"apres{k}"] += b <= k
            stats[f"entrees{k}"] += b <= k < a
            stats[f"sorties{k}"] += a <= k < b
    return stats


if __name__ == "__main__":
    deps = sys.argv[2:]
    if not deps or len(set(deps)) != len(deps):
        raise SystemExit("Départements absents ou répétés")
    for exact in (False, True):
        total = Counter()
        for d in deps:
            cities = json.loads((Path(sys.argv[1]) / (d + ".json")).read_text())
            if len(cities) != 4:
                raise ValueError("Département incomplet")
            cases = [row for city in cities for row in city]
            total.update(compare(cases, exact))
        print("dizaines exactes" if exact else "arrondi simulé", json.dumps(total))
