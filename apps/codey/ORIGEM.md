# Origem do Codey

Cópia do Fuseco (repositório `codefuse`), commit `3d06a21`, versão 1.7.0, feita com `git archive`:
só os arquivos versionados, sem histórico, `data/`, `config/` pessoal ou `node_modules`.

Ficaram de fora da cópia, por trazerem o caminho da pasta de usuário de quem desenvolveu:

- `_t.ts`, um script temporário de teste da transcrição;
- `docs/pie/evidencias/`, capturas de tela da auditoria;
- e esse caminho foi trocado por `<usuario>` em `docs/pie/BANCA_R4_QUALIDADE.md`.

Fuseco e Codey são produtos separados: correção passa de um para o outro só quando o dono pedir.
`docs/`, `CLAUDE.md` e `README.md` desta pasta ainda descrevem o Fuseco de origem.

## O que separa o Codey do Fuseco

| Item | Codey |
|---|---|
| `appId` e AUMID | `br.com.funcode.codey` |
| Executável | `codey` |
| Pasta de dados | `%APPDATA%\\codey` (`CODEY_DADOS`, `CODEY_MODELOS`, `CODEY_GRAFO`) |
| Cofre do Windows | serviço `codey` |
| Porta | 4780 (`CODEY_PORTA`) |
| MCP | `codey` (`CODEY_MCP_CHAVE`) |
| No projeto | `.codey`, `..\\.codey-worktrees`, branches `codey/*` e `codey-plano/*` |
| Pastas de conta | `%USERPROFILE%\\.codey-claude-<id>`, `.codey-codex-<id>`, `.codey-antigravity-<id>` |
| Atalho global | nenhum |
| Ponte | desligada e sem endereço |
| Atualização automática | não existe (`publish: null`) |
| Migração do Painel Claude | não roda |

As variáveis de ambiente têm nome próprio porque o Fuseco passa as dele aos programas que abre.
"Contas já logadas neste PC" só mostra as pastas que o próprio Codey cria.

O login do Antigravity (`agy`) fica no cofre do Windows com nome fixo do próprio programa: é um só por
usuário do Windows e não dá para separar entre os dois apps.

Ainda com a cara do Fuseco, para as próximas tarefas: ícone, textos das telas, nome e palavra de ativação
da esfera.
