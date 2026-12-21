# Comparaison de plusieurs vues et contexte du bâti

Sur demande dans la comparaison photo, la cible est un point intérieur du bâtiment résidentiel lorsque le plan IGN permet d’en isoler un. Le point de référence de la parcelle sert de repli. La galerie conserve son aperçu de proximité.

## Prises de vue

La recherche lit une page de 30 résultats au maximum par emprise Panoramax. Elle commence dans un carré de 30 m de demi-côté, puis élargit à 100 m si elle ne dispose pas de trois points de vue distincts. Les résultats restent limités à 100 m. Ce n’est pas un inventaire exhaustif. Le cache mémoire dure cinq minutes. Actualiser relance la recherche.

La direction vers la cible est comparée à view:azimuth. Si le champ de vision est renseigné dans pers:interior_orientation, la marge de présélection est de 8° au-delà du demi-champ. Sinon, le seuil exploratoire est de 55°. Aucune orientation de façade n’est déduite des panoramas à 360°, des azimuts manquants ou des vues à moins de 3 m. Les images panoramiques ne sont pas redressées.

La sélection combine distance, écart angulaire et diversité des directions. Elle évite les identifiants ou miniatures identiques et les prises de vue espacées de moins de 4 m. Trois images au maximum sont traitées successivement sur le téléphone. La première disponible est affichée pendant le calcul. Les ouvertures et les étiquettes de bâtiment servent à privilégier une image exploitable. Les repères manuels restent propres à chaque vue. Aucun score immobilier n’est modifié.

## Voisinage

La requête indépendante à la BD TOPO IGN utilise un rayon de 40 m. Le calcul écarte les bâtiments dont l’emprise intersecte en surface la parcelle étudiée et ceux de moins de 12 m². Il déduplique les identifiants. Il présente au plus trois bâtiments, avec direction, distance entre points représentatifs et hauteur si disponible. Une réponse tronquée est signalée comme indisponible.

La gauche et la droite sont théoriques par rapport à la direction caméra-cible. Elles ne sont proposées que dans la partie assurément commune des champs estimés. Un bâtiment proche de l’axe, au moins 4 m devant la cible, peut constituer un masque. Il n’y a ni simulation des lignes de vue en 3D ni identification visuelle certaine d’un bâtiment voisin.

## Contrôle du 21 décembre 2026

À Rennes, essai sur un point public et un rectangle synthétique pour vérifier l’exclusion spatiale. Les deux recherches Panoramax ont retourné 6 puis 30 entrées, avec recoupements possibles. Trois vignettes ont été téléchargées, à 39, 59 et 43 m. Des ouvertures ont été proposées mais aucune signature exploitable n’est ressortie du contrôle Java sur ordinateur sans ML Kit. Sur huit géométries IGN reçues, deux ont été retenues, à 35 et 36 m. Aucune image ni donnée d’annonce n’est publiée.

Relancer les tests hors ligne avec Node 22.15 ou plus récent et la commande suivante.

```sh
node --experimental-strip-types --test tests/angles-rue.test.mjs
```

Avant déploiement, vérifier les temps et la mémoire sur Android et comparer la vue la plus proche aux trois vues proposées sur un lot indépendant de parcelles connues. Mesurer la présence réelle de la bonne façade parmi les vues retenues, les erreurs sur maisons voisines, les abstentions et les zones sans couverture.
