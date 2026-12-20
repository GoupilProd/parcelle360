"""DVF 2024 et cadastre Etalab. Sortie privée temporaire sans ID ni adresse."""

import csv, gzip, io, json, math, sys
from pathlib import Path
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen


def read(url):
    with urlopen(url, timeout=50) as f:
        b = f.read()
    return gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b


def shape(g):
    if g["type"] != "Polygon" or len(g["coordinates"]) != 1:
        return None
    r = g["coordinates"][0]
    if len(r) < 4 or r[0] != r[-1]:
        return None
    x, y = r[0]
    k = math.cos(math.radians(y))
    pts = [((a - x) * k, b - y) for a, b in r]
    area = per = 0
    for (a, b), (c, d) in zip(pts, pts[1:]):
        area += a * d - b * c
        per += math.hypot(a - c, b - d)
    value = 2 * math.pi * abs(area) / per**2 if per else None
    return value if value and 0 < value <= 1 else None


def process(dep):
    try:
        data = read(
            f"https://files.data.gouv.fr/geo-dvf/latest/csv/2024/departements/{dep}.csv.gz"
        ).decode("utf-8-sig")

        def rows():
            return csv.DictReader(io.StringIO(data))

        count = Counter(r["id_mutation"] for r in rows())
        cities = defaultdict(dict)
        for r in rows():
            t = float(r["surface_terrain"] or 0)
            if (
                r["id_parcelle"]
                and count[r["id_mutation"]] == 1
                and r["nature_mutation"] == "Vente"
                and r["type_local"] == "Maison"
                and r["nombre_lots"] in ("0", "")
                and not r["numero_volume"]
                and 50 <= t <= 3000
                and 20 <= float(r["surface_reelle_bati"] or 0) <= 500
            ):
                cities[r["code_commune"]][r["id_parcelle"]] = t
        del data
        out = []
        for code in sorted(cities, key=lambda c: (-len(cities[c]), c))[:4]:
            try:
                raw = read(
                    f"https://cadastre.data.gouv.fr/data/etalab-cadastre/latest/geojson/communes/{dep}/{code}/cadastre-{code}-parcelles.json.gz"
                )
                parcels = {}
                for f in json.loads(raw)["features"]:
                    p = f["properties"]
                    t = p.get("contenance")
                    if t and t > 0 and f.get("geometry"):
                        parcels[p["id"]] = (t, shape(f["geometry"]))
                if not parcels:
                    raise ValueError()
                ordered = sorted(parcels.items())
                cases = []
                for ident, t in cities[code].items():
                    target = int(t / 10 + 0.5) * 10
                    margin = max(3, target * 0.05)
                    candidates = [
                        [a, v, int(i == ident)]
                        for i, (a, v) in ordered
                        if abs(a - target) <= margin
                    ]
                    cases.append([t, candidates])
                out.append(cases)
                print(dep, len(out), len(cases), flush=True)
            except Exception as e:
                print(dep, type(e).__name__, flush=True)
        (DEST / (dep + ".json")).write_text(json.dumps(out))
    except Exception as e:
        raise RuntimeError(f"Département {dep} incomplet") from e
    if len(out) != 4:
        raise RuntimeError(f"Département {dep} incomplet")


if __name__ == "__main__":
    DEST = Path(sys.argv[1])
    DEST.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(process, sys.argv[2:]))
