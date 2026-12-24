# Ponte (ponte.funcode.com.br)

**Situação:** no ar desde 24/12/2026, instalação completa. `PONTE_URL` está ligado no portal, e a tela Computadores aparece para o aluno.

Servidor WebSocket pequeno, em contêiner próprio, na VPS B. Liga o Codey do aluno à tela dele no portal, só com a lista fechada do PLANO, seção 6.

## Como funciona

1. **Parear.** O Codey cria a chave no PC, manda ao portal só o resumo dela e mostra um código de 8 letras. O aluno digita em Perfil, Computadores, vê o nome do PC e confirma.
2. **Conectar.** O Codey abre `wss://ponte.funcode.com.br/codey` com a chave no cabeçalho `Authorization: Bearer`.
3. **Acompanhar.** A tela pede um bilhete ao portal (`POST /api/ponte/bilhete`) e abre `/tela` com ele no subprotocolo. O bilhete vale uma vez, por 30 segundos.
4. **Repassar.** A ponte valida com `packages/contratos` e repassa a mensagem já validada, só entre conexões do mesmo aluno.
5. **Avisar no celular.** Pedido esperando há 10 segundos e nenhuma tela do aluno aberta: a ponte chama `ponte_avisar_pedido` no banco, e o portal (que olha a fila a cada 3 segundos) envia o aviso pelo push.

**Por que o mesmo banco, e não uma rota interna do portal:** a ponte continua funcionando com o portal parado e o contrário também; não existe segredo entre os dois serviços; e o próprio banco avisa a ponte (`LISTEN/NOTIFY`) quando algo é revogado, por qualquer caminho. O usuário `funcode_ponte` só alcança o que está em `infra/vps/ponte-banco.sql`: não lê nome, e-mail, senha nem progresso, e não cria aparelho.

## O que derruba na hora

| Acontece | Codey | Telas |
|---|---|---|
| Desconectar o computador (no portal ou no PC) | Só aquele cai, e a chave não vale mais | Ficam |
| Suspender a conta | Todos caem; a chave volta a valer se a conta for reativada | Todas caem |
| Trocar, redefinir ou gerar senha | Todos caem e precisam de código novo | Caem as das sessões encerradas |
| Sair do portal | Fica | Caem as daquela sessão |

A senha nova revoga os computadores porque quem invadiu a conta pode ter conectado o dele. O aviso vem de gatilhos do banco (migração `20261227000000_ponte`). Como rede, a ponte confere todo mundo a cada 30 segundos; sem conseguir conferir por 2 minutos, derruba todos.

## Limites

Ficam em `apps/ponte/src/limites.ts`: 16 KB por mensagem; Codey 10 mensagens por segundo (até 60 juntas) e tela 1 por segundo (até 10 juntas); 20 recusas encerram; 5 telas por aluno e 5 computadores por conta; 200 conexões por endereço e 1000 no total; ping a cada 25 segundos; tela sem comando por 2 horas fecha; fila de 128 KB para quem lê devagar. Código de 8 letras: 10 minutos, 10 tentativas por conta e 100 por endereço a cada 15 minutos.

## O que fica guardado

- **Banco:** computador (nome, resumo da chave, último contato), passos feitos e a auditoria `ponte_registros`: parear, conectar, revogar e comando (tipo e hora), por 180 dias.
- **Avisos de pedido:** `ponte_avisos` (aluno, identificador do pedido, computador e hora), por 7 dias. Um por pedido, no máximo um a cada 30 segundos e 12 por hora por aluno; quem decide é a função do banco. Fechar a última tela com um pedido ainda aberto também avisa, uma vez.
- **Só na memória:** última situação e pedido aberto. Desligado o PC, o pedido some na hora e a situação em 10 minutos.
- **Em lugar nenhum:** texto da conversa, arquivos, chaves e bilhetes.

## Para o Codey (L2)

- **Rotas do portal**, com `Authorization: Bearer <chave>` onde há chave:

