# Imagem da ponte. O GitHub monta; a VPS só baixa. Contexto: a raiz do repositório.
#   docker build -f apps/ponte/Dockerfile .
# Nenhum segredo entra aqui: tudo vem do ambiente na hora de rodar (docs/PONTE.md).
FROM node:24-bookworm-slim AS manifestos
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/ponte/package.json apps/ponte/
COPY packages/contratos/package.json packages/contratos/

FROM manifestos AS producao
RUN pnpm install --prod --frozen-lockfile --filter "@funcode/ponte..."

FROM manifestos AS montagem
RUN pnpm install --frozen-lockfile --filter "@funcode/contratos"
COPY packages/contratos packages/contratos
RUN pnpm --filter @funcode/contratos build

FROM node:24-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3161
WORKDIR /app
# Os arquivos são do root e a ponte roda como `node`: ela não consegue mudar o próprio código.
COPY --from=producao /app ./
COPY --from=montagem /app/packages/contratos/dist packages/contratos/dist
COPY apps/ponte/src apps/ponte/src
USER node
WORKDIR /app/apps/ponte
EXPOSE 3161
# O Node 24 roda o TypeScript direto: não há etapa de montagem.
CMD ["node", "--max-old-space-size=72", "src/servidor.ts"]
