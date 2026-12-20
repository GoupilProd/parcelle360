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

## Résultats du modèle quantifié sur l’extension CMP

Appariement un à un de même classe, intersection sur union d’au moins 0,5. Mesure Python sur l’ensemble des boîtes après filtrage, avant regroupement par niveau dans l’interface.

| Ouverture | Correctes | Fausses alertes | Manquées | Précision | Rappel |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fenêtre | 3 949 | 1 093 | 3 874 | 78,3 % | 50,5 % |
| Porte | 19 | 25 | 205 | 43,2 % | 8,5 % |

Seulement deux vues sur 228 ont toutes les fenêtres correctement localisées sans fausse alerte. Les portes restent des suggestions et ne participent à la comparaison géométrique que si les deux relevés sont confirmés. Des entrées multiples peuvent rendre le regroupement ambigu. La rangée visible la plus basse peut être un étage. Le relevé manuel couvre trois niveaux.

Les vues CMP redressées représentent souvent des immeubles. Ces mesures ne renseignent ni la précision de localisation cadastrale ni les performances en conditions réelles. Avant toute influence sur le classement, évaluer sur des paires annonce et rue autorisées avec parcelle connue, des voisins similaires et des vues masquées ou obliques. Séparer les bâtiments entre lots et mesurer les erreurs de rapprochement, les abstentions, le temps et la mémoire sur téléphone Android.