| Rota | Para quê |
|---|---|
| `POST /api/codey/parear` `{nomePc, chaveHash}` | Pedir o código. Chave: `fcd_` mais 32 bytes aleatórios em base64url (43 letras); `chaveHash`: SHA-256 dela em hexadecimal |
| `GET /api/codey/parear` | `esperando`, `pareado` (com o primeiro nome e `conta`), `vencido` ou `revogado`. Perguntar a cada 3 segundos. `conta` é um código opaco e fixo do aluno (HMAC do `AUTH_SECRET`), sem e-mail nem nome |
| `DELETE /api/codey/parear` | Desconectar pelo PC |
| `POST /api/codey/progresso` | Mandar um `passo-feito` e ter a confirmação. 200: pode apagar da fila. 422: nunca vai entrar; apagar, menos em `data-no-futuro`, que é relógio errado (comparar com `agora`), e em `missao-desconhecida`, que é portal sem o seed novo (guardar e tentar depois) |
| `GET /api/codey/progresso?projeto=Nome` | Os passos que o portal já tem |
| `POST /api/codey/exercicios` | Mandar um `exercicio-feito` (`id`, `versao`, resposta). O portal corrige de novo e só grava acerto. 200: `gravado` ou `repetido`, apagar da fila. 422: `resposta-errada` ou `versao-antiga`, apagar. 409: `desconhecido`, `versao-nova` ou `sem-acesso`, guardar e tentar depois sem travar os outros |
| `GET /api/codey/exercicios` | `{resolvidos: [{id, versao}]}`: o que o aluno já acertou na versão atual, em qualquer lugar |
| `POST /api/codey/projeto` `{projeto, github}` | Guardar só o link `https://github.com/dono/nome` do repositório. 200: gravado, apagar da fila. 409 `projeto-desconhecido` (ainda sem passo enviado): guardar e tentar depois. 400: link recusado, apagar |
| `POST /api/codey/publicado` `{projeto, endereco}` | Guardar só o link `https://nome.pages.dev` do site, ou `null` quando ele sai do ar. Respostas iguais às de `/api/codey/projeto`. A ponte não publica nem tira do ar: isso só acontece no computador |
| `GET /api/codey/passe` | `{passe, agora}`. `passe` é o texto assinado que vale 14 dias neste aparelho, ou `null` sem acesso ativo ou sem `PASSE_CHAVE_PRIVADA` (`docs/PORTAL.md`) |

- **Ao conectar:** mandar logo uma `situacao`. A ponte pode ter reiniciado e não lembra nada.
- **Reconexão:** esperar 1 segundo, dobrar a cada falha até 60, sortear entre metade e o valor inteiro, e voltar a 1 depois de um minuto conectado. Sem o sorteio, todos voltam juntos quando a ponte reinicia.

| Resposta ou código de fechamento | O que fazer |
|---|---|
| HTTP 401, ou 4401 | Conferir com `GET /api/codey/parear`. Se `revogado`, apagar a chave e mostrar "conectar de novo". Não insistir |
| HTTP 403, ou 4403 | Conta suspensa. Avisar e tentar a cada 10 minutos |
| 4409 | A mesma chave entrou em outro lugar. Não brigar: esperar 60 segundos |
| 4429, ou HTTP 429 | Excesso. Esperar 60 segundos e registrar: é defeito do Codey |
| 1009 | Mensagem maior que 16 KB: não reenviar |
| 1012, HTTP 502 ou 503, ou queda | Reconexão normal |

- Sem nenhum ping da ponte por 60 segundos, encerrar e reconectar.
- Mensagem inválida é ignorada sem resposta, porque a lista fechada não tem mensagem de erro. O registro fica no log da ponte.

### O que o Codey faz com cada mensagem

Código em `apps/codey/src/portal`. Tudo é validado de novo no PC, mesmo vindo da ponte.

