# Origem do Codey

Cópia do Fuseco (repositório `codefuse`), commit `3d06a21`, versão 1.7.0, feita com `git archive`:
só os arquivos versionados, sem histórico, `data/`, `config/` pessoal ou `node_modules`.

Ficaram de fora da cópia os arquivos que traziam o caminho da pasta de usuário de quem desenvolveu.

Fuseco e Codey são produtos separados: correção passa de um para o outro só quando o dono pedir.

## O que separa o Codey do Fuseco

| Item | Codey |
|---|---|
| `appId` e AUMID | `br.com.funcode.codey` |
| Executável | `codey` |
| Pasta de dados | `%APPDATA%\\codey` (`CODEY_DADOS`, `CODEY_MODELOS`) |
| Cofre do Windows | serviço `codey` |
| Porta | 4780 (`CODEY_PORTA`) |
| MCP | `codey` (`CODEY_MCP_CHAVE`) |
| No projeto | `.codey`, `..\\.codey-worktrees`, branches `codey/*` |
| Pastas de conta | `%USERPROFILE%\\.codey-claude-<id>`, `.codey-codex-<id>`, `.codey-antigravity-<id>` |
| Atalho global | nenhum |
| Ponte | o túnel do Fuseco saiu; no lugar, `src/portal`, com lista fechada e endereço fixo |
| Chave do portal | cofre do Windows, serviço `funcode-codey` |
| Atualização automática | não existe (`publish: null`) |

As variáveis de ambiente têm nome próprio porque o Fuseco passa as dele aos programas que abre.
"Contas já logadas neste PC" só mostra as pastas que o próprio Codey cria.

O login do Antigravity (`agy`) fica no cofre do Windows com nome fixo do próprio programa: é um só por
usuário do Windows e não dá para separar entre os dois apps.

## O que saiu depois da cópia (tarefa C2)

- Orquestrador com push automático (o portão de testes ficou).
- Chaves extras de IA, crédito e vozes pagas pela internet.
- Migração de dados do app anterior ao Fuseco.
- Documentos de projeto do Fuseco (`docs/`).

Ainda com a cara do Fuseco, para as próximas tarefas: ícone, textos das telas, nome e palavra de ativação
da esfera.
