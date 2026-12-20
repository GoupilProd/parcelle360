# Corpus V2 — préparation et contrôle indépendant (20 décembre 2026)

Socle inchangé : v0.12.0-cadastre, a2d2db916e53dc683ef86eb5bfbe4ede22628f3c.
Aucun changement des coefficients, du classement, du code mobile, de la version Android ou du serveur.

## 1. Comptabilité des données

| Lot | Volume | Nature |
|---|---:|---|
| Corpus V1 | 1 619 | Maisons d'annonces dédoublonnées ; 1 168 train / 191 validation / 260 test |
| Contrôle V1 | 22 | Ventes publiant une référence cadastrale ; classement complet, top 20 = 19/22 |
| Banc DVF V1 | 4 373 | Mesure séparée du prétri de 0.12.0, pas des annonces |
| Inventaire ouvert des enchères | 14 550 | Résultats de ventes 2006-2024 ; 3 750 maisons, 3 750 URL de maison distinctes |
| Contrôle DVF V2 | 500 | Transactions échantillonnées indépendamment, **pas des annonces** |
| Nouvelles annonces admissibles au modèle | 0 | Attente de descriptions et de références autorisées |
| Nouvelles parcelles confirmées **depuis une annonce** | 0 | Ne pas confondre avec les 499 identifiants DVF présents au cadastre |

Objectifs inchangés : 10 000 annonces réelles, 500 parcelles confirmées dans un jeu d'annonces.
Les 3 750 liens représentent des candidats distincts selon URL, pas nécessairement 3 750 biens distincts. Aucune fiche liée n'a été aspirée.

## 2. Source ouverte identifiée