- **`situacao`:** ao conectar e a cada mudança. O projeto aberto é o último que o aluno abriu na tela. `missao` traz a missão aberta nele e o passo de agora; sem missão, `null`.
- **`fala`:** só o texto do aluno e da IA principal, sem código (em bloco ou em linhas soltas), caminho nem segredo de formato reconhecido (`conversa.ts`). É por formato: código ou segredo contado em frase passa. Passou de 2.000 letras, corta e termina em `[continua no computador]`. Com a conexão caída, não guarda.
- **`pedido`:** o resumo cita só arquivo do projeto, pelo nome relativo. Se o comando ou o arquivo não couber inteiro ou tiver algo reservado, o resumo diz para autorizar no computador. `npm run x` mostra o que o script faz; o que roda código do projeto ou baixa pacote diz isso (`comando.ts`).
- **`mandar-mensagem`:** vira texto puro (`@` vira `(arroba)` e a mensagem ganha uma abertura), para `@arquivo`, `/comando`, `!` e `#` não valerem nada no CLI. O turno que nasce dela sempre pede permissão para comandos, mesmo com "sem pedir permissão" ou "Sempre neste projeto" ligados no PC, e o que roda código ou instala pacote só se autoriza no computador. Arquivo comum do projeto a IA muda sem perguntar.
- **`responder-pedido`:** vale só para o pedido que está esperando no projeto aberto. Negar sempre pode. Autorizar, só se tudo apareceu no resumo e o resumo, refeito na hora, continua igual; se mudou, o pedido volta à tela com o texto novo.
- **`parar`:** só o projeto aberto.
- **`abrir-missao`:** pergunta ao aluno no PC. Nada abre sozinho. Só o próprio aluno manda; a missão que o professor abre na aula não passa pela ponte.
- **Missão da aula (A2), por HTTP:** `GET /api/codey/aula` diz se há aula e qual missão foi aberta (id e versão, sem texto). `POST` na mesma rota leva `resposta-ao-convite` (`comecou` ou `recusou`), `pedir-ajuda` (só o passo) ou `cancelar-ajuda`. 404: não vale mais, ou nunca valeu. Contrato em `missao-da-aula.ts`; por que não a ponte: CONTEXTO, seção 43.
- **`passo-feito`:** fila em disco, enviada pela rota HTTP. Cada passo guarda a `conta` conectada quando foi feito e só sobe para ela; feito sem conta nenhuma, vai para a primeira que conectar. O motor de missões (E1) chama `POST /api/portal/passo` no servidor local.

Endereços do portal e da ponte são fixos no código. A troca para teste só aceita `127.0.0.1`.

## A tela (L3)

Fica em `/app/acompanhar` (`apps/portal/src/components/acompanhar`): `conexao.ts` (bilhete, reconexão e códigos de fechamento), `estado.ts` (o que cada mensagem muda) e `tela.tsx`. Ao esconder a aba a tela desconecta (na hora no celular, depois de 1 minuto no computador), para o aviso poder sair; o que for dito nesse tempo não volta. Teste de ponta a ponta: `apps/portal/testes/acompanhar.test.ts`.

Regras do contrato:

- Pedido com "Para autorizar, veja no computador" no resumo: mostrar só o botão de negar.
- O Codey recusa sem avisar de volta (projeto trocado, pedido que já passou). A tela deve se guiar pela próxima `situacao` ou `pedido`, com um tempo de espera.
- `POST /api/ponte/bilhete` com corpo `{}` em JSON devolve `url` e `protocolos`; abrir com `new WebSocket(url, protocolos)`. Um bilhete por conexão: ao cair, pedir outro.
- Os formatos estão em `packages/contratos/src/tela.ts`. Chega primeiro `aparelhos`, com a lista inteira, e de novo a cada mudança. Depois, `do-aparelho`.
- `enviado` quer dizer que saiu para o PC, não que foi feito. `recusado` traz o motivo.
- `mandar-mensagem` e `parar` levam o nome do `projeto` que está na tela.
- O portal só libera a conexão com `wss://ponte.funcode.com.br` (CSP em `next.config.mjs`). Para testar no PC, acrescentar o endereço local ali.

