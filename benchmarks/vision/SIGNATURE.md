# Signature architecturale expérimentale

La fiche rassemble les observations de la photo sélectionnée, les équipements possibles de l’album et les indications du bâti IGN de la parcelle active. Elle ne modifie aucun classement. Une correspondance entre deux vues ne prouve pas qu’elles montrent la même maison.

## Comportement

- Sans modèle de scène, la fiche peut déjà décrire les rangées de fenêtres et la teinte autour des baies. Elle exploite aussi les étiquettes locales de brique ou de bardage si elles ne contredisent pas le modèle.
- Après installation volontaire du modèle de 89 Mo, l’album est analysé séquentiellement. Les nouvelles photos sont ensuite traitées à la sélection. Aucun téléchargement du modèle ne se déclenche sur la seule sélection.
- La recherche Panoramax reste volontaire. Une vue déjà chargée et ses corrections restent disponibles pendant la navigation dans le même album sur la même parcelle. Actualiser, vider l’album ou changer de parcelle efface cette comparaison. La photo privée et ses vecteurs ne sont jamais envoyés au service.
- Les repères des fenêtres, l’équipement écarté et le matériau contesté priment sur les hypothèses correspondantes. Retirer le modèle facultatif efface ses suggestions mais conserve les ouvertures.
- La direction d’une annexe est calculée entre les centres des rectangles englobants du bâtiment résidentiel et de l’annexe IGN. Les centres distants de moins de deux mètres sont ignorés. Une position gauche ou droite concerne uniquement le cadre photographique. Sans orientation connue, aucune conversion en direction cardinale ni assimilation d’une annexe à un garage.

## Méthode

Les 13 descriptions quantifiées supplémentaires utilisent le modèle texte et les fichiers vérifiés de reperes.py. Aucun nouvel entraînement des poids. La fonction scoresPrincipaux isole les 21 indices historiques avant classification. Trois groupes distincts proposent avec abstention un matériau de façade, une couleur de toit et un détail de toiture. Les teintes près des fenêtres exigent un accord sur au moins deux baies et 60 % des fenêtres. L’ombre, le ciel et les volets peuvent fausser ces observations.

Deux cadrages latéraux sont évalués dans la même session si le score central d’un équipement atteint 0,28. Une proposition de piscine nécessite en plus, pour préciser sa position, une plage bleue compacte et dominante dans la photo entière. Le centre de cette zone doit être compatible avec les indices latéraux pour afficher gauche ou droite. Un bassin couvert ou masqué peut passer inaperçu.

## Reproduction du contrôle sur ordinateur

Depuis la racine, avec les dépendances décrites dans le README et les fichiers des modèles locaux. Adapter le séparateur de chemins sous Windows. Les images doivent être préorientées.

```sh
python3 benchmarks/vision/details.py "$MODELES" > /tmp/details-clip.json
cmp /tmp/details-clip.json modules/lecture/android/src/main/assets/details-clip.json
J=modules/lecture/android/src/main/java/fr/parcelle360/lecture
javac -cp "$ORT:$JSON" -d "$CLASSES" "$J"/{Scene,Ouvertures,Nuance,Bassin}.java benchmarks/vision/Signature.java
java -cp "$CLASSES:$ORT:$JSON" fr.parcelle360.lecture.Signature "$MODELES/vision_model_quantized.onnx" modules/lecture/android/src/main/assets "$PHOTOS"/*.jpg | node --experimental-strip-types benchmarks/vision/signature.mjs
```

Le contrôle exploratoire du 21 décembre 2026 réutilise les 14 vues du manifeste ouest.json et les 71 illustrations de contrôle de scène. Chaque photo est traitée séparément sans étiquettes ML Kit, sans plan IGN et sans vue de rue associée. Sur 85 images, 41 fiches contiennent au moins un indice et 44 restent vides. Sur les 14 façades françaises, sept fiches contiennent au moins un indice. Deux cadrages de piscine sont proposés au centre. Aucun côté de garage ni détail de toiture n’est proposé. Les seuils ont été affinés pendant ces essais.

Ces nombres mesurent la couverture des suggestions. Ils ne mesurent ni leur exactitude ni la capacité à retrouver une parcelle. Avant publication, valider l’application Android complète, la mémoire et le temps sur appareil, les changements rapides de photos et de parcelles, puis des paires annonce et rue indépendantes incluant des maisons voisines similaires.
