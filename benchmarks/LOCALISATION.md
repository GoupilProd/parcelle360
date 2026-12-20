# Vérifier un corpus de localisation avant apprentissage

Travail séparé de l'APK Android 0.13.0. Aucun nouveau texte d'annonce n'est intégré. L'objectif de 1 000 annonces supplémentaires avec référence vérifiée reste ouvert.

## Entrées privées

Partir du format JSONL et du manifeste d'autorisation de [CORPUS-V2.md](CORPUS-V2.md). En plus de ses champs, chaque maison doit avoir un code commune INSEE de cinq caractères dans `insee`, un identifiant cadastral complet de quatorze caractères dans `idu`, et `parcelleUnique` à vrai. Les identifiants sont des chaînes avec zéros initiaux. Conserver les références dans les étiquettes de contrôle, jamais dans le texte présenté au modèle.

Le fournisseur doit documenter les droits d'utilisation et la correspondance effective entre bien et référence, retirer adresses et données personnelles et contrôler les références abrégées. Le script détecte un identifiant complet dans le texte après normalisation, pas toutes les formulations possibles. Une correspondance de contenance seule ne prouve pas l'identité du bien.

Déposer les fichiers du [cadastre Etalab](https://cadastre.data.gouv.fr/datasets/cadastre-etalab) dans un répertoire privé, avec le nom cadastre-CODE-parcelles.json.gz par commune. Conserver la date du millésime avec les sources. Exécuter depuis la racine du dépôt avec Node 24.

```sh
node --experimental-strip-types benchmarks/audit-localisation.mjs /prive/lot.jsonl /prive/sources.json /prive/cadastre
```

La commande lit seulement des fichiers locaux. Elle refuse les références incohérentes et les sources sans attestation, regroupe les doublons transitifs par annonce, texte, bien ou parcelle, puis écarte les groupes contradictoires. Les 30 communes historiques des tests d'annonces sont réservées. Les communes restantes sont affectées à un seul groupe de localisation par hachage stable (environ 65 % entraînement, 15 % validation, 20 % test). Cette répartition diffère de celle du corpus de surfaces par code postal. Ne pas mélanger les deux découpages. Vérifier séparément les recouvrements avec les communes des expériences DVF avant de constituer un test indépendant.

Les compteurs distinguent contenance exacte, écart dans la marge de 5 % (minimum 3 m²), écart à examiner, référence absente, contenance ambiguë et fichier indisponible. Une référence introuvable peut aussi résulter d'une mise à jour cadastrale. Un code de sortie 2 signifie couverture cadastrale incomplète. Le code 1 signale un lot illisible ou une erreur de configuration. Ne publier que les agrégats. Aucune mise à jour automatique des poids.

## Vérification historique du 20 décembre 2026

Les huit extraits abrégés et reformulés de développement ont chacun une correspondance unique par commune, section et numéro dans les fichiers de parcelles Etalab contrôlés localement. Les huit contenances sont exactes. Les huit textes donnent les deux surfaces attendues. Ces exemples étaient déjà connus et exclus du décompte des nouveaux biens.

```sh
node --experimental-strip-types benchmarks/comparer-formes.mjs --extraits
```

La commande réseau lit les surfaces dans les extraits. Seule la commune est fournie séparément comme après une sélection manuelle. Les références servent à vérifier les rangs après la recherche. Sans option, le script conserve le contrôle distinct sur les 22 ventes avec surfaces fournies. Résultats sur huit extraits, six recherches partielles, aucune indisponible. Avec le départage de 0.13.0, deux cibles montent et une descend. En première place le résultat passe de 1 à 0, dans les trois premiers il reste à 6 et dans les vingt à 8. Le lot est trop petit pour conclure à un gain général.

## Surfaces arrondies, expérience hors application

Tester deux changements indépendants, sur les mêmes sélections initiales par proximité de surface et identifiant, sans DPE ni bâti.

1. Dans les 20 premières parcelles, considérer toutes les surfaces qui s'arrondissent à la dizaine annoncée comme compatibles et les trier par compacité apprise. Les autres gardent leur ordre relatif derrière elles.
2. Pour les 60 examinées, réserver jusqu'à 30 surfaces exactes puis alterner les surfaces de la même dizaine, triées chacune par poids de forme. Cette variante change la liste examinée. Les mesures de rang 1 et 3 sont celles du premier essai seul.

Les 6 325 observations proviennent de 17 départements déjà étudiés. Les 834 multiples de dix sont un sous-ensemble des mêmes ventes. Ce sous-ensemble sert à mesurer le coût d'une confusion entre mesure exacte et arrondi. Les fenêtres sont celles de [FORMES.md](FORMES.md).

| Série | Rang 1 | Trois premières | Présélection des 60 |
|---|---:|---:|---:|
| 6 325 ventes arrondies | 42 → 61 | 133 → 174 | 2 345 → 2 478 |
| Dont 834 dizaines exactes | 41 → 53 | 126 → 133 | 760 → 650 |
| 618 ventes arrondies, 3 nouveaux départements | 10 → 13 | 32 → 42 | 421 → 452 |
| Dont 116 dizaines exactes | 10 → 12 | 28 → 30 | 116 → 113 |

Sur ces trois nouveaux départements, 502 ventes ont une surface effectivement modifiée par l'arrondi. Parmi elles, les trois premiers passent de 4 à 12, la présélection de 305 à 339. Seulement 79 de ces 502 cibles figurent dans les vingt premiers de la simulation initiale. Un simple réordonnancement de ces vingt résultats a donc un plafond très bas. Même le gain net de 31 dans la présélection globale cache 87 entrées et 56 sorties.

Ne pas activer automatiquement ces règles sur une surface terminant par zéro. Tester d'abord l'information explicite « environ » ou une confirmation de l'utilisateur, puis comparer avec les autres critères sur des annonces réelles. Le protocole est exploratoire et ne reproduit pas l'ordre de retour du service IGN.

```sh
D=$(mktemp -d)
python3 benchmarks/formes.py "$D" 06 30 37 45 64 72 80 84 51 62 71 86 87 02 18 42 79 28 41 89
python3 benchmarks/sensibilite-arrondis.py "$D" 06 30 37 45 64 72 80 84 51 62 71 86 87 02 18 42 79
python3 benchmarks/sensibilite-arrondis.py "$D" 28 41 89
```
