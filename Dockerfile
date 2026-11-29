FROM localhost/taavoni-node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN DEBUG=prisma:download,prisma:fetch-engine:* npm ci --registry=https://mirror2.chabokan.net/npm/ --replace-registry-host=always --no-audit --fetch-retries=1 --fetch-timeout=30000 --foreground-scripts --loglevel=http

COPY prisma ./prisma
RUN npx prisma generate

COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
COPY filters ./filters
RUN npm run build && npm prune --omit=dev --offline --no-audit

FROM localhost/taavoni-node:22-alpine AS runtime

RUN alpine_version="$(cut -d. -f1,2 /etc/alpine-release)" \
    && printf 'https://mirror.arvancloud.ir/alpine/v%s/main\nhttps://mirror.arvancloud.ir/alpine/v%s/community\n' "$alpine_version" "$alpine_version" > /etc/apk/repositories \
    && apk add --no-cache dumb-init openssl

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000

COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/prisma ./prisma

RUN mkdir -p uploads && chown node:node uploads

USER node
EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1:3000/api-docs/ || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && exec node dist/src/main.js"]
