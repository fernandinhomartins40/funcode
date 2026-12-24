#!/bin/sh
# O que o contêiner do portal sabe fazer: comando servir | migrar | seed [--publicar] | admin | prisma ...
set -eu
acao=${1:-servir}
[ $# -gt 0 ] && shift
[ "$acao" = servir ] || cd /app/packages/db
case $acao in
  servir) cd /app/apps/portal && exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p 3000 ;;
  migrar) exec node_modules/.bin/prisma migrate deploy ;;
  seed) exec node_modules/.bin/tsx prisma/seed.ts "$@" ;;
  admin) exec node_modules/.bin/tsx prisma/criar-admin.ts ;;
  prisma) exec node_modules/.bin/prisma "$@" ;;
  *) echo "Comando desconhecido: $acao" >&2; exit 2 ;;
esac
