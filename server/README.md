# Serveur parcelle360 (Cloudflare Worker)

Petit serveur sans base de données : il lit les ventes DVF par section cadastrale sur le service
public d'Etalab, les résume (une ligne par vente, prix au m²) et les garde en cache un jour.

- `GET /v1/ventes?lon=-1.68&lat=48.11&rayon=500&depuis=2021`

Déploiement : `npx wrangler deploy` depuis ce dossier (compte Cloudflare du projet).
Adresse en production : `https://parcelle360-api.<sous-domaine>.workers.dev`.

Les réponses portent `X-Robots-Tag: noindex` et `robots.txt` interdit l'indexation, comme
l'exigent les conditions de réutilisation de DVF.
