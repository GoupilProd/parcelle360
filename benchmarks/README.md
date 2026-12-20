# Estimer la pertinence des suggestions de surface

Mesure du 20 décembre 2026. La version 0.11.0 propose de compléter la surface habitable manquante. Une confirmation reste nécessaire. Le modèle ne corrige ni une surface déjà renseignée, ni des valeurs contradictoires. Il ne prédit aucune adresse.

## Échantillon

1 760 fiches de maisons issues d’extraits publics indexés de Leboncoin, avec code postal et deux surfaces numériques dans les informations clés. Exclusion des liens déjà employés pour le dépliage des rubriques. Une fiche par identifiant, par description normalisée et par couple de surfaces. Cette dernière précaution élimine aussi certaines maisons distinctes. Les annonces courtes, les appartements et les annonces sans tableau complet ne sont pas représentés. Des biens remis en vente avec des valeurs modifiées peuvent subsister.

Après filtrage, 1 619 fiches réparties par code postal. Le groupe dépend des huit premiers caractères hexadécimaux du SHA-256 de la chaîne Parcelle360-V1- suivie du code postal, modulo 100. Valeurs de 0 à 19 pour le test, 20 à 31 pour la validation et 32 à 99 pour l’entraînement.

| Usage | Fiches | Codes postaux |
| --- | ---: | ---: |
| Entraînement | 1 168 | 205 |
| Seuils et validation | 191 | 41 |
| Test final | 260 | 55 |

Les références sont les deux valeurs déclarées dans le tableau, retiré de l’entrée. Elles ne constituent pas une mesure certifiée. Les textes indexés peuvent être tronqués. Dans le scénario avec résumé, une même surface peut réapparaître dans le bandeau de l’annonce. Les deux scénarios utilisent les mêmes 260 fiches. Le test porte sur le texte après extraction, il ne mesure pas l’ouverture des menus Android.

## Entraînement local et reproductibilité

Les 1 075 annonces d’entraînement comportant au moins une mention de surface exploitable dans le titre ou la description, avec des surfaces de référence distinctes, ont fourni 3 579 mentions. Deux régressions logistiques apprennent à reconnaître une mention égale à la surface habitable ou au terrain. L’étiquetage automatique peut se tromper si une annexe a la même surface. Le score terrain sert uniquement à écarter des propositions ambiguës.

Exécuter `python benchmarks/fit.py` avec scikit-learn 1.8.0. Les coefficients imprimés sont intégrés dans `src/geo/indicesSurface.ts`. Dans `surfaces.csv`, les 39 indicateurs binaires sont regroupés par masque hexadécimal, le premier indicateur occupant le bit faible. Les colonnes suivantes comptent les occurrences totales et les correspondances habitables et foncières. Le calcul à partir des comptes reproduit les poids arrondis à six décimales. Seuil de 0,90, avance supérieure à 0,35 sur le score terrain et à 0,25 sur la deuxième valeur. Ces scores internes ne sont pas des probabilités communiquées à l’utilisateur.

## Résultats sur 260 annonces tenues à l’écart

| Indicateur | Titre et description | Résumé et description |
| --- | ---: | ---: |
| Habitable exact avec les règles seules | 161 | 161 |
| Habitable renseigné mais différent | 19 | 19 |
| Habitable absent | 80 | 80 |
| Suggestions exactes supplémentaires | 22 | 62 |
| Suggestions incorrectes | 3 | 1 |
| Sans proposition sur les 80 absences | 55 | 17 |
| Terrain exact avec les règles seules | 85 | 244 |
| Deux surfaces exactes avant suggestion | 51 | 146 |
| Deux surfaces exactes si toutes les suggestions sont acceptées | 62 | 207 |

Dans le scénario avec résumé, 62 des 63 suggestions correspondent à la fiche. Rapporté aux 260 maisons, le nombre de surfaces habitables exactes passerait de 161 à 223 si toutes les propositions étaient acceptées. Les 19 erreurs existantes resteraient présentes et une erreur supplémentaire serait introduite. La précision dépend du contenu disponible. Ne pas extrapoler aux diagnostics, à la reconnaissance photographique ou au rang cadastral.

## Rejouer les mesures

- `node --experimental-strip-types --test tests/surface-modele.test.mjs` rejoue le classement des mentions éligibles avec les indicateurs gelés. Dans `controle.jsonl`, chaque ligne contient les deux scénarios. Chacun indique le statut initial de l’habitable (1 exact, 0 absent, -1 différent), la concordance du terrain et les couples indice de valeur et masque. L’indice zéro correspond à la référence et les autres sont locaux à chaque fiche. Le modèle ne reçoit pas les statuts. Ne pas réutiliser ces données pour ajuster les poids.
- `node --experimental-strip-types benchmarks/evaluer.mjs fichier.jsonl` évalue le lecteur complet sur de nouvelles données locales. Chaque ligne doit fournir group égal à test, h et g numériques en m², title pour le titre, desc pour la description seule et all pour l’ensemble hors tableau. Les textes initiaux ne sont pas redistribués.
- `PARCELLE_BENCH=1 node --experimental-strip-types --test tests/terrain.test.mjs` lance séparément la mesure réseau avec Node 22.15 ou plus récent. La commune et les surfaces sont fournies, sans DPE ni photo. La section et le numéro sont comparés après classement. Les sources publiques peuvent évoluer.

## Suite du corpus

Voir [CORPUS-V2.md](CORPUS-V2.md) pour le protocole d'import, l'inventaire des enchères ouvertes et le contrôle indépendant de 500 ventes DVF (contenance seule, pas le classement complet).
