# Only what `bun run build` wrote: nothing to install, and no access to our private repositories
FROM node:26-slim
ENV NODE_ENV=production
WORKDIR /app
COPY dist .
USER node
CMD ["node", "server.js"]
