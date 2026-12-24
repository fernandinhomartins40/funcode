# Imagem do portal. O GitHub monta; a VPS só baixa. Contexto: a raiz do repositório.
#   docker build -f apps/portal/Dockerfile .
# Nenhum segredo entra aqui: tudo vem do ambiente na hora de rodar (docs/PORTAL.md).
FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1
WORKDIR /app

# Só o que decide a instalação, para o cache valer quando muda apenas o código.
FROM base AS manifestos
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/portal/package.json apps/portal/
COPY packages/auth/package.json packages/auth/
COPY packages/contratos/package.json packages/contratos/
COPY packages/db/package.json packages/db/
COPY packages/db/prisma packages/db/prisma

FROM manifestos AS producao
# O compilador do Next (270 MB) só serve para montar: `next start` não usa.
RUN pnpm install --prod --frozen-lockfile --filter "@funcode/portal..." && rm -rf node_modules/.pnpm/@next+swc-*

FROM manifestos AS montagem
RUN pnpm install --frozen-lockfile --filter "@funcode/portal..."
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/portal apps/portal
RUN pnpm --filter @funcode/contratos build && pnpm --filter @funcode/portal build && rm -rf apps/portal/.next/cache

FROM base
ENV NODE_ENV=production HOME=/tmp
# Os arquivos são do root e o portal roda como `node`: ele não consegue mudar o próprio código.
COPY --from=producao /app ./
COPY --from=montagem /app/packages/db/src packages/db/src
COPY --from=montagem /app/packages/contratos/dist packages/contratos/dist
COPY --from=montagem /app/apps/portal/.next apps/portal/.next
COPY apps/portal/public apps/portal/public
COPY apps/portal/next.config.mjs apps/portal/
COPY apps/portal/comando.sh /usr/local/bin/comando
COPY conteudo conteudo
RUN chmod 755 /usr/local/bin/comando && mkdir -p apps/portal/.next/cache && chown node:node apps/portal/.next/cache
USER node
EXPOSE 3000
ENTRYPOINT ["comando"]
CMD ["servir"]
