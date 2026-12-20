"""Contrôle secondaire sur les références déjà publiées dans le dépôt."""

from formes import read, shape
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import re, json, sys

cases = re.findall(
    r'\["[^"]+","(\d{5})","(\w+)",(\d+),(\d+),',
    Path("tests/terrain.test.mjs").read_text(),
)


def run(row):
    code, s, n, t = row
    t = int(t)
    try:
        features = json.loads(
            read(
                f"https://cadastre.data.gouv.fr/data/etalab-cadastre/latest/geojson/communes/{code[:2]}/{code}/cadastre-{code}-parcelles.json.gz"
            )
        )["features"]

        c = []
        for f in sorted(features, key=lambda f: f["properties"]["id"]):
            p = f["properties"]
            a = p.get("contenance")
            if a and abs(a - t) <= max(3, t * 0.05) and f.get("geometry"):
                c.append(
                    [
                        a,
                        shape(f["geometry"]),
                        int(
                            p["section"].lstrip("0") == s and int(p["numero"]) == int(n)
                        ),
                    ]
                )
        return [t, c]
    except Exception as e:
        raise RuntimeError("Contrôle indisponible") from e


with ThreadPoolExecutor(2) as pool:
    if len(cases) != 22:
        raise ValueError("Corpus modifié")
    (Path(sys.argv[1]) / "controle.json").write_text(
        json.dumps([list(pool.map(run, cases))])
    )
