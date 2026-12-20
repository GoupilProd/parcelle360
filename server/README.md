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

### Isolation des services

Le Worker de production sert DVF et les routes Street View. La variable GOOGLE_STREETVIEW_ENABLED et le secret Cloudflare GOOGLE_MAPS_EMBED_KEY sont nécessaires pour la visionneuse. Conserver le secret au déploiement. Contrôler GET /v1/street-view/config et la pagination DVF avant et après bascule. Les réponses partielles ne sont pas mises en cache par le client. Au-delà de 12 sections, la couverture reste signalée comme partielle. Revenir à la version précédente si les contrôles échouent.

### Assistant d'annonces (Worker de bêta uniquement)

`POST /v1/assistant/annonce` accepte `{"texte":"…"}` (maximum 6 000 octets UTF-8). Il
ne récupère aucun URL et ne cherche aucune adresse : Workers AI choisit des extraits
littéraux de l'annonce, filtrés côté serveur et côté app. L'utilisateur valide les
critères. Les e-mails, liens et téléphones de format courant sont retirés ; ne pas
envoyer de données personnelles. Pas de stockage volontaire du texte dans le Worker.

### V0.5.1 — Worker de test isolé

La production DVF n'est pas modifiée. L'app utilise le Worker séparé
`parcelle360-ia-beta` pour l'IA distante. En cas d'erreur, les recherches
locales restent disponibles. Configuration : `wrangler.beta.toml`, désactivée
par défaut et sans URL publique. Aucun changement de forfait nécessaire pour
préparer cette configuration.

- Limite de 3 tentatives/minute par IP (par emplacement Cloudflare).
- **15 inférences réservées au total par jour UTC**, atomiquement dans un
  Durable Object SQLite dédié. Une erreur consomme également la réservation.
- Entrée limitée à 6 000 octets UTF-8 ; sortie limitée à 350 tokens.
- Mode `AI_ACCESS_MODE=private` : le secret `AI_ACCESS_CODE` (16 caractères
  minimum, aléatoire) doit être configuré dans le tableau de bord Cloudflare.
  Aucun code dans l'APK, le dépôt ou les journaux. Le code est saisi dans l'app
  uniquement si le serveur le demande. Mode open : sans code, réservé à
  une bêta limitée explicitement acceptée.
- Ne pas réinitialiser/supprimer le namespace Durable Object lors d'un
  redéploiement : cela remettrait artificiellement le compteur à zéro.
- Le plafond borne les appels de cette bêta (pas la facturation du compte
  entier). Vérifier le forfait et les autres usages Workers AI dans le tableau
  de bord. Le modèle utilisé ne nécessite pas à lui seul un abonnement payant
  à la date des essais. Ne pas activer un abonnement sans accord.

Documentation : https://developers.cloudflare.com/workers-ai/platform/pricing/ ;
https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/.

Tests locaux : `node --experimental-strip-types --test tests/*.test.mjs` depuis la racine.
Les tests de sécurité simulent le modèle ; la limite SQL est également testée
sur SQLite réel. Trois essais REST Workers AI avec des extraits de descriptions
publiques anonymisées ont confirmé que le modèle retourne des extraits littéraux.
La BAN confirme une adresse publiée, pas le lien avec une annonce.