## Instalar a L3

**Feito em 24/12/2026**, com as chaves de aviso criadas direto na VPS.

Nesta ordem. Nada muda no nginx nem no `compose`.

1. **Chaves de aviso.** Conferir na VPS: `grep -c '^VAPID_PRIVATE_KEY=.' /opt/funcode/portal/portal.env`. Se der 0, gerar um par no PC (`pnpm --filter @funcode/portal exec web-push generate-vapid-keys`) e preencher `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`. Sem elas a tela funciona, mas nenhum aviso sai. A privada é segredo.
2. **Deploy do portal.** Leva a migração `20261228000000_aviso_de_pedido`, a tela e o envio dos avisos.
3. **Banco da ponte:** copiar `infra/vps/ponte-banco.sql` para `/opt/funcode/ponte/ponte-banco.sql` e rodar `funcode-ponte-banco`.
4. **Deploy da ponte:** `gh workflow run deploy-ponte.yml`.

A ponte antiga funciona com o banco novo. A ponte nova sem o passo 3 só não marca o aviso. O Codey só separa os passos por conta depois de uma versão nova instalada no PC.

## Instalar a L4

**Passo 1 feito em 24/12/2026.** O passo 2 vale para a próxima versão do Codey: a única tag até hoje é anterior à ligação com o portal.

Nesta ordem. A ponte, o nginx, o `ponte-banco.sql` e os segredos não mudam.

1. **Deploy do portal:** `gh workflow run deploy-portal.yml`. Leva a migração `20261229000000_avisos_da_sessao`, que só acrescenta. A versão anterior do portal e a ponte no ar funcionam com ela.
2. **Codey:** versão nova por tag, instalada nos PCs. É ele que confere os pedidos; o deploy do portal não troca essa parte.

## O que foi criado

| Onde | O quê | Como desfazer |
|---|---|---|
| DNS (Hostinger) | `A` de `ponte` para o IP da VPS B | Apagar o registro |
| `/opt/funcode/ponte/` (700) | `compose.yaml`, `ponte-banco.sql`, `.env` (senha do usuário no banco); o deploy cria `.release`, `.release-anterior` e `deploy.log` | Depois do Docker, `rm -r /opt/funcode/ponte` |
| `/usr/local/bin/` | `funcode-ponte-deploy` e `funcode-ponte-banco` | Apagar os dois |
| Banco do portal | Usuário `funcode_ponte` | Ver "Desfazer" |
| `/opt/funcode/portal/portal.env` | Linha `PONTE_URL` | Deixar vazia e aplicar |
| `/etc/nginx/sites-available/funcode-ponte` | Site do nginx, com link em `sites-enabled` | Apagar os dois, `nginx -t`, `systemctl reload nginx` |
| `/etc/letsencrypt/` | Certificado de `ponte.funcode.com.br` | `certbot delete --cert-name ponte.funcode.com.br` |
| `/root/.ssh/authorized_keys` | Uma linha nova, que só roda o deploy | Apagar só essa linha |
| Docker | `funcode-ponte-ponte-1` (128 MB, `127.0.0.1:3161`) e a rede `funcode-ponte_entrada`. Usa a rede `funcode-portal_banco`, que é do portal | Na pasta: `RELEASE=x docker compose down` |
| GitHub, segredos | `PONTE_VPS_HOST`, `PONTE_VPS_SSH_KEY`, `PONTE_VPS_KNOWN_HOSTS` | `gh secret delete NOME` |
| GitHub, pacotes | Imagem `funcode-ponte` | Apagar o pacote |

## Instalar (uma vez)

