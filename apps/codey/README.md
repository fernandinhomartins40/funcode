# Codey

App do curso Fun Code: um painel local para Windows que controla vários projetos numa tela só, com três IAs (Claude, Codex e Antigravity). Cada projeto pode ter uma equipe de IAs, cada uma com a conta que você escolher, numa conversa só. A origem do código está em [ORIGEM.md](ORIGEM.md).

## Requisitos

- Windows 10/11, Node.js 20+, Git for Windows
- Claude e Codex vêm junto: o app usa o `claude.exe` do Claude Agent SDK e o `codex.exe` do pacote `@openai/codex`.
- O Antigravity é instalado à parte, só se você for usar.

## Rodar

- Dois cliques em `iniciar.cmd`: instala, compila o painel se faltar e abre http://localhost:4780.
- Ou: `npm install`, `npm run build`, `npm start`.
- Desenvolvimento: `npm run dev`. Checagem: `npm run check`. Testes: `npm test`.
- App do Windows (Electron): `npm run app` com o código local; `npm run dist` gera o instalador em `release\` e `node scripts/testar-app.mjs` abre e confere o app montado (sem instalar). O instalador oficial sai no GitHub, por tag `codey-v*`. Se o terminal tiver `ELECTRON_RUN_AS_NODE=1`, remova a variável antes.

O app não tem assinatura digital nem atualização automática. O SmartScreen avisa na instalação ("Mais informações" e "Executar assim mesmo"). Fechar a janela só esconde o painel na bandeja; "Sair", no menu do ícone, encerra.

## As três IAs

| IA | Conta | Programa | Pasta padrão da conta |
| --- | --- | --- | --- |
| Claude | Claude | vem com o app | `%USERPROFILE%\.codey-claude-<id>` |
| Codex | ChatGPT | vem com o app | `%USERPROFILE%\.codey-codex-<id>` |
| Antigravity | Google | instalado à parte | `%USERPROFILE%\.codey-antigravity-<id>` |

Para instalar o Antigravity (`agy`), no PowerShell:

```powershell
irm https://antigravity.google/cli/install.ps1 | iex
```

O app procura o `agy` em `AGY_EXECUTAVEL`, no `PATH` e em `%LOCALAPPDATA%\agy\bin`.

**Contas.** Em Ajustes > Contas, crie a conta e clique em Entrar: abre uma janela do PowerShell com o login da própria IA. O app nunca lê as credenciais. O `agy` guarda o login no cofre do Windows com nome fixo, então só há uma conta Google por usuário do Windows.

**Troca de conta só manual.** A conta de cada IA muda só por você, com a IA parada. Quando o limite acaba, o projeto pausa e retoma na mesma conta.

## Projetos e equipe

- Cada projeto é uma pasta. Outras IAs entram por "Adicionar IA", cada uma com a própria fila, permissões e conta.
- `@claude`, `@codex` ou `@antigravity` manda a mensagem direto para aquela IA. Sem `@`, vira um plano, montado pelo Claude ou pelo Codex do projeto; nada começa antes do seu ok.
- Em um repositório git, a IA que chega enquanto outra trabalha vai para uma cópia isolada (`git worktree`, branch `codey/<projeto>-<ia>`). Juntar e descartar são sempre seus.
- Permissões: comandos e outras ferramentas pedem Permitir ou Negar, a menos que você ligue "Trabalhar sem pedir permissão".
- Cobrança por projeto: assinatura da conta (padrão) ou chave de API, guardada no Gerenciador de Credenciais (serviço `codey`).

## A esfera

Escreva ou fale com o Codey. Ele conversa com a conta do Claude ou do Codex que você escolher em Ajustes > Voz ("IA que conversa"), pelo programa dela e no limite dela. Não há chave de API. A conversa não lê arquivo nem roda comando: ela só usa as ações do app. Os comandos prontos (abrir um projeto, status, próximo passo, parar, permitir, negar) são resolvidos no computador, sem gastar IA, e funcionam sem login.

## Voz

Opcional e local: a transcrição e a voz rodam neste computador, com modelos baixados na primeira vez. Segure Ctrl Espaço para falar; Ctrl Shift Espaço liga e desliga o modo conversa.

## Celular

Em Ajustes > Portal o aluno conecta este computador à conta dele com um código de 8 letras. É opcional: sem isso, tudo funciona. O Codey só troca com o portal as mensagens da lista fechada (`docs/PONTE.md`), e o servidor continua só em `127.0.0.1`.

## Dados

Em `%APPDATA%\codey` no app (contas, projetos, estado e modelos de voz). `CODEY_DADOS`, `CODEY_MODELOS` e `CODEY_PORTA` mudam a pasta e a porta. Rodando pelo código, `config/` e `data/` desta pasta.

## Atalhos

| Tecla | Ação |
| --- | --- |
| Ctrl 1–9 | Abre o projeto da posição |
| Ctrl K | Busca projeto |
| Enter | Aprova o pedido que está na tela |
| Esc | Nega o pedido que está na tela ou cala a voz |
| Ctrl . | Para o projeto aberto |
| Ctrl Espaço | Segura para falar |
| Ctrl Shift Espaço | Liga e desliga o modo conversa |
