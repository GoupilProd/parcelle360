"""Reproduire les coefficients à partir des exemples regroupés, sans texte ni adresse.
Depuis la racine du dépôt : python benchmarks/fit.py
Dépendance testée : scikit-learn 1.8.0.
"""
import csv
import json
from pathlib import Path
from sklearn.linear_model import LogisticRegression

with Path(__file__).with_name('surfaces.csv').open(encoding='utf8') as f:
    rows = list(csv.DictReader(f))
weights = []
for key in ['habitable', 'terrain']:
    x, y, counts = [], [], []
    for row in rows:
        mask = int(row['flags'], 16)
        vector = [(mask >> j) & 1 for j in range(39)]
        positives = int(row[key])
        for target, n in [(1, positives), (0, int(row['total']) - positives)]:
            if n:
                x.append(vector)
                y.append(target)
                counts.append(n)
    clf = LogisticRegression(C=1, max_iter=1000, solver='lbfgs').fit(x, y, sample_weight=counts)
    weights.append([round(float(w), 6) for w in [clf.intercept_[0], *clf.coef_[0]]])
print(json.dumps(weights))
