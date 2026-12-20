# Reconnaissance locale de scènes immobilières

Prototype Android sur la branche de travail de la version 0.13.0. Aucun changement de classement, de Worker, de compte ou d'IA distante. La reconnaissance de scène traite une photo à la fois. Elle ne localise pas les objets dans l'image et n'identifie aucun bien.

## Parcours dans l'application

Dans la galerie des résultats d'une recherche de maison, sélectionner jusqu'à cinq photos sur l'appareil. Les JPEG réduits sont gardés en mémoire pendant la recherche. Choisir une vue avec le détail au centre. L'utilisateur déclenche séparément le téléchargement du modèle, l'analyse locale et la comparaison de rue. Le téléchargement de 89 117 001 octets contacte Hugging Face et son hébergeur, sans envoyer la photo. Il s'ajoute à la bibliothèque native ONNX Runtime distribuée dans l'application. Le fichier est conservé dans le cache privé, vérifié par taille et SHA-256 avant installation et supprimable. Une purge du cache peut imposer un nouveau téléchargement. Le retrait des photos et celui du modèle sont indépendants.

L'analyse sur l'appareil produit au maximum un indice général, modifiable pour le garage, et deux hypothèses distinctes de toiture. Voir [Façades et toitures](ARCHITECTURE.md). Les observations restent dans la recherche et ne réentraînent aucun modèle. Panoramax conserve sa comparaison d'étiquettes ML Kit et peut montrer une maison voisine. Les services de cartographie existants continuent à utiliser les coordonnées de la parcelle.

Quand une annexe ou un abri est suggéré, la fiche peut afficher une emprise complémentaire issue des bâtiments IGN déjà chargés. On exige une seule emprise résidentielle de référence, au moins 90 % de chaque emprise dans la parcelle et des rectangles englobants distants d'au moins un mètre sur un axe. On retient la plus grande emprise secondaire d'au moins 6 m², plus petite que la référence et sans étiquette résidentielle principale. Il s'agit de la partie de l'emprise dans la parcelle. La règle peut manquer deux bâtiments séparés, notamment en biais. Une dépendance n'est jamais assimilée automatiquement à un garage. Aucune piscine n'est confirmée sur le cadastre par ce module.

## Méthode

[CLIP ViT-B/32](https://huggingface.co/openai/clip-vit-base-patch32) préentraîné, [conversion ONNX Xenova](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523), [ONNX Runtime](https://onnxruntime.ai/docs/get-started/with-java.html) 1.22.0. Aucun ajustement des poids sur les photos. Le modèle texte sert uniquement hors application à préparer onze repères de scène et dix repères pour la toiture. Seuls ces repères quantifiés et le moteur sont embarqués. Le téléphone charge le modèle visuel facultatif. Le recadrage carré central en 224 × 224 et la normalisation RGB sont effectués sur l'appareil.

La comparaison des onze repères de scène utilise les similarités cosinus et s'abstient si le meilleur score est inférieur à 0,28 ou l'écart au deuxième inférieur à 0,015. Ce sont des seuils exploratoires choisis après examen de 69 illustrations. Un plan d'eau, un jardin, un intérieur ou la classe de rejet en tête ne donnent pas de suggestion. Aucune probabilité d'identité ne se déduit de ces valeurs.

## Essai du 20 décembre 2026

140 fichiers JPEG distincts d'illustrations publiques Wikimedia Commons, repérés via des articles thématiques Wikipédia en anglais (69 pour la mise au point), puis en français et allemand (35 et 36 pour le contrôle). Aucun fichier photo ni texte d'annonce n'est incorporé. Les 71 illustrations de contrôle ont été regroupées manuellement par sujet principal. Parmi elles figurent des bassins publics, des vues anciennes, des constructions atypiques et des prises de vue partiellement masquées. Les thèmes ont été choisis à l'avance. Il ne s'agit ni d'un échantillon représentatif des annonces françaises ni d'un test en aveugle.

| Sujet de contrôle | Suggestions de la famille attendue | Images |
|---|---:|---:|
| Piscine | 12 | 14 |
| Garage ou abri automobile | 6 | 15 |
| Cabane, abri ou pavillon de jardin | 5 | 12 |
| Autres scènes | Non évaluées par sous-catégorie | 30 |

Sur les 71 vues, 44 abstentions et 27 suggestions, dont deux pour des panneaux, une pour un balcon, une pour une maison. La classe « autre » regroupe les sujets hors des trois familles étudiées. Ces résultats ne mesurent ni la précision sur une annonce complète ni une progression du rang cadastral. Aucun apprentissage sur les photos. Les mesures utilisent le moteur Java sur ordinateur, avec redimensionnement bilinéaire Java2D. Le décodage et la compression Android peuvent modifier les réponses.

## Reproduction sur un lot autorisé

Prendre les fichiers tokenizer.json et onnx/text_model_quantized.onnx du dépôt Xenova à la révision indiquée et les placer côte à côte dans un répertoire privé. Pour régénérer les repères avec Python 3.12, utiliser tokenizers 0.21.4, numpy 2.5.5 et onnxruntime 1.32.0. La sortie a été comparée octet par octet au fichier embarqué. Vérifier également l'empreinte du modèle visuel selon VisionLocale.java.

Pour mesurer un nouveau lot avec le JDK 17 ou supérieur, renseigner ORT et JSON avec les chemins des JAR de bureau com.microsoft.onnxruntime/onnxruntime 1.22.0 et org.json/json 20240303. Placer les JPEG préorientés dans des sous-dossiers nommés piscine, garage, annexe et autre. Utiliser une classe principale par image. Les scores intermédiaires sont transmis directement à Node, sans nom de fichier.

```sh
P=modules/lecture/android/src/main
D=$(mktemp -d)
python3 benchmarks/vision/reperes.py "$MODELES" > "$D/reperes.json"
cmp "$D/reperes.json" "$P/assets/indices-clip.json"
javac -cp "$ORT:$JSON" -d "$D" "$P/java/fr/parcelle360/lecture/Scene.java" benchmarks/vision/Evaluer.java
set -o pipefail
java -cp "$D:$ORT:$JSON" fr.parcelle360.lecture.Evaluer "$MODELES/vision_model_quantized.onnx" "$P/assets/indices-clip.json" "$PHOTOS" | node --experimental-strip-types benchmarks/vision/evaluer.mjs
```

Avant une livraison, vérifier la compilation Gradle complète, le poids installé sur les deux architectures ARM, le téléchargement interrompu puis relancé, le mode avion après installation, la suppression du cache, la rotation des JPEG, la mémoire et le temps de calcul sur plusieurs téléphones. Contrôler les licences et conditions de redistribution, puis réaliser une évaluation indépendante sur des annonces autorisées avec annotations multiples. Conserver le classement actuel pendant cette validation.
