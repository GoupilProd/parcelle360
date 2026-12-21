# Départage des maisons

La synthèse reprend les scores et les critères de la recherche. Elle examine au plus les six premières parcelles et deux vues Panoramax par parcelle. Un appui visuel vaut trois points à titre expérimental dans cette seule synthèse. Il ne représente aucune probabilité. La galerie garde son ordre.

Un même couple de photos doit présenter au moins trois fenêtres disposées de façon similaire (même rang, écart horizontal normalisé au plus égal à 0,12), un autre indice distinctif et aucune contradiction relevée sur la façade ou le toit. Seul le meilleur couple compte. Des photos répétées ne cumulent aucun point. Les autres vues peuvent montrer une façade différente. Le moteur ne vérifie pas la cohérence entre toutes les vues.

La vue doit être orientée vers la cible à 50 m au plus, sans partage détecté par identifiant ou miniature entre pistes analysées. Le départage exige des pistes proches (écart maximal de trois points), toutes comparables, sans analyse partielle, égalité tronquée ou adresse publiée dans ce groupe. Une vue peut encore représenter un voisin.

## Vérification hors ligne

Depuis la racine avec Node 22.15 ou supérieur, utiliser des fichiers locaux exclus du dépôt.

```sh
node --experimental-strip-types --test tests/rapprochement.test.mjs
node --experimental-strip-types benchmarks/vision/rapprochement.mjs --paires < scores.log
node --experimental-strip-types benchmarks/vision/rapprochement.mjs < cas.jsonl
```

Le mode paires utilise les sorties de Signature.java, une par image distincte. Il simule une caméra favorable. Sur 14 photos de façades du lot Ouest, 3 des 91 couples sont comparables et aucun ne présente de concordance forte. Ces couples ne sont pas annotés comme montrant le même bien ou des biens différents. Cette mesure décrit la couverture du filtre.

Pour mesurer le classement, fournir par ligne un objet contenant les champs suivants.

- `cible` désigne la parcelle vérifiée indépendamment par un identifiant pseudonyme unique par bien.
- `candidats` contient les Candidate dans l’ordre initial, y compris les pistes hors du lot visuel.
- `album` contient les Reference de l’annonce et `dossiers` associe chaque identifiant à un Dossier de src/geo/rapprochement.ts (statut et vues avec photo et scene).
- `publishedId` est facultatif. Le renseigner seulement si la recherche connaissait déjà l’adresse publiée.

Retirer les JPEG, coordonnées, adresses et liens réels. Remplacer les identifiants et miniatures par des jetons stables en conservant les doublons. Séparer les biens utilisés pour régler les seuils de ceux utilisés pour évaluer les résultats. Publier uniquement les totaux.

Diviser avant3 et apres3 par cas, en conservant les cibles hors liste parmi les échecs. Examiner les entrées, sorties et égalités à la troisième place. Le comptage retient strictement trois places dans l’ordre retourné. Une amélioration sur les tests synthétiques ne mesure pas la précision sur des annonces réelles.
