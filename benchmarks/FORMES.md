# Classer les parcelles de maisons à égalité

Expérience du 20 décembre 2026, sur la branche de travail du corpus V2. Une parcelle très allongée et une parcelle compacte de même surface peuvent avoir le même score. Jusqu'ici, le numéro cadastral fixait leur ordre. Le modèle apprend quelles formes sont plus fréquentes parmi les maisons vendues que parmi les parcelles de surface comparable.

## Périmètre mobile

Le calcul s'exécute localement sur les contours déjà chargés. On conserve les 60 dossiers examinés au maximum, le score, les niveaux, le décompte des ex æquo et les 20 identifiants sélectionnés par l'algorithme existant. Parmi ces vingt, uniquement pour une maison avec terrain dont la surface ne tombe pas sur une dizaine entière, on ordonne les scores identiques selon le poids appris puis l'identifiant. Un contour simple suffit, y compris un MultiPolygon à un seul polygone sans trou. Une forme inexploitable reçoit un poids neutre de zéro. Cette valeur se situe entre des poids négatifs et positifs.

Le départage ne justifie aucune hausse de confiance. Il ne récupère pas une parcelle écartée plus tôt. Il n'ajoute ni requête réseau ni service distant. Les annonces, le DPE, le bâti et le traitement des autres types de biens conservent leurs règles actuelles.

## Données et protocole

