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

Dans `MenuApp`, de pizi-react, il va dans `actions`.

### Les salons de l'app

Chaque app a ses propres salons, sans rien configurer. Son nom est le début de son adresse : `wars` pour `wars.exemple.com`.

- « Général » est créé à la première visite. Il est public, comme les autres : on y entre si on veut.
- Avec le « + », chacun crée un salon public, ou privé en choisissant les invités.
- Dans l'app, on ne voit que ses salons. Sur l'adresse du chat, on voit ceux de toutes les apps où on a déjà ouvert le chat.

### Créer et ouvrir un salon depuis l'app

`piziChatApi` s'importe comme le composant. Il n'y a rien à configurer : il passe par le bouton, qui doit être dans la page.

```ts
import { piziChatApi } from "pizi-chat"

// Public : tout le monde dans l'app
const roomId = await piziChatApi.createRoom({ name: "Stratégie" })

// Privé : la personne connectée, et celles-ci (les identifiants des comptes)
const privateId = await piziChatApi.createRoom({ name: "Équipe bleue", memberIds: [ada.id, bob.id] })

// Ouvre la fenêtre du chat sur ce salon
await piziChatApi.openRoom(roomId)
```

Pour un salon lié à ce que contient l'app, donnez un `id` : le même appel retrouve toujours le même salon, sans en créer un deuxième.

```tsx
async function discuss() {
    const roomId = await piziChatApi.createRoom({ id: `partie-${game.id}`, name: `Partie ${game.id}`, memberIds: game.playerIds })
    await piziChatApi.openRoom(roomId)
}

<Button onClick={discuss}>Discuter de la partie</Button>
```

- L'`id` contient des minuscules, des chiffres et des tirets.
- Un salon privé qui existe déjà : un de ses membres peut en ajouter d'autres avec `memberIds`. Pour les autres, et pour ceux qui l'ont quitté, l'appel échoue.
- Le créateur du salon est la première personne pour qui l'app a appelé `createRoom` : elle peut le supprimer. L'appel suivant le crée de nouveau, vide.
- C'est la personne connectée qui agit, avec les mêmes droits que dans le chat. Si elle n'est pas encore connectée, l'appel attend.
- Sans React, les deux fonctions sont sur le bouton : `document.querySelector("pizi-chat").createRoom(...)`.

### Si le bouton ne marche pas

- L'adresse de l'app doit être dans `FRAME_ANCESTORS`, dans le `.env` du chat. En local, tous les sous-domaines de `pizi.localhost` y sont déjà : ouvrez l'app sur `wars.pizi.localhost`, pas sur `localhost`.
- Si l'app a une `Content-Security-Policy`, elle doit autoriser le chat dans `script-src`, et le chat et pizi-auth-server dans `frame-src`. En local, sans HTTPS, elle ne doit pas avoir `upgrade-insecure-requests`.

Pour essayer, lancez le chat, puis `bun run demo` : une app en plein écran, et une autre avec le `MenuApp` de pizi-react et un bouton qui utilise `piziChatApi`.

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

Après une déconnexion dans pizi-auth-server, un onglet du chat resté ouvert se déconnecte quand on y revient, et sinon en 5 min 30 au plus.

Dans une iframe, la page de connexion ne s'affiche jamais. Quelqu'un de déjà connecté à pizi-auth-server entre directement ; les autres voient un bouton, qui ouvre la connexion dans un nouvel onglet.

## Les adresses

Les apps doivent être des sous-domaines d'un même domaine (`chat.exemple.com`, `wars.exemple.com`). Sinon, le navigateur n'envoie pas le cookie de connexion dans l'iframe.

En local, c'est pareil : `chat.pizi.localhost` et `wars.pizi.localhost`.

- `localhost` seul : toutes les apps partagent le même cookie, et se déconnectent entre elles.
- `chat.localhost` et `wars.localhost` : pour le navigateur, ce sont deux sites différents.

## Les règles des salons

- Un salon appartient à une app. Il est public (`#`), ouvert à tous dans cette app, ou privé (cadenas) : seuls ses membres savent alors qu'il existe.
- On entre dans un salon public avec un double-clic, et on en est membre jusqu'à ce qu'on le quitte. Les messages non lus ne sont comptés que dans les salons où on est.
- La liste montre combien de membres de chaque salon sont connectés. Dans le salon, un bouton montre qui ils sont, et ouvre une conversation avec l'un d'eux.
- Les autres voient dans les messages qui a rejoint ou quitté le salon.
- On ne revient dans un salon privé que si un membre nous invite de nouveau, avec `piziChatApi` : le chat n'a pas encore d'écran pour ça. Le dernier membre qui le quitte l'efface.
- Celui qui a créé un salon peut le supprimer, avec tous ses messages. « Général », les conversations et les salons créés avant cette règle n'ont pas de créateur.
- Une conversation à deux est un salon privé sans nom. Il n'y en a qu'une pour deux personnes dans chaque app.
- Le chat propose d'inviter ceux qui l'ont déjà ouvert dans cette app. Avec `piziChatApi`, on peut inviter n'importe quel compte.
- L'adresse du chat a aussi ses propres salons, sous le nom `chat`.
- Elle a une barre et un accueil, que la petite fenêtre des apps n'a pas. Ses chiffres ne comptent que les salons qu'on peut voir : une app ou un salon privé où on n'est pas n'y apparaît jamais.
- Un message vocal dure deux minutes au plus, et prend environ 250 Ko par minute dans la base.

## Où est quoi

Dans `src/`, un dossier par domaine :

- `server.ts` : le serveur et l'ordre de ses middlewares.
- `apps/` : l'entrée dans une app. `rooms/` : les salons, la seule règle qui dit qui y a accès, et comment on y entre et on en sort.
- `messages/` : les messages, leurs sons, et combien ne sont pas lus. `audioRoute.ts` donne l'adresse d'un son. `members/` : ceux qui ont ouvert le chat.
- `realtime/` : Socket.io. Tout ce qui s'écrit passe par là ; les pages ne font que lire.
- `database/` : la connexion à la base.
- `web/public/widget.js` : le bouton pour les autres apps. `widget/PiziChat.tsx` : ce qu'une app importe.
- `web/app/member.server.ts` : qui peut ouvrir les pages.
- `web/app/routes/` : une page par fichier. `chat.tsx` contient la barre et la liste des salons, et reçoit le temps réel pour les autres. `home.tsx` est l'accueil de l'adresse du chat, `welcome.tsx` celui de la petite fenêtre.
