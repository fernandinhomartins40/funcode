# De onde veio o portal

Esqueleto copiado do repositório privado `aprender-ia`, commit `35a8354`, na tarefa P1 (PLANO, seção 4.2). A origem não tem histórico aqui: os arquivos foram copiados e adaptados. Nenhum texto, curso, marca, imagem, dado ou segredo de lá foi trazido.

## Copiado e adaptado

| Aqui | Veio de | O que mudou |
|---|---|---|
| `packages/auth` | `packages/auth` | Só e-mail e senha. Sessão com linha no banco, que sair e trocar a senha apagam. Limite de tentativas. E-mail só por SMTP |
| `packages/db` | `packages/db` | Esquema novo, uma migração. Sem seed de conteúdo |
| `src/lib/motor-acesso.ts` | `lib/motor-acesso.ts` | Sem acesso gratuito; sem prazo não há acesso; módulo extra só comprado |
| `src/lib/assinaturas.ts`, `datas.ts` | mesmos nomes | Só o nome do pacote |
| `src/server/acoes-turmas.ts`, `turmas.ts` | `server/turmas.ts` | Todas as ações com guarda; chamada também para o instrutor da turma; sem código de matrícula |
| `components/formulario-turma`, `editor-encontros`, `chamada-encontro` | mesmos nomes | Textos de exemplo |
| `components/campo-senha`, `registrar-sw`, `ativar-avisos` | mesmos nomes | Textos e chave local |
| `src/server/fuse-admin.ts` e teste | mesmos nomes | Nome do app e textos do aviso |
| `src/server/push.ts`, `notificacoes.ts`, `auditoria.ts`, `public/sw.js` | mesmos nomes | Reescritos menores |

As telas de entrar, cadastro, aluno, professor e admin foram escritas de novo, menores, sobre o mesmo modelo de dados. Na P2 as telas ganharam o visual definitivo (escuro, roxo e lima, com as 12 semanas em forma de porta, do símbolo da marca). As imagens em `public/arte` são cópias reduzidas das que já estavam em `apps/site`, `docs/proposta/img` e `apps/codey/web/src/img`.

## Ficou de fora

| O quê | Motivo |
|---|---|
| Prompts, oficina de prompt, motor de análise de texto, base de conhecimento, apostila, diário, práticas, acervo, ferramentas de IA, laboratórios, projeto final, dados de empreendedores, `packages/ai-launcher` | Descartados pela tabela: são o curso de lá |
| Landing, editor de landing, ícones e aparência pelo painel, imagens | A landing é `apps/site`; o visual é do Fun Code |
| Conquistas, missões diárias, ofensiva | Não estão na lista de modelos do PLANO (seção 5) |
| Acesso gratuito e pedidos de liberação | O Fun Code não tem plano grátis |
| Login por telefone, importação de alunos em lote | Cada aluno cria a própria conta |
| Configurações e chaves de e-mail pelo painel | Configuração por variável de ambiente |
| `packages/types`, `packages/ui`, `packages/config`, Turborepo | Não fazem falta com este tamanho |
| Telas de planos, assinaturas e cobranças | Feitas do zero na P6 (lá não há cobrança automática) |
| Telas da aula ao vivo | A1 (os modelos já estão no banco) |
| Relatórios além da lista de alunos | P4, se fizer falta |

## Rodar

```
pnpm install
# apps/portal/.env e packages/db/.env a partir de .env.example
pnpm --filter @funcode/db deploy
ADMIN_EMAIL=voce@exemplo.com pnpm --filter @funcode/db admin:criar
pnpm --filter @funcode/portal dev
```

`pnpm check` constrói o portal e testa login e acesso contra um Postgres descartável, sem Docker.
