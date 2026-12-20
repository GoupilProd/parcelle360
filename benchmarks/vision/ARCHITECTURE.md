# Façades, toitures et contours des bâtiments

Prototype Android évalué sur ordinateur le 20 décembre 2026. Aucune modification du score, des vingt résultats ni du serveur. Aucun nouveau modèle à télécharger si le modèle de la branche photo est déjà en cache.

## Fenêtres et porte

Dans la galerie, choisir une vue extérieure puis demander la comparaison Panoramax. Si une vue de rue est disponible, ouvrir « Comparer les fenêtres ». Choisir le niveau et toucher le centre de chaque ouverture de la même façade. Le bouton Porte marque une seule porte principale. Un nouveau relevé de porte remplace le précédent. Les repères de l'annonce suivent sa photo en mémoire. Ceux de la rue sont propres à la comparaison en cours.

Le relevé est manuel. Le calcul compare les nombres de fenêtres au rez-de-chaussée, au premier et au deuxième étage. Une fois les deux relevés déclarés complets, les centres sont ordonnés de gauche à droite par niveau et normalisés par les deux abscisses extrêmes communes à tous les étages d'une même photo. La position de la porte participe uniquement si elle figure des deux côtés. L'écart horizontal maximal toléré est de 12 % de la largeur entre repères extrêmes. On exige au moins trois repères et une étendue horizontale d'au moins 15 % de l'image. Seuils exploratoires, pas de mesure de probabilité.

Un recadrage modéré conservant les mêmes ouvertures et un changement d'échelle sont tolérés. La comparaison ne corrige ni la perspective ni une inversion miroir. Pour une vue de biais, tronquée, obstruée ou ne montrant pas la même façade, garder le relevé incomplet. Les maisons en série peuvent partager la même disposition. Les étages sont fournis par l'utilisateur, pas inférés de la hauteur des points.

## Emprise et vue aérienne

Le contour complet du bâtiment principal est conservé si un seul volume résidentiel d'au moins 15 m² dans la parcelle est retenu par la règle existante de recouvrement à 90 %. Les polygones avec trous, multiples parties ou plus de 200 points ne sont pas interprétés. L'analyse travaille en mètres dans un plan local. Elle simplifie les sommets quasi alignés à 25 cm près et recherche quatre, six ou huit angles proches de 90° à 12° près. Les côtés doivent mesurer au moins 1,5 m. Les côtés adjacents à un angle rentrant doivent représenter au moins 18 % de l'étendue suivant leur axe. Pour un U, les deux angles rentrants doivent être consécutifs, ce qui exclut notamment les plans en T et Z.

La présence d'une annexe IGN plus petite, d'au moins 6 m² et avec deux mètres de bord proche à 30 cm près, signale une annexe potentiellement accolée. Ce test ne détermine ni sa fonction ni la date d'une extension. Le contour seul ne permet pas de dater les travaux.

À la demande, le bouton de vue aérienne envoie à la Géoplateforme IGN une boîte englobante centrée sur le bâtiment. Le fond WMS ORTHOIMAGERY.ORTHOPHOTOS et le dessin partagent une projection EPSG:3857 et le même cadrage carré de 512 pixels. Le tracé se masque pour vérifier les décalages de perspective. Il ne s'agit pas d'une segmentation automatique de l'orthophotographie.

### Mesure de couverture des données

Trois extraits WFS BD TOPO de 1 000 objets chacun, sans tirage aléatoire. Traitement de chaque bâtiment isolément, sans filtrage parcellaire. Les effectifs mesurent les réponses de l'algorithme, pas leur exactitude.

| Secteur | Résidentiels | Rectangle | L | U | Sans classe | Non traités |
|---|---:|---:|---:|---:|---:|---:|
| Rennes | 431 | 115 | 71 | 1 | 241 | 3 |
| Toulouse | 497 | 119 | 52 | 9 | 295 | 22 |
| Lyon | 612 | 156 | 27 | 4 | 387 | 38 |

Pour rejouer, utiliser le service WFS 2.0.0 de data.geopf.fr, couche BDTOPO_V3:batiment, SRSNAME CRS:84, COUNT 1000, avec les fenêtres longitude/latitude indiquées ci-dessous. Les sources évoluent. Conserver les GeoJSON en privé.

- Rennes, −1.69, 48.09, −1.67, 48.12
- Toulouse, 1.425, 43.58, 1.455, 43.61
- Lyon, 4.83, 45.74, 4.86, 45.77

```sh
node --experimental-strip-types benchmarks/vision/plans.mjs rennes.json toulouse.json lyon.json
```

## Toiture

L'attribut materiaux_de_la_toiture relève de la [BD TOPO IGN, p. 75](https://geoservices.ign.fr/sites/default/files/2025-01/DC_BDTOPO_3-4.pdf#page=75) et du [code Dmatto](https://doc-datafoncier.cerema.fr/doc/ff/pb60_pevdependances/dmatto). Deux matériaux sont possibles. Un code absent ou indéterminé ne confirme rien. Une couverture métallique ne permet pas d'identifier le métal particulier. L'application attend une confirmation manuelle du matériau avant de signaler une compatibilité ou un point à vérifier.

Le modèle local existant calcule le vecteur visuel une fois. Deux groupes de cinq descriptions supplémentaires testent le matériau et la silhouette, chacun avec une classe de rejet. Les onze repères initiaux sont inchangés. Pour le matériau on exige une similarité de 0,275 et un écart de 0,012 au deuxième choix. Pour la silhouette, 0,26 et 0,014. Dans les deux cas, le meilleur score doit dépasser de 0,008 la meilleure scène générale.

Mise au point sur 63 illustrations thématiques de Wikimedia Commons et reprise des 140 images précédentes. Contrôle séparé sur 77 autres fichiers sources distincts repérés dans des articles en français et allemand, après retrait des doublons de noms de fichiers et des images déjà utilisées. Les vues incluent des détails, dessins et matériaux isolés. Le moteur Java sur ordinateur a émis 11 hypothèses de matériau et 5 de silhouette, dont une image avec les deux, soit 15 images avec proposition et 62 abstentions. Des fragments d'ardoise et une illustration ancienne ont suscité des suggestions. La présence effective du toit sur la photo reste à vérifier. Ces volumes ne mesurent pas une précision sur les biens en vente.

Pour compter les suggestions sur de nouvelles images privées, reprendre le protocole de [reproduction Java](README.md) et utiliser benchmarks/vision/toitures.mjs à la place de benchmarks/vision/evaluer.mjs. Avant diffusion, contrôler sur appareil le positionnement tactile, les images panoramiques, la gestion du cache et l'accessibilité. Tester les rapprochements sur des paires de façades annotées indépendamment et sur des maisons voisines de même style.