Enchères-Publiques.com : [Distribution des prix de vente des biens immobiliers des tribunaux judiciaires français](https://www.data.gouv.fr/datasets/distribution-des-prix-de-vente-des-biens-immobiliers-des-tribunaux-judiciaires-francais),
Licence Ouverte 2.0, réutilisation avec [attribution au producteur](https://www.encheres-publiques.com/ventes/immobilier).
[Ressource du 16/10/2024](https://www.data.gouv.fr/api/1/datasets/r/e6449234-4669-4948-88ed-67fb61303a73), SHA-256 de l'octet téléchargé dans inventaire-encheres-2026-12-20.json.

L'écart réel entre documentation et ressource est important : le CSV contient **uniquement**
Date de vente, Organisateur_id, Organisateur_nom, Categorie, Adresse, Url.
Il ne comporte ni surface du bien, ni surface du terrain, ni référence cadastrale, ni montant.
On ne l'utilise donc pas comme vérité terrain ou corpus de texte. On ne republie pas les adresses, URL individuelles ou données permettant d'identifier les personnes. Ce jeu ne donne pas en soi d'autorisation d'extraire toutes les fiches liées.

Reproduction locale, avec le CSV téléchargé via la ressource officielle :
```sh
python3 benchmarks/inventaire-encheres.py /chemin/prive/resultats-vente-2006-2024.csv
```

[CGU SeLoger, sections 8.3 et 9](https://www.seloger.com/Conditions_Generales_d_Utilisation.html/) : opposition explicite à l'extraction substantielle et à la fouille pour entraînement.
[CGU Leboncoin](https://www.leboncoin.fr/dc/cgu) : restrictions sur extraction/réutilisation.
Ne pas collecter massivement auprès de ces plateformes sans accord adapté. Les poids V1 n'ont pas été réentraînés dans cette étape. Vérifier également l'autorisation de réutilisation du corpus historique avant toute nouvelle diffusion/formation du modèle. La présence de données en ligne ne constitue pas un accord.

## 3. Contrôle séparé DVF V2 — résultat réel

Sources : [DVF géolocalisées](https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees)
(DGFiP/data.gouv.fr) et [cadastre Etalab](https://cadastre.data.gouv.fr/datasets/cadastre-etalab),
Licence Ouverte 2.0 ; respecter les CGU DVF (pas de ré-identification des personnes, pas d'indexation).
Reproduction locale explicite, non exécutée automatiquement par CI :
```sh
python3 benchmarks/controle-dvf-v2.py
```

Ventes 2024, cinq départements distincts du lot DVF précédent (13, 14, 59, 63, 69). Vingt mutations par commune, cinq communes par département, sélection déterministe par SHA-256 avec seed Parcelle360-DVF-V2-2024.
Exclure les ventes multiples par mutation, locaux non maisons, lots ou volumes, surfaces aberrantes ; une parcelle par commune et une mutation déterministe par parcelle. Communes avec au moins 20 cas éligibles. Cette sélection n'est pas représentative de toutes les communes ni du marché national. Valeur de terrain DVF arrondie à la dizaine, marge max(3 m², 5 %).
Comparer l'identifiant officiel de la parcelle au cadastre courant et classer par écart de contenance, ex aequo au pire rang. **Aucun DPE, bâti, photo ni classement complet**, ni simulation du chargement WFS Android ou de ses plafonds.

| Département | Ventes | ID présent | Dans la marge | Rang 1 unique | Top 3 | Top 20 | Top 60 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 13 | 100 | 100 | 99 | 0 | 1 | 27 | 65 |
| 14 | 100 | 100 | 97 | 1 | 2 | 35 | 76 |
| 59 | 100 | 99 | 98 | 2 | 3 | 35 | 77 |
| 63 | 100 | 100 | 99 | 0 | 0 | 27 | 76 |
| 69 | 100 | 100 | 99 | 0 | 0 | 26 | 81 |
| Total | 500 | 499 | 492 | 3 | 6 | 150 | 375 |

25/25 chargements cadastraux réussis. 499/500 identifiants présents (99,8 %),
492/500 dans la marge (98,4 %), 150/500 (30 %) dans les vingt premières au pire rang,
375/500 (75 %) dans les 60 premières. **Seuls 3/500 rangs 1 uniques.**
Le filtre de surface seul conserve la cible dans presque tous les cas de ce lot, mais ne la départage généralement pas : d'où la nécessité de signaux complémentaires. Ne pas comparer ces rangs aux 19/22 du classement complet : échantillons, entrées et algorithmes différents.
Les nombres ne sont pas un taux de réussite des annonces. Les données latest peuvent évoluer ; empreintes des fichiers DVF dans controle-dvf-v2-2026-12-20.json. Les résultats publiés ne sont que des agrégats. Aucune identité ni adresse n'est recherchée ou publiée.

## 4. Import local d'annonces autorisées

Le fichier JSONL reste **hors dépôt**. Requiert pour chaque source une autorisation/licence effectivement vérifiée par le fournisseur. Le script ne prétend pas vérifier juridiquement cette attestation.
Exemple de manifest synthétique (ne pas présenter ces valeurs comme réelles) :
```json
{"partenaire_test":{"autorisee":true,"nature":"annonces","justification":"Contrat ou licence vérifiés par le fournisseur ; fixture fictive"}}
```

Exemple d'une ligne fictive (jamais comptée dans le corpus) :
```json
{"source":"partenaire_test","id":"EXEMPLE_FICTIF","dateObservation":"2026-12-20","codePostal":"35000","type":"maison","h":112,"g":460,"title":"Maison de cinq pièces","desc":"Maison familiale de 112 m² implantée sur un terrain de 460 m².","all":"Maison de cinq pièces. Maison familiale de 112 m² implantée sur un terrain de 460 m².","referenceRetiree":true}
```

- id : identifiant stable pseudonymisé à l'échelle de la source ; bien facultatif : jeton de même convention pour les republications multisources. Ne pas utiliser une adresse, un nom, des coordonnées.
- codePostal : cinq caractères. Même convention de répartition par SHA-256 de Parcelle360-V1-codePostal (20 % test, 12 % validation, 68 % train en espérance) ; pas de mélange entre les codes postaux des trois groupes.
- h/g : références indépendamment extraites du tableau ou confirmées par le fournisseur, en m² numériques, distinctes ; pour cette première version, uniquement maisons. Il ne faut pas utiliser la prédiction du modèle comme cible.
- title + desc : texte original autorisé, sans tableau de référence ni contacts/adresses. all : vrai résumé et description, facultatif, jamais fabriqué. referenceRetiree atteste que les données de référence ne sont pas injectées artificiellement. La présence naturelle d'une même surface dans le texte est permise.
- Déduplication transitive : source/id, description normalisée suffisamment longue, jeton bien. Les composantes avec labels ou code postal divergents sont rejetées dans leur intégralité, les autres gardent un représentant déterministe. Aucun identifiant historique V1 conservé : impossible d'exclure tous les doublons inter-corpus ; **ne pas additionner automatiquement le nouveau lot à 1 619**.
- Statistiques séparées par source et groupe, exactitude/erreur/absence, propositions correctes/erronées, abstentions, terrain et deux surfaces concordantes sur le test. Aucune mesure du classement cadastral.
- Le test V1 est gelé et ne doit pas servir à ajuster les coefficients. Pour une future optimisation, utiliser uniquement entraînement et validation, puis ouvrir le test final lorsque les choix sont arrêtés.

```sh
node --experimental-strip-types benchmarks/audit-corpus.mjs /chemin/prive/lot.jsonl /chemin/prive/sources.json
# Optionnel, export des masques du groupe train UNIQUEMENT, à conserver en privé.
# Refuse d'écraser un fichier existant : ne pas viser surfaces.csv du corpus V1.
node --experimental-strip-types benchmarks/audit-corpus.mjs /chemin/prive/lot.jsonl /chemin/prive/sources.json --masques /chemin/prive/train-v2.csv
```

Aucun téléchargement de site d'annonces par ce pipeline, aucun stockage distant, aucune sortie de texte/ID. Les masques agrégés ne doivent pas être publiés automatiquement, en particulier les combinaisons rares. Si le test est petit, ne pas divulguer de sous-groupes identifiants. Tenir le corpus et les autorisations hors GitHub public ; limiter l'accès et les données au nécessaire.

## 5. Contrôles et suite

- 9 nouveaux tests déterministes d'import ; 4 tests V1 incluant le contrôle gelé sur 260 fiches : 13/13 réussis localement.
- Scripts Python vérifiés syntaxiquement ; inventaire réel et banc DVF réseau exécutés, résultats agrégés enregistrés.
- Le clone Git HTTPS local a échoué à la vérification TLS ; l'archive GitHub du SHA exact a ensuite permis l'installation npm ci et la validation complète locale : 120 tests réussis, TypeScript et Expo lint réussis. L'outillage ESLint a été installé dans la copie temporaire uniquement, pas dans le dépôt. L'APK est inchangé ; la CI de publication Android est volontairement évitée pour ce changement d'outillage hors app, afin de ne pas fabriquer une nouvelle release inutile.
- Prochain palier : fichiers d'annonces autorisées (2 500 fiches distinctes si disponibles et vérifiables), puis lot d'annonces à parcelles publiées/confirmées et gel indépendant. Aucune invention de résultats ni de volume. Préserver la version 0.12.0 et ne toucher ni au Worker ni aux paramètres IA pour ce chantier.
