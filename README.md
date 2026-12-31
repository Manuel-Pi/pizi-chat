# pizi-chat

Le chat commun à toutes les apps pizi. Il a son propre serveur et sa propre base, et s'utilise de deux façons :

- seul, sur son adresse ;
- dans une autre app, avec un bouton qui ouvre une petite fenêtre. La page parle toujours au serveur du chat, jamais à celui de l'app.

Les comptes sont ceux de [pizi-auth-server](https://github.com/Manuel-Pi/pizi-auth-server). Le serveur vient de [pizi-server-utils](https://github.com/Manuel-Pi/pizi-server-utils), et les composants des pages de [pizi-react](https://github.com/Manuel-Pi/pizi-react).

## Démarrer

Avec [Bun](https://bun.sh) 1.5 et Docker :

```bash
bun install
cp .env.example .env
bun run docker   # http://chat.pizi.localhost:3001
```

Le chat et sa base tournent alors dans Docker, à côté de pizi-auth-server : les ports sont différents. Pour les arrêter : `docker compose stop`. Le conteneur lit ce dossier : après un changement ou un `bun run build`, relancez `bun run docker`.

Pour développer, seule la base est dans Docker, et les pages se mettent à jour toutes seules :

```bash
docker compose stop chat               # il utilise le même port
docker compose up -d --wait mongo
bun dev
```

| Commande | |
|---|---|
| `bun run docker` | compile, puis lance le chat et sa base dans Docker |
| `bun dev` | le serveur, avec les pages compilées à la demande |
| `bun run build`, puis `bun start` | comme en ligne |
| `bun run demo` | deux fausses apps avec le bouton du chat, sur http://demo.pizi.localhost:3002 |
| `bun run test` | types, build, puis les règles, Socket.io et les pages dans Chrome, avec leur propre MongoDB |

## Se connecter

Le chat n'a ni comptes ni mots de passe : c'est pizi-auth-server qui connecte. Une seule fois, dans son admin (« Toutes les apps », puis « Nouvelle app ») :

1. Nom : `pizi-chat`. Adresse de retour : `http://chat.pizi.localhost:3001/auth/authorizeCallback`.
2. Copiez le secret dans `OAUTH_CLIENT_SECRET` du `.env`, puis relancez le chat.

pizi-auth-server doit tourner. Pour discuter à deux, ouvrez une fenêtre de navigation privée.

Dans une iframe, la page de connexion ne s'affiche jamais. Quelqu'un de déjà connecté à pizi-auth-server entre directement ; les autres voient un bouton, qui ouvre la connexion dans un nouvel onglet.

## Les adresses

Les apps doivent être des sous-domaines d'un même domaine (`chat.exemple.com`, `wars.exemple.com`). Sinon, le navigateur n'envoie pas le cookie de connexion dans l'iframe.

En local, c'est pareil : `chat.pizi.localhost` et `wars.pizi.localhost`.

- `localhost` seul : toutes les apps partagent le même cookie, et se déconnectent entre elles.
- `chat.localhost` et `wars.localhost` : pour le navigateur, ce sont deux sites différents.

## Les salons

- Le salon « Tout le monde » existe toujours.
- Un salon est ouvert à tous, ou privé : seuls ses membres savent alors qu'il existe.
- Une conversation à deux est un salon privé sans nom. Il n'y en a qu'une pour deux personnes.
- On ne peut inviter que quelqu'un qui a déjà ouvert le chat.
- Un message vocal dure deux minutes au plus, et prend environ 250 Ko par minute dans la base.

## Où est quoi

- `server.ts` : le serveur et l'ordre de ses middlewares.
- `rooms.ts` : les salons, et la seule règle qui dit qui y a accès.
- `messages.ts` : les messages, leurs sons, et combien ne sont pas lus. `audioRoute.ts` : l'adresse d'un son. `members.ts` : ceux qui ont ouvert le chat.
- `realtime.ts` : Socket.io. Tout ce qui s'écrit passe par là ; les pages ne font que lire.
- `database.ts` : ce que la base contient au démarrage.
- `web/public/widget.js` : le bouton pour les autres apps.
- `web/app/member.server.ts` : qui peut ouvrir les pages.
- `web/app/routes/` : une page par fichier. `chat.tsx` contient la liste des salons et reçoit le temps réel pour les autres.

## Dans une autre app

Avec React, après `bun add git+ssh://git@github.com/Manuel-Pi/pizi-chat.git` :

```tsx
import { PiziChat } from "pizi-chat"

<PiziChat url="http://chat.pizi.localhost:3001"/>
```

Sans React, dans le `<body>` de la page HTML :

```html
<script src="http://chat.pizi.localhost:3001/widget.js" defer></script>
<pizi-chat></pizi-chat>
```

Un bouton apparaît en bas à droite, avec le nombre de messages non lus. Il ouvre le chat dans une petite fenêtre. Le CSS de l'app peut le mettre ailleurs, par exemple dans une barre : `pizi-chat { position: static; --size: 36px }`, ou `className="static [--size:36px]"` avec Tailwind.

Le composant ne contient pas le bouton : la page le demande au serveur du chat, donc une app n'a jamais une vieille version. L'import n'installe rien d'autre, car toutes les dépendances du serveur sont dans `devDependencies`. En ligne, le serveur du chat s'installe donc avec `bun install`, sans `--production`.

Pour le voir, lancez le chat, puis `bun run demo` : une app en plein écran, et une autre avec le `MenuApp` de pizi-react.

- L'adresse de l'app doit être dans `FRAME_ANCESTORS`. En local, tous les sous-domaines de `pizi.localhost` y sont déjà : ouvrez l'app sur `wars.pizi.localhost`, pas sur `localhost`.
- Si l'app a une `Content-Security-Policy`, elle doit autoriser le chat dans `script-src`, et le chat et pizi-auth-server dans `frame-src`. En local, sans HTTPS, elle ne doit pas avoir `upgrade-insecure-requests`.
