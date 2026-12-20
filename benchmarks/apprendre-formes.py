"""Apprentissage d'un départage des maisons par histogramme de compacité."""

import sys, json, math, re
from pathlib import Path
from collections import Counter

root = Path(sys.argv[1])


def rows(deps):
    for d in deps:
        cities = json.loads((root / (d + ".json")).read_text())
        if d != "controle" and len(cities) != 4:
            raise ValueError(f"Lot incomplet {d}")
        for city in cities:
            yield from city


def indice(x):
    return min(9, max(0, int(x * 10)))


def fit(data):
    pos, neg = Counter(), Counter()
    n = 0
    for _, c in data:
        n += 1
        if sum(r[2] for r in c) != 1:
            continue
        for a, x, l in c:
            if x is not None:
                (pos if l else neg)[indice(x)] += 1
    # Rapport de fréquences lissé. Score neutre pour géométrie inconnue.
    if not pos or not neg:
        raise ValueError("Échantillon insuffisant")
    print("train", n, "positifs", sum(pos.values()), "negatifs", sum(neg.values()))
    ratio = sum(pos.values()) / sum(neg.values())
    return [
        round(math.log((pos[i] + 10) / (neg[i] * ratio + 10)), 4) for i in range(10)
    ]


def measure(data, weights, rounded):
    stats = Counter(n=len(data))
    for t, c in data:
        target = int(t / 10 + 0.5) * 10 if rounded else t
        margin = max(3, target * 0.05)
        # Pour les surfaces exactes la collecte initiale est centrée sur la
        # dizaine : exclure les candidats hors marge, conserver cette limite.
        candidates = [
            (abs(a - target), x, l) for a, x, l in c if abs(a - target) <= margin
        ]
        truth = [row for row in candidates if row[2]]
        if len(truth) != 1:
            continue
        stats["eligible"] += 1
        gap = truth[0][0]
        ahead = sum(d < gap for d, _, _ in candidates)
        tied = [
            (weights[indice(x)] if x is not None else 0, l)
            for d, x, l in candidates
            if d == gap
        ]
        if len(tied) > 1:
            stats["egalites"] += 1
        old = ahead + next(i for i, (_, l) in enumerate(tied, 1) if l)
        # Fixer les 20 premiers avant de départager les ex æquo.
        new = old
        if old <= 20 and target % 10 != 0:
            group = sorted(tied[: 20 - ahead], key=lambda v: -v[0])
            new = ahead + next(i for i, (_, l) in enumerate(group, 1) if l)
        stats["gain" if new < old else "perte" if new > old else "stable"] += 1
        for k in (1, 3, 20, 60):
            stats["avant" + str(k)] += old <= k
            stats["apres" + str(k)] += new <= k
            stats["entrees" + str(k)] += old > k >= new
            stats["sorties" + str(k)] += new > k >= old
    return dict(stats)


train, valid, test = [s.split(",") if s else [] for s in sys.argv[2:5]]
deps = train + valid + test
if len(deps) != len(set(deps)):
    raise ValueError("Département répété")
weights = fit(rows(train))
print("poids", weights, flush=True)
if "--verifier" in sys.argv[5:]:
    source = (Path(__file__).resolve().parents[1] / "src/geo/formeParcelle.ts").read_text()
    valeurs = json.loads(re.search(r"const poids = (\[[^;]+\]);", source).group(1))
    if weights != valeurs:
        raise ValueError("Poids différents de la version mobile")
for name, deps in [("validation", valid), ("test", test), ("controle", ["controle"])]:
    if not deps:
        continue
    if name == "controle" and not (root / "controle.json").exists():
        continue
    cases = list(rows(deps))
    for rounded in ([False] if name == "controle" else [False, True]):
        print(
            name,
            "arrondi" if rounded else "exact",
            json.dumps(measure(cases, weights, rounded)),
            flush=True,
        )

for dep in test:
    cases = list(rows([dep]))
    for rounded in (False, True):
        print(
            dep,
            "arrondi" if rounded else "exact",
            json.dumps(measure(cases, weights, rounded)),
        )
