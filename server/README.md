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

### V0.5 — assistant d'annonces (préversion)

`POST /v1/assistant/annonce` accepte `{"texte":"…"}` (maximum 6 000 caractères). Il
ne récupère aucun URL et ne cherche aucune adresse : Workers AI choisit des extraits
littéraux de l'annonce, filtrés côté serveur et côté app. L'utilisateur valide les
critères. Les e-mails, liens et téléphones de format courant sont retirés ; ne pas
envoyer de données personnelles. Pas de stockage volontaire du texte dans le Worker.

Le service est désactivé par défaut (`AI_ENABLED = "false"`). Le mode local fonctionne
sans modification du Worker existant. Avant activation : vérifier disponibilité et
coût du modèle, l'usage des données par le fournisseur, protéger la route avec une
authentification adaptée et fixer un budget d'inférence. Les deux limites
`AI_RATE_LIMITER` et `AI_GLOBAL_LIMITER` sont des limites Cloudflare par emplacement :
elles réduisent l'abus mais ne garantissent pas un plafond global de dépense.
Vérifier que les namespace IDs sont libres dans le compte avant déploiement.
Tester d'abord sur un Worker de préproduction. Ne pas mettre de secret dans l'app.
Voir https://developers.cloudflare.com/workers-ai/configuration/bindings/ et
https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/.

Tests locaux : `node --experimental-strip-types --test tests/*.test.mjs` depuis la racine.
Les tests du modèle utilisent une réponse simulée ; un test réel est nécessaire
avant activation. La BAN confirme une adresse, jamais le lien avec une annonce.
