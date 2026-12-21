# Environnement immédiat

La comparaison reprend les étiquettes locales du téléphone et, si le modèle facultatif est installé, 17 repères texte supplémentaires sur le vecteur CLIP déjà calculé. Aucun nouvel apprentissage des poids ni transfert d’image. Le résumé distingue la photo de l’annonce, la vue sélectionnée et les indices également proposés sur une autre vue Panoramax. Les suggestions peuvent manquer ou être erronées. Elles ne changent pas le classement.

## Contrôle exploratoire

Le manifeste abords.jsonl contient les URL et empreintes de 48 vignettes de Wikimedia Commons, et un relevé manuel indicatif. Les noms des fichiers sources sont les avant-derniers segments des URL. Les photographies ne sont pas redistribuées. Six illustrations par catégorie thématique ont été tirées parmi les fossés, chemins d’accès, clôtures, portails, chemins en gravier, haies, trottoirs et murs en pierre. Ces catégories incluent des vues atypiques et des monuments.

Les indices de référence désignent des éléments visibles, sans certitude sur le matériau ou l’usage. Les indices pairs servent au réglage et les impairs au contrôle initial. Les quatre familles de propositions sont indépendantes. Les seuils de similarité et les marges sur le second choix figurent dans src/geo/abords.ts. Les résultats par indice du modèle de scène, avant les précautions d’affichage, sont les suivants.

| Lot | Photos avec une proposition | Accord avec le relevé | Suggestions supplémentaires | Indices manqués |
| --- | ---: | ---: | ---: | ---: |
| Réglage | 8 sur 24 | 8 | 1 | 30 |
| Contrôle | 7 sur 24 | 6 | 4 | 27 |

Après examen de ces erreurs, l’interface exige une étiquette locale pour les haies et allées. Une proposition de clôture face à plusieurs fenêtres exige également cette confirmation. Sur le même lot de contrôle, sans ML Kit, il reste cinq indices sur quatre vues. Ce dernier comptage est un contrôle de fonctionnement après réglage et ne permet pas de mesurer la précision future.

Essai additionnel avec les trois vues Panoramax du contrôle précédent et les 14 façades françaises du manifeste ouest.json. Deux propositions de trottoir sont cohérentes avec les vues. Une fausse clôture sur une façade a motivé la précaution ci-dessus. Il reste à tester sur Android et sur de nouvelles annonces autorisées, en séparant les propriétés et en incluant les maisons voisines. Un carrefour, un virage ou une voie rectiligne ne sont pas validés par cet échantillon.

## Reproduction

Suivre SIGNATURE.md pour les dépendances et la compilation de Signature.java. Générer les repères avec les fichiers du modèle texte vérifiés par reperes.py. Les fichiers JPEG doivent correspondre aux empreintes du manifeste et être passés dans son ordre numérique, de 0 à 47.

```bash
python3 benchmarks/vision/abords.py "$MODELES" > /tmp/abords-clip.json
cmp /tmp/abords-clip.json modules/lecture/android/src/main/assets/abords-clip.json
java -cp "$CLASSES:$ORT:$JSON" fr.parcelle360.lecture.Signature "$MODELES/vision_model_quantized.onnx" modules/lecture/android/src/main/assets "$PHOTOS"/{0..47}.jpg | node --experimental-strip-types benchmarks/vision/abords.mjs
```

## Informations cartographiques

La comparaison volontaire déclenche une requête indépendante de voirie BD TOPO IGN, limitée à 200 tronçons et annulée au changement de parcelle. Seules certaines routes en service au niveau du sol sont considérées. La distance concerne le point de référence et la ligne de la chaussée la plus proche dans les 40 m. La largeur et le nombre de voies proviennent de cette ligne. Trois branches distinctes partageant une extrémité suggèrent un carrefour. Cette information ne prouve ni l’accès au terrain ni la visibilité depuis une photo.

Le nombre de bâtiments voisins est calculé dans le même rayon, sur les emprises hors parcelle d’au moins 12 m² selon VOISINAGE.md. Les données incomplètes ou indisponibles restent signalées. À Rennes, la requête de voirie sur le point d’essai a renvoyé six tronçons et un axe retenu à environ 22 m, avec deux voies et une largeur renseignée de 4 m.