Sources publiques utilisées en local le 20 décembre 2026, [DVF géolocalisées](https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees) (DGFiP et Etalab, ventes 2024) et [cadastre Etalab](https://cadastre.data.gouv.fr/datasets/cadastre-etalab) (DGFiP et Etalab, contours communaux). Les URL de téléchargement utilisent la version courante. Une révision des sources peut modifier les résultats. Aucune adresse, aucune ligne de vente et aucun nouveau numéro cadastral ne sont versionnés.

- Une seule ligne par mutation, vente d'une maison sans lot ni volume renseigné, terrain entre 50 et 3 000 m² et surface bâtie entre 20 et 500 m². Une observation par parcelle dans chaque commune, dernière ligne admissible conservée.
- Quatre communes avec le plus de parcelles admissibles par département. Biais vers les marchés actifs et les biens simples. Les petites communes, les divisions, les biens sur plusieurs parcelles et les appartements sont mal représentés ou exclus.
- Le numéro cadastral identifie la cible et reproduit le départage historique. Il n'entre jamais dans les poids. Le seul attribut appris est la compacité 4πA/P² calculée dans un plan local, en dix classes de largeur 0,1. Poids de classe égal à log((positifs + 10) / (négatifs × rapport global positifs/négatifs + 10)). Les négatifs sont des occurrences de parcelles concurrentes, y compris des maisons, et peuvent se répéter. Les recherches avec beaucoup de concurrents ont davantage de poids dans ce décompte.
- La simulation classe par écart absolu de surface puis identifiant. Elle simule deux saisies de la même vente, surface DVF exacte puis arrondie à la dizaine de m² la plus proche. La commune est connue. La fenêtre est de 5 % avec un minimum de 3 m². Pour limiter le stockage, la fenêtre exacte est intersectée avec la fenêtre arrondie lors de la collecte. Les cas sans cible exploitable restent dans les dénominateurs. Ces deux scénarios ne s'additionnent pas.
- La simulation ignore le texte, les diagnostics, les bâtiments et l'ordre du service IGN. Les rangs obtenus mesurent l'effet isolé du départage. Le contrôle réseau ci-dessous exécute la recherche multicritère.

## Développement avant la précaution sur les dizaines

| Usage | Départements | Ventes | Première place | Trois premières | Vingt premières |
|---|---|---:|---:|---:|---:|
| Apprentissage | 35, 44, 49, 29 | 2 789 | — | — | — |
| Validation, exact | 06, 30, 37 | 935 | 51 → 74 | 188 → 245 | 701 → 701 |
| Validation, arrondi | mêmes ventes | 935 | 6 → 10 | 14 → 27 | 141 → 141 |
| Comparaison, exact | 45, 64, 72, 80, 84 | 1 899 | 86 → 130 | 303 → 374 | 1 161 → 1 161 |
| Comparaison, arrondi | mêmes ventes | 1 899 | 7 → 13 | 32 → 52 | 249 → 249 |

L'ajustement a exploité 2 758 contours positifs et 3 404 007 occurrences concurrentes mesurables. Le premier essai modifiait la présélection. Une deuxième variante départageait les 60 après présélection. Sur les 1 899 cas exacts, elle faisait entrer 162 cibles dans les vingt premières et en sortir 136, avec un solde de −26 dans la Somme. La version retenue fige les vingt avant tout changement. Ce choix a utilisé les résultats de comparaison, d'où une dernière évaluation réservée.

Sur 2 044 autres ventes (51, 62, 71, 86 et 87), la variante limitée aux vingt fait passer les trois premières places de 393 à 434 à surface exacte, mais de 55 à 47 à surface arrondie. Nous laissons donc le tri d'origine pour les multiples de 10 m². Cette précaution écarte aussi certaines surfaces exactes et ne détecte pas les arrondis à 5 m².

## Variante finale

Sur les 3 943 cas réunis de comparaison et de mise au point, avec l'aire DVF, le nombre de cibles en tête passe de 225 à 304 et celui dans les trois premiers de 696 à 797. Les vingt premiers contiennent toujours 2 560 cibles. Le scénario arrondi à la dizaine est inchangé par construction. Ces résultats de développement ont servi aux décisions et ne sont donc pas une estimation indépendante.

### Dernier test géographique réservé

Poids et règle des dizaines fixés avant cette évaluation. Les 1 447 ventes de 16 communes couvrent quatre départements supplémentaires. Parmi elles, 1 417 ont une cible retrouvée dans la fenêtre. Les 30 autres comptent comme des échecs. Les résultats incluent les surfaces exactes multiples de dix, qui conservent leur ordre.

| Surface DVF | Ventes | Première place | Trois premières |
|---|---:|---:|---:|
| Aisne | 340 | 16 → 26 | 67 → 72 |
| Cher | 362 | 22 → 35 | 80 → 106 |
| Loire | 231 | 27 → 31 | 60 → 70 |
| Deux-Sèvres | 514 | 35 → 59 | 104 → 129 |
| Ensemble | 1 447 | 100 → 151 | 311 → 377 |

Dans la simulation à surface exacte, 535 cibles remontent, 266 descendent et 616 conservent leur place parmi les cas exploitables. Les trois premières places gagnent 151 cibles et en perdent 85. Les vingt premières gardent les mêmes 1 072 cibles. Dans la simulation avec saisie arrondie, seules 32 cibles figurent parmi les trois premières et 230 parmi les vingt. La forme seule ne résout pas la recherche en présence d'un arrondi. L'absence de baisse dans ce scénario découle directement de la règle des dizaines.

Les ventes d'une même commune partagent beaucoup de candidats. Ces quatre départements ne permettent pas d'extrapoler un taux national. Les 1 619 textes du corpus V1 mesurent une autre tâche, l'extraction des surfaces. Aucun nouveau texte d'annonce n'a servi à ajuster les poids.

### Contrôle des annonces avec référence connue

Le contrôle hors ligne sur les 22 cas historiques avec la seule surface et les contours Etalab donne 8 → 7 en tête, 12 → 11 dans les trois premiers et 19 → 19 dans les vingt. Ce lot est déjà connu et de petite taille.

Avec la recherche multicritère et les services publics, les 22 recherches ont répondu. Seize sont marquées partielles par l'application, notamment lorsque la limite d'examen empêche une couverture exhaustive. À données identiques, les résultats restent à 10/22 en tête, 14/22 dans les trois premières et 19/22 dans les vingt. Le contrôle réseau a commencé avant l'ajout du garde-fou sur les dizaines. Les compteurs par recherche permettent de rétablir l'ordre historique pour les six surfaces concernées. Après cette correction, trois cibles remontent, une recule et dix-huit gardent le même rang ou restent hors des vingt. Aucune amélioration des trois seuils n'est démontrée sur ces annonces. Le premier essai sur les soixante, abandonné, avait même réduit la couverture des vingt de 19 à 18.

La collecte répétée a retrouvé les mêmes exemples d'entraînement et les mêmes poids. Le tri explicite par identifiant stabilise les égalités, y compris dans le contrôle hors ligne. Les résultats avant la règle des dizaines sont distincts des résultats finaux. Par exemple, sur les 1 899 ventes exactes de comparaison, le résultat final dans les trois premiers est 355 au lieu de 374 pour la variante intermédiaire.

## Rejouer depuis la racine du dépôt

Python 3.12 avec sa bibliothèque standard, Node 24 et dépendances du projet installées. Les téléchargements peuvent prendre plusieurs minutes. Utiliser un répertoire temporaire privé, hors du dépôt. Les valeurs 06 et 02 gardent leur zéro initial.

```sh
D=$(mktemp -d)
python3 benchmarks/formes.py "$D" 35 44 49 29 06 30 37 45 64 72 80 84 51 62 71 86 87 02 18 42 79
python3 benchmarks/controle-formes.py "$D"
python3 benchmarks/apprendre-formes.py "$D" 35,44,49,29 06,30,37 45,64,72,80,84,51,62,71,86,87 --verifier
python3 benchmarks/apprendre-formes.py "$D" 35,44,49,29 06,30,37 02,18,42,79 --verifier
node --experimental-strip-types --test tests/*.test.mjs
node --experimental-strip-types benchmarks/comparer-formes.mjs
```

Le dernier script sollicite les services publics avec temporisation. Il compare deux ordres sur une seule réponse par recherche et vérifie l'identité des vingt parcelles et des scores classés. Les compteurs avant/après correspondent aux rangs 1, 3 et 20. Une cible absente des vingt est comptée au rang 21. Les réponses et le niveau de complétude dépendent des services disponibles. Les commandes rejouent la variante finale. Les essais intermédiaires sont consignés comme historique de décision.

## Avant toute diffusion

Recueillir un lot distinct d'annonces autorisées avec référence cadastrale vérifiée, incluant des arrondis, des communes rurales et des cas ambigus. Séparer les biens et les communes entre développement et contrôle. Comparer les rangs avant et après sur les mêmes réponses, distinguer extraction du texte, présence de la cible dans les candidats, rang final et couverture des services. Garder les références de contrôle hors des entrées du modèle. En l'absence de gain confirmé de bout en bout, garder le départage expérimental.
