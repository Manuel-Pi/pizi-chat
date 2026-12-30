# pizi-chat

Le chat commun à toutes les apps pizi. Il a son propre serveur et sa propre base, et s'utilise de deux façons :

- seul, sur son adresse ;
- dans une autre app, avec une iframe. La page parle toujours au serveur du chat, jamais à celui de l'app.

Les comptes sont ceux de [pizi-auth-server](https://github.com/Manuel-Pi/pizi-auth-server). Le serveur vient de [pizi-server-utils](https://github.com/Manuel-Pi/pizi-server-utils), et les composants des pages de [pizi-react](https://github.com/Manuel-Pi/pizi-react).

## Démarrer

Avec [Bun](https://bun.sh) 1.5 et Docker :

```bash
bun install
cp .env.example .env
bun run docker   # http://chat.pizi.localhost:3001
```

Le chat et sa base tournent alors dans Docker, à côté de pizi-auth-server : les ports sont différents. Pour les arrêter : `docker compose stop`.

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
| `bun run build`, puis `bun start` | comme en ligne, avec Node : `dist` contient tout, sans `node_modules` à installer |
| `bun run test` | types, build, puis `dist` avec Node et son propre MongoDB |

Bun ne sert qu'à développer : le code du serveur et des pages n'utilise rien de Bun.

## Se connecter

La connexion avec pizi-auth-server n'est pas encore là. Avec `bun dev` seulement, un nom suffit : ouvrez http://chat.pizi.localhost:3001. Pour discuter à deux, prenez un autre navigateur, ou l'adresse http://bob.pizi.localhost:3001, qui a son propre cookie.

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

## Où est quoi

- `server.ts` : le serveur et l'ordre de ses middlewares.
- `rooms.ts` : les salons, et la seule règle qui dit qui y a accès.
- `messages.ts` : les messages, et combien ne sont pas lus. `members.ts` : ceux qui ont ouvert le chat.
- `realtime.ts` : Socket.io. Tout ce qui s'écrit passe par là ; les pages ne font que lire.
- `database.ts` : ce que la base contient au démarrage.
- `devLogin.ts` : la connexion provisoire de `bun dev`.
- `web/app/routes/` : une page par fichier. `chat.tsx` contient la liste des salons et reçoit le temps réel pour les autres.
- `scripts/build.ts` : fabrique `dist`, le seul contenu de l'image Docker.

## À faire

1. La connexion avec pizi-auth-server.
2. L'intégration dans une autre app.
