# parcelle360

Application mobile (Android d'abord, iPhone ensuite) pour explorer les terrains en France à partir des données publiques :
cadastre, bâti, zonage du PLU, risques, diagnostics énergétiques, et estimer le potentiel constructible d'une parcelle.

## Ce que fait l'appli

- **Carte** IGN (plan ou photo aérienne) avec le cadastre par-dessus, bouton « Me localiser ».
- **Calques** sur la carte : potentiel constructible de chaque parcelle, prix de vente au m² (DVF), zonage du PLU, zones inondables.
- **Recherche** d'une adresse, d'une commune ou d'une parcelle (« Rennes AB 123 », « 35238 AB 123 »).
- **Toucher un terrain** : surface, surface bâtie, surface libre, zone du PLU.
- **Fiche parcelle** avec onglets En bref, Mon projet, Relief, Cadastre, Urbanisme, Risques, Énergie (DPE), Ventes (DVF).
- **Mon projet** : parcours guidés (achat, terrain, construction, extension, division, rénovation, location). Objectif mémorisé sur l'appareil, accès aux informations pertinentes, proximité des voies, orientation et durée du jour astronomique, implantation rectangulaire interactive, carnet de bâtiments BDNB et simulation locative à partir de valeurs saisies.
- **Courbes de niveau estimées** : calque à fort zoom, interpolation à partir d'une grille RGE ALTI ; ne remplace pas un relevé de terrain. Le résultat ne comble jamais les altitudes manquantes.
- **Relief** : dimensions cadastrales, dénivelé d’après des points RGE ALTI, coupe A–B tracée à l’intérieur de la parcelle, profil et pente moyenne le long de la coupe. Chargement à la demande ; couverture partielle explicitement signalée.
- **Ventes et estimation** : prix médian au m² autour d'un bien, évolution par année, ventes récentes, fourchette d'estimation.
- **Potentiel constructible** : emprise encore possible selon un taux d'emprise ajustable (hypothèse par type de zone).
- **Division parcellaire** : 2 à 4 lots, orientation et taille de la limite réglables, contrôle des bâtiments coupés.
- **Mesure** de distances et de surfaces sur la carte.
- **Favoris** enregistrés sur le téléphone, sans compte.
- **Recherche de ventes par critères** (type, surfaces, pièces, prix maximum) autour d'une commune ou d'une adresse.
- **Alertes** : recherches enregistrées, relancées à chaque ouverture de l'appli, avec les nouvelles ventes signalées.
- **Permis de construire à proximité** (même section cadastrale ou même rue) dans l'onglet Urbanisme.
- **Assistant foncier** : résumé, points de vigilance, potentiel, prix et DPE expliqués à partir des données chargées.
- **Rapport PDF** de la parcelle, à enregistrer ou envoyer depuis le menu de partage.
- **Bâtiments en 3D** (bouton « 3D » de la carte) : hauteurs BD TOPO, couleur selon l'usage, carte inclinée.
- **Comparateur** : jusqu'à 3 parcelles côte à côte (Favoris → Comparer, ou depuis la fiche).
- **Retrouver la parcelle d'une annonce** (onglet Annonce, au centre) : on colle le texte d'une annonce (Leboncoin…), l'appli lit la commune et les surfaces et cherche les parcelles du cadastre qui correspondent (surface du terrain, puis bâti comparé à la surface habitable). On peut aussi partager l'annonce depuis l'appli Leboncoin (Partager → Parcelle360) ou coller son lien : elle s'ouvre dans une fenêtre de navigation intégrée, et le bouton « Relever les chiffres » ne garde que les chiffres utiles et la ville (une seule page, à la demande, jamais en arrière-plan). Le tri se fait dans la page : ni le descriptif, ni les photos, ni le vendeur n'en sortent, aucune rubrique n'est dépliée à la place de la personne, et ce contenu n’est envoyé nulle part.

## Sources de données (gratuites, sans clé, Licence Ouverte 2.0)

| Donnée | Service |
| --- | --- |
| Fonds de carte, photos aériennes, cadastre (tuiles) | Géoplateforme IGN, `data.geopf.fr/wmts` |
| Adresses (recherche, adresse la plus proche) | Géoplateforme IGN, `data.geopf.fr/geocodage` |
| Parcelles (géométrie, surface) | API Carto IGN, `apicarto.ign.fr/api/cadastre` |
| Bâtiments (emprise, hauteur) | BD TOPO via WFS Géoplateforme, `data.geopf.fr/wfs` |
| Altitudes, coupe et relief | RGE ALTI® (IGN), [API de calcul altimétrique](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/calcul-altimetrique/) Géoplateforme |
| Voirie (proximité de l’axe) | BD TOPO IGN, WFS Géoplateforme |
| Groupes de bâtiments | [BDNB, CSTB](https://docs.bdnb.io/api/accueil/api_bdnb.html), API par parcelle |
| Zonage PLU | API Carto IGN, `apicarto.ign.fr/api/gpu` |
| Risques | Géorisques, `georisques.gouv.fr/api/v1` |
| Zones inondables (calque) | Géorisques, WMS `georisques.gouv.fr/services` (EAIP, surfaces inondables TRI) |
| DPE | ADEME, `data.ademe.fr` (jeu `dpe03existant`) |
| Permis de construire | Sitadel (SDES), API DiDo `data.statistiques.developpement-durable.gouv.fr` |
| Photos de rue (annonce) | Panoramax, `api.panoramax.xyz` (photos sous licences libres, auteur affiché) |
| Ventes (DVF) | [fichiers DVF géolocalisés](https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees), un par commune et par année, lus directement par le téléphone (`src/api/ventes.ts`, `src/geo/dvf.ts`) et gardés 30 jours. Conditions de réutilisation : pas de ré-identification, pas d'indexation par les moteurs de recherche |

Aucun nom de propriétaire n'est affiché.

## Tester sur un téléphone Android

À chaque envoi de code sur GitHub, l'appli est fabriquée automatiquement (onglet **Actions**) puis publiée
sur la page **Releases** du dépôt, sous le nom `parcelle360.apk`. Sur le téléphone : télécharger le fichier,
l'ouvrir, autoriser l'installation depuis le navigateur si Android le demande.

## Pour les développeurs

Stack : Expo (SDK 58) + React Native, MapLibre React Native, TypeScript. La carte MapLibre demande une
« development build » : l'appli ne fonctionne pas dans Expo Go.

```bash
npm install
npx tsc --noEmit                # vérification des types
npx expo prebuild -p android    # génère le projet Android
npx expo run:android            # lance sur un émulateur ou un téléphone branché
```

Organisation du code :

- `src/api/` : appels aux services publics (un fichier par source).
- `src/geo/` : calculs de surfaces, division de parcelle, potentiel constructible.
- `src/screens/` : écrans (carte, fiche, division, recherche, favoris…).
- `src/state/` : favoris et chargement des données d'une parcelle.
- `server/` : petit serveur Cloudflare Worker. Sa route de ventes n'est plus utilisée que par les versions antérieures à 0.14.0 (voir son README).
- `assets/glyphs/` : lettres de la carte, fabriquées par `scripts/lettres-carte.py` et copiées dans l'appli Android par `plugins/lettres-carte.js`.
- `src/screens/Confidentialite.tsx` : à relire à chaque service ajouté.

### Limites des outils de projet

- Implantation et voirie : géométrie uniquement, ne déterminent pas les droits de passage, les limites bornées, les servitudes ou la constructibilité.
- Lumière du jour : estimation astronomique aux solstices, pas de calcul des ombres réelles ni du rayonnement solaire.
- BDNB : données associées à des groupes de bâtiments, couverture variable. Les diagnostics du logement doivent être vérifiés.
- Budget locatif : calcul arithmétique sur les hypothèses saisies ; pas de recommandation et pas de prévision de loyer, de crédit ou d'impôts.
- Les objectifs de projets sont mémorisés localement, pas de compte ni de synchronisation distante dans cette version.
