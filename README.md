# pizi-chat

Le chat commun à toutes les apps pizi. Il a son propre serveur et sa propre base, et s'utilise de deux façons :

- seul, sur son adresse ;
- dans une autre app, avec un bouton qui ouvre une petite fenêtre. La page parle toujours au serveur du chat, jamais à celui de l'app.

Les comptes sont ceux de [pizi-auth-server](https://github.com/Manuel-Pi/pizi-auth-server). Le serveur vient de [pizi-server-utils](https://github.com/Manuel-Pi/pizi-server-utils), et les composants des pages de [pizi-react](https://github.com/Manuel-Pi/pizi-react).

## Dans une autre app

### Le bouton

Un bouton en bas à droite, avec le nombre de messages non lus. Il ouvre le chat dans une petite fenêtre.

Avec React :

```bash
bun add git+ssh://git@github.com/Manuel-Pi/pizi-chat.git
```

```tsx
import { PiziChat } from "pizi-chat"

<PiziChat url="https://chat.exemple.com"/>
```

Sans React, dans le `<body>` :

```html
<script src="https://chat.exemple.com/widget.js" defer></script>
<pizi-chat></pizi-chat>
```

L'app n'a jamais une vieille version : la page demande le bouton au serveur du chat. En local, son adresse est `http://chat.pizi.localhost:3001`.

Pour le mettre ailleurs, par exemple dans une barre :

```tsx
<PiziChat url="https://chat.exemple.com" className="static [--size:36px]"/>
```

```css
pizi-chat { position: static; --size: 36px }
```

### Les salons de l'app

Chaque app a ses propres salons, sans rien configurer. Son nom est le début de son adresse : `wars` pour `wars.exemple.com`.

- « Tout le monde » est créé à la première visite.
- Avec le « + », chacun crée un salon public, ou privé en choisissant les invités.
- Dans l'app, on ne voit que ses salons. Sur l'adresse du chat, on voit ceux de toutes les apps où on a déjà ouvert le chat.

### Créer un salon depuis le serveur de l'app

Choisissez une clé, par exemple avec `openssl rand -hex 32`. Mettez-la dans le `.env` de l'app (ici `CHAT_KEY`) et dans celui du chat :

```bash
APP_KEYS={"wars":"la clé"}
```

Un salon public :

```ts
await fetch("https://chat.exemple.com/api/rooms/strategie", {
    method: "PUT",
    headers: { Authorization: `Bearer ${process.env.CHAT_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Stratégie" })
})
```

Un salon privé, avec les identifiants des comptes (`token.user.id`) :

```ts
    body: JSON.stringify({ name: "Partie 12", memberIds: [ada.id, bob.id] })
```

- `strategie` est choisi par l'app : minuscules, chiffres et tirets. Le même appel une deuxième fois ne crée pas un autre salon, il change son nom et ses membres.
- La clé reste sur le serveur : dans une page, tout le monde pourrait la lire.

### Si le bouton ne marche pas

- L'adresse de l'app doit être dans `FRAME_ANCESTORS`, dans le `.env` du chat. En local, tous les sous-domaines de `pizi.localhost` y sont déjà : ouvrez l'app sur `wars.pizi.localhost`, pas sur `localhost`.
- Si l'app a une `Content-Security-Policy`, elle doit autoriser le chat dans `script-src`, et le chat et pizi-auth-server dans `frame-src`. En local, sans HTTPS, elle ne doit pas avoir `upgrade-insecure-requests`.

Pour essayer, lancez le chat, puis `bun run demo` : une app en plein écran, et une autre avec le `MenuApp` de pizi-react.

## Démarrer

Avec [Bun](https://bun.sh) 1.5 et Docker :

```bash
bun install
cp .env.example .env
bun run docker   # http://chat.pizi.localhost:3001
```

Le chat et sa base tournent alors dans Docker, à côté de pizi-auth-server : les ports sont différents. Pour les arrêter : `docker compose stop`. Le conteneur lit ce dossier : après un changement ou un `bun run build`, relancez `bun run docker`.

En ligne, installez avec `bun install`, sans `--production` : tout est dans `devDependencies` (sauf `isbot`, que React Router remet dans `dependencies` à chaque build), pour qu'une app qui importe le bouton n'installe pas le serveur. Le chat ne compresse rien lui-même : mettez-le derrière un serveur qui le fait, comme Caddy avec `encode`.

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

## Les règles des salons

- Un salon appartient à une app. Il est ouvert à tous dans cette app, ou privé : seuls ses membres savent alors qu'il existe.
- Une conversation à deux est un salon privé sans nom. Il n'y en a qu'une pour deux personnes dans chaque app.
- Dans le chat, on ne peut inviter que quelqu'un qui l'a déjà ouvert dans cette app. Le serveur de l'app peut inviter n'importe quel compte.
- L'adresse du chat a aussi ses propres salons, sous le nom `chat`.
- Un message vocal dure deux minutes au plus, et prend environ 250 Ko par minute dans la base.

## Où est quoi

- `server.ts` : le serveur et l'ordre de ses middlewares.
- `apps.ts` : l'entrée dans une app. `rooms.ts` : les salons, et la seule règle qui dit qui y a accès.
- `messages.ts` : les messages, leurs sons, et combien ne sont pas lus. `audioRoute.ts` : l'adresse d'un son. `members.ts` : ceux qui ont ouvert le chat.
- `realtime.ts` : Socket.io. Tout ce que font les pages passe par là, sauf la lecture. `apiRouter.ts` : ce que font les serveurs des apps.
- `database.ts` : la connexion à la base.
- `web/public/widget.js` : le bouton pour les autres apps. `PiziChat.tsx` : le même, à importer avec React.
- `web/app/member.server.ts` : qui peut ouvrir les pages.
- `web/app/routes/` : une page par fichier. `chat.tsx` contient la liste des salons et reçoit le temps réel pour les autres.
