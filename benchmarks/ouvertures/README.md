# Détection expérimentale des ouvertures

Le modèle local travaille sur une photo à la fois. Il est indépendant du modèle optionnel de scène et ne modifie aucun score de parcelle. La photo choisie reste sur le téléphone. La recherche Panoramax reste volontaire et utilise la position de la parcelle. Les repères ne sont pas transmis.

## Données et droits

[Base CMP](https://cmp.felk.cvut.cz/~tylecr1/facade/) de Radim Tyleček et Radim Šára, *Spatial Pattern Templates for Recognition of Objects with Regular Structure*, GCPR 2013, CC BY-SA. Voir aussi la [notice des poids](../../modules/lecture/android/src/main/assets/facade-NOTICE.txt) livrée dans l’application. Les images ne sont pas redistribuées.

Depuis ce répertoire, placer les deux archives CMP sous les noms suivants.

| Fichier | SHA-256 |
| --- | --- |
| base.zip | 5cff59b2156dad44e00777ee43960357b44c1522bd2f8701e52bc6026305a29a |
| extended.zip | 071c16c53732bb19f2d5ee294af4507b3e2ff0244909cdccad755fc51a57130b |

La coordonnée XML x représente la ligne, y la colonne. Tri par chemin dans la base, indices à partir de zéro, multiples de sept en validation. Les 324 images restantes fournissent 10 921 annotations pour 2 800 lots de 16 recadrages. Les 54 vues de validation servent au choix des seuils. Les 228 vues de l’extension sont réservées au contrôle final.

## Reproduction

Environnement CPU avec PyTorch 2.7.1, NumPy 2.5.5, opencv-python-headless 4.11, ONNX 1.17 et ONNX Runtime 1.32. Les résultats peuvent varier selon le matériel et le redimensionnement. Pour contrôler le modèle distribué sans réentraînement, décoder directement facade.b64 en facade.onnx et exécuter la dernière commande.

```sh
python3 train.py
python3 export.py step2800.bin
python3 mesure.py validation
python3 mesure.py test .45
```

Le fichier ONNX décodé de 47 170 octets a pour SHA-256 `18202ffe39c344be44278b5cef824ab5bd450ee3a2a59c2f9bbcb29099c80d28`. L’entrée est une image monochrome de 384 × 384 pixels avec conservation du rapport et marges grises. La grille de sortie a un pas de huit pixels. La suppression des doublons utilise un seuil de recouvrement de 0,35 et conserve au plus 80 boîtes. Le seuil de score de 0,45 a donné sur validation une précision de 85 % pour les fenêtres et de 38,2 % pour les portes. Il ne représente pas une probabilité.

## Référence à une passe du modèle quantifié sur l’extension CMP

Appariement un à un de même classe, intersection sur union d’au moins 0,5. Mesure Python sur l’ensemble des boîtes après filtrage, avant regroupement par niveau dans l’interface.

| Ouverture | Correctes | Fausses alertes | Manquées | Précision | Rappel |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fenêtre | 3 949 | 1 093 | 3 874 | 78,3 % | 50,5 % |
| Porte | 19 | 25 | 205 | 43,2 % | 8,5 % |

Seulement deux vues sur 228 ont toutes les fenêtres correctement localisées sans fausse alerte. Les portes restent des suggestions et ne participent à la comparaison géométrique que si les deux relevés sont confirmés. Des entrées multiples peuvent rendre le regroupement ambigu. La rangée visible la plus basse peut être un étage. Le relevé manuel couvre trois niveaux.

Les vues CMP redressées représentent souvent des immeubles. Ces mesures ne renseignent ni la précision de localisation cadastrale ni les performances en conditions réelles. Avant toute influence sur le classement, évaluer sur des paires annonce et rue autorisées avec parcelle connue, des voisins similaires et des vues masquées ou obliques. Séparer les bâtiments entre lots et mesurer les erreurs de rapprochement, les abstentions, le temps et la mémoire sur téléphone Android.

## Vérification par reflet horizontal

Le prototype fait deux inférences dans la même session ONNX avec les mêmes poids. La seconde porte sur la photo retournée, sans déplacer les marges. Après suppression des doublons dans chaque vue, chaque fenêtre de la première passe cherche la meilleure boîte réfléchie avec un recouvrement supérieur à 0,35. Deux fenêtres concordantes donnent une boîte moyenne et un seuil moyen de 0,42. Une fenêtre isolée doit atteindre 0,51. Un reflet ne vote qu’une fois et ne crée jamais une ouverture à lui seul. Les portes restent à 0,45 sur la vue originale. Cette vérification ne valide ni une façade complète ni une adresse.

### Contrôle exploratoire dans l’Ouest

Le manifeste ouest.json donne les liens vers les fiches Wikimedia Commons avec crédits et licences, l’empreinte des vignettes de 500 pixels et un relevé manuel indicatif. Aucune photo n’est incluse ou utilisée pour apprendre les poids. Choix visuel de 14 vues parmi 54 vignettes de catégories de maisons de Bretagne et de Loire-Atlantique avant prédiction. Il inclut des volets fermés, des vues obliques, des occultations et une ruine. Il ne représente pas les annonces immobilières.

Chaque boîte est définie par les bords gauche, haut, droit et bas sur une grille de 340 par 340. Le modèle reçoit la photo entière. Seules les prédictions centrées dans la zone annotée sont comptées. Le relevé vise les ouvertures verticales visibles du bâtiment choisi, y compris les fenêtres à volets fermés et hors fenêtres de toit. Les limites et usages des baies occultées restent incertains. Une seconde annotation indépendante serait utile.

```sh
python3 -m unittest test_miroir
python3 -c "import base64,pathlib as p; p.Path('facade.onnx').write_bytes(base64.b64decode(p.Path('../../modules/lecture/android/src/main/assets/facade.b64').read_bytes()))"
python3 ouest.py --download facade.onnx
python3 mesure.py test --miroir
```

Le téléchargement des vignettes concerne seulement le banc d’essai et vérifie leur empreinte. Sans cette option, les fichiers photos/ID.jpg doivent déjà être présents. La dernière commande utilise extended.zip.

| Vues | Traitement | Fenêtres correctes | Fausses alertes | Ratées | Précision | Rappel | Vues exactes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ouest, 14 | Simple | 42 | 10 | 24 | 80,8 % | 63,6 % | 1 |
| Ouest, 14 | Miroir | 46 | 13 | 20 | 78,0 % | 69,7 % | 2 |
| CMP, 228 | Simple | 3 949 | 1 093 | 3 874 | 78,3 % | 50,5 % | 2 |
| CMP, 228 | Miroir | 4 325 | 1 207 | 3 498 | 78,2 % | 55,3 % | 3 |

Le relevé des fenêtres est exact si toutes les boîtes attendues sont appariées sans fausse alerte. Aucune des dix portes de l’Ouest n’a été retrouvée. Les résultats CMP pour les portes sont inchangés. Ces lots ayant servi à comparer des variantes, il faudra un nouveau test indépendant avant généralisation.

Le détecteur Java sur ordinateur a donné les mêmes totaux sur l’Ouest. Médiane indicative de 15,3 ms en simple et 17,7 ms en miroir, sur trois passages des 14 photos après un passage de chauffe, hors décodage et redimensionnement. Le démarrage à froid et les performances Android restent à caractériser.

### Variantes écartées

Une poursuite de l’apprentissage avec inclinaisons, compressions horizontales et masques synthétiques pendant 1 600 lots a donné 42 fenêtres correctes et 16 fausses alertes dans l’Ouest. Pour reproduire cette expérience après le premier entraînement, exécuter `python3 train.py step2800.bin`, puis exporter step1600.bin dans un répertoire de travail distinct. Ces poids ne sont pas livrés. Une variante miroir plus stricte à 0,45 et 0,60 a trouvé 39 fenêtres avec 11 fausses alertes dans l’Ouest.