1. **Portal primeiro.** Fazer o deploy do portal: ele leva a migração da ponte. Com `PONTE_URL` vazio, nada muda para o aluno.
2. **Conferir** na VPS: `free -m`, `df -h /opt` (o deploy exige 2 GB livres) e `ss -ltn | grep 3161` (tem de vir vazio).
3. **DNS:** criar o `A` de `ponte`. Esperar `getent hosts ponte.funcode.com.br` mostrar o IP da VPS.
4. **Arquivos:** copiar `infra/vps` para uma pasta temporária da VPS e, dentro dela, como root:

   ```bash
   install -d -m 700 /opt/funcode/ponte
   install -m 644 compose.ponte.yaml /opt/funcode/ponte/compose.yaml
   install -m 644 ponte-banco.sql /opt/funcode/ponte/ponte-banco.sql
   install -m 755 funcode-ponte-deploy funcode-ponte-banco /usr/local/bin/
   funcode-ponte-banco
   ```
5. **nginx e certificado:** primeiro só a parte HTTP, depois o arquivo inteiro.

   ```bash
   sed '/^# HTTPS/,$d' nginx-funcode-ponte.conf > /etc/nginx/sites-available/funcode-ponte
   ln -s ../sites-available/funcode-ponte /etc/nginx/sites-enabled/funcode-ponte
   nginx -t && systemctl reload nginx
   certbot certonly --webroot -w /var/www/certbot -d ponte.funcode.com.br --deploy-hook "systemctl reload nginx"
   install -m 644 nginx-funcode-ponte.conf /etc/nginx/sites-available/funcode-ponte
   nginx -t && systemctl reload nginx
   ```
6. **Chave de deploy:** um par novo no PC, fora do repositório (`ssh-keygen -t ed25519 -N "" -C "github-actions funcode-ponte" -f funcode_ponte_deploy`). Fazer uma cópia do `authorized_keys` e acrescentar uma linha:

   ```
   restrict,command="/usr/local/bin/funcode-ponte-deploy" ssh-ed25519 AAAA... github-actions funcode-ponte
   ```
7. **Segredos no GitHub:** `gh secret set` para os três nomes da tabela. A chave privada entra pela entrada padrão (`< arquivo`), nunca na linha de comando.
8. **Primeiro deploy:** `gh workflow run deploy-ponte.yml`.
9. **Conferir:** `https://ponte.funcode.com.br/saude` responde `{"ok":true}`; `/codey` aberto no navegador responde 426; `free -m` de novo.
10. **Ligar no portal**, depois do deploy do portal com a L2 e da chave do passe (`docs/PORTAL.md`, "Chave do passe"): em `portal.env`, `PONTE_URL=wss://ponte.funcode.com.br`; depois `cd /opt/funcode/portal && export RELEASE=$(cat .release) && docker compose up -d portal`.

## Deploy e volta

Só à mão: `gh workflow run deploy-ponte.yml`. Baixa, sobe e confere a saúde. Se a versão nova não responde, a anterior volta sozinha e o workflow fica vermelho. Quem está conectado cai por alguns segundos e volta sozinho.

- Mudou a migração ou `ponte-banco.sql`: deploy do portal, copiar o SQL, `funcode-ponte-banco` e só então o deploy da ponte.
- O deploy não reinstala os arquivos de `infra/vps`. Mudou algum, copiar de novo.
- Voltar à mão: `cd /opt/funcode/ponte && export RELEASE=$(cat .release-anterior) && docker compose up -d ponte && echo "$RELEASE" > .release`.

**Ver o que acontece:** `docker logs funcode-ponte-ponte-1`. Uma linha por evento, sem chave, bilhete ou conversa.

## Desfazer

Primeiro `PONTE_URL` vazio no portal. Depois os itens da tabela, do Docker para o DNS. O usuário do banco sai por último:

```bash
docker exec funcode-portal-banco-1 psql -U funcode -d funcode -c "DROP OWNED BY funcode_ponte" -c "DROP ROLE funcode_ponte"
```

As tabelas da migração ficam: vazias, não atrapalham.
