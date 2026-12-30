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
docker compose up -d --wait   # MongoDB
bun dev                       # http://chat.pizi.localhost:3001
```

| Commande | |
|---|---|
| `bun dev` | le serveur, avec les pages compilées à la demande |
| `bun run build`, puis `bun start` | comme en ligne, avec Node : `dist` contient tout, sans `node_modules` à installer |
| `bun run test` | types, build, puis `dist` avec Node et son propre MongoDB |

Bun ne sert qu'à développer : le code du serveur et des pages n'utilise rien de Bun.

## Les adresses

Les apps doivent être des sous-domaines d'un même domaine (`chat.exemple.com`, `wars.exemple.com`). Sinon, le navigateur n'envoie pas le cookie de connexion dans l'iframe.

En local, c'est pareil : `chat.pizi.localhost` et `wars.pizi.localhost`.

- `localhost` seul : toutes les apps partagent le même cookie, et se déconnectent entre elles.
- `chat.localhost` et `wars.localhost` : pour le navigateur, ce sont deux sites différents.

## À faire

1. Les salons et les messages.
2. Le temps réel, avec Socket.io.
3. Les pages : salons, conversation, messages non lus, présents.
4. La connexion avec pizi-auth-server.
5. L'intégration dans une autre app.
