# Serveur parcelle360 (Cloudflare Worker)

Petit serveur sans base de données : il lit les ventes DVF par section cadastrale sur le service
public d'Etalab, les résume (une ligne par vente, prix au m²) et les garde en cache un jour.

- `GET /v1/ventes?lon=-1.68&lat=48.11&rayon=500&depuis=2021`

Déploiement : `npx wrangler deploy` depuis ce dossier (compte Cloudflare du projet).
Adresse en production : `https://parcelle360-api.<sous-domaine>.workers.dev`.

Les réponses portent `X-Robots-Tag: noindex` et `robots.txt` interdit l'indexation, comme
l'exigent les conditions de réutilisation de DVF.


### V0.3 — recherche et qualité des résultats

Les paramètres facultatifs `type`, `surfaceMin`, `surfaceMax`, `terrainMin`, `piecesMin`, `prixMax`, `parcelle`, `offset` et `limit` filtrent et paginent **avant** l'envoi de la liste. La réponse conserve les champs historiques et ajoute `page` (dont `nextOffset`) et `couverture` (sections trouvées, effectivement consultées, en erreur et indicateur de complétude). Les mutations dupliquées entre sections sont comptées une seule fois ; un prix au m² contradictoire est écarté.

Déployer le Worker avant de distribuer la nouvelle application. Les anciennes versions restent compatibles avec la première page et les statistiques. L'application refuse une recherche incomplète plutôt que d'afficher un faux résultat nul. La couverture ne garantit pas l'exhaustivité de DVF (zones non couvertes, absence de géolocalisation, dates de publication).
