# GitHub App do Codey

O Codey entra no GitHub pelo **código de dispositivo**: mostra um código, o aluno digita no site do GitHub e autoriza. Para isso existir, o dono cria um GitHub App uma única vez. Conferido na documentação do GitHub em 24/12/2026.

Enquanto o App não existir, o Codey salva versões no PC, mostra o histórico e volta normalmente. Para enviar, o aluno cola o endereço do repositório e pede à IA.

## Por que GitHub App e não OAuth App

- O aluno escolhe quais repositórios o Codey alcança. No OAuth App, a permissão valeria para todos.
- O token vence em 8 horas e se renova sozinho por até 6 meses. Entrar e renovar não pedem client secret.

## Criar o App (só o dono)

1. Entrar no GitHub com a conta que será dona do App. Abrir <https://github.com/settings/apps/new> (ou Settings > Developer settings > GitHub Apps > New GitHub App).
2. Preencher:

| Campo | O que pôr |
|---|---|
| GitHub App name | `Codey do Fun Code` (até 34 letras, precisa ser único no GitHub) |
| Homepage URL | O endereço do site do Fun Code |
| Callback URL | Deixar vazio |
| Expire user authorization tokens | **Ligado** |
| Request user authorization (OAuth) during installation | Desligado |
| Enable Device Flow | **Ligado** |
| Setup URL | Deixar vazio |
| Webhook > Active | **Desligado** |

3. Em **Permissions > Repository permissions**, só estas:

| Permissão | Acesso | Para quê |
|---|---|---|
| Contents | Read and write | Enviar as versões |
| Repository creation | Read and write | Criar o repositório do projeto |
| Metadata | Read-only | O GitHub marca sozinho |

   Não marcar **Workflows** nem nada em Organization ou Account.

4. Em **Where can this GitHub App be installed?**, escolher **Any account**. Sem isso, só o dono consegue usar.
5. Clicar em **Create GitHub App**.
6. **Não** gerar client secret nem chave privada: o Codey não usa.

## Ligar no Codey

1. Na página do App, copiar o **Client ID** (não é o App ID).
2. Copiar o **slug**: o fim do endereço público do App. Em `https://github.com/apps/codey-do-fun-code`, é `codey-do-fun-code`.
3. Preencher os dois em `apps/codey/src/versoes/github-app.ts`:

   ```ts
   const APP = { clientId: "O_CLIENT_ID", slug: "o-slug" };
   ```

   Nenhum dos dois é segredo; podem ir para o repositório público.
4. Lançar uma versão nova do Codey.

Para experimentar antes de lançar, abrir o Codey com `CODEY_GITHUB_CLIENT_ID` e `CODEY_GITHUB_SLUG`.

## Conferir com uma conta de verdade

Nada disto foi testado no GitHub real, só em um GitHub falso local. Fazer uma vez, com uma conta de teste:

1. Entrar pelo código e instalar o App na conta.
2. Criar um repositório privado pelo Codey e enviar uma versão.
3. Instalar o App com **Only select repositories** e ver se o repositório que o Codey cria fica ao alcance dele.
4. Mudar um arquivo no site do GitHub e enviar de novo: o Codey deve explicar e não sobrescrever.
5. Sair no Codey e conferir em GitHub > Settings > Applications.
