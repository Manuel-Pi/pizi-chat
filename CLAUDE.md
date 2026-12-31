# CLAUDE.md

The chat of all the pizi apps, alone or in a small window of another app. The [README](README.md) (in French) explains how to start it, how an app uses it, the rules of the rooms, and where each thing is.

This repo is public, but three of its dependencies are private: GitHub Actions needs a deploy key for each one (see [check.yml](.github/workflows/check.yml)).

## Commands

- `bun run test`, never `bun test` alone: it checks the types, builds the pages, then tests the rules, Socket.IO and the pages in Chrome, with its own MongoDB and the variables of `.env.example`. A new variable goes in this file.
- `bun run docker` again after each change: the container reads this folder.
- `pizi-auth-server` must run on port 3000 to log in.

## Rules

- **`isOpenTo` in `rooms.ts` is the only access rule,** for the rooms and their messages. A private room gives the same error as a missing one, so that nobody learns that it exists.
- **Everything is written through `realtime.ts`.** The pages only read.
- **`PiziChat.tsx` only imports `react`:** it is all that an app gets. The dependencies of the server stay in `devDependencies` for the same reason, except `isbot`, that React Router puts back at each build. So never install with `--production`.
- **The code of the button is in `src/web/public/widget.js`,** which this server gives, so that an app never has an old version. It runs in the pages of other apps, with or without React.
- The name of an app is the start of its address (`wars` for `wars.example.com`), without any setting.
- The texts of the pages are in French.
