# Portal (app.funcode.com.br)

**Situação:** no ar em https://app.funcode.com.br desde 23/12/2026, na VPS B. Cadastro fechado, sem e-mail, fora do Google. Curso carregado e em rascunho. O deploy continua só manual.

Next.js e PostgreSQL 16 em dois contêineres na VPS B. O GitHub monta a imagem; a VPS só baixa.

## O que será criado

| Onde | O quê | Como desfazer |
|---|---|---|
| DNS (Hostinger) | `A` de `app` para o IP da VPS B | Apagar o registro |
| `/opt/funcode/portal/` (700) | `compose.yaml`, `.env` (senha do banco), `portal.env`, `backup.env`; o deploy cria `.release`, `.release-anterior` e `deploy.log` | Depois do Docker, `rm -r /opt/funcode/portal` |
| `/opt/funcode/backups/portal/` (700) | Backups do banco | Guardar uma cópia e apagar a pasta |
| `/usr/local/bin/` | `funcode-portal-deploy`, `funcode-portal-backup`, `funcode-portal-restaurar` | Apagar os três |
| `/etc/systemd/system/` | `funcode-portal-backup.service` e `.timer` (todo dia, 3h40 no fuso da VPS) | `systemctl disable --now funcode-portal-backup.timer`, apagar os dois, `systemctl daemon-reload` |
| `/etc/nginx/sites-available/funcode-app` | Site do nginx, com link em `sites-enabled` | Apagar os dois, `nginx -t`, `systemctl reload nginx` |
| `/etc/letsencrypt/` | Certificado de `app.funcode.com.br` | `certbot delete --cert-name app.funcode.com.br` |
| `/root/.ssh/authorized_keys` | Uma linha nova, que só roda o deploy | Apagar só essa linha |
| Docker | `funcode-portal-portal-1` (512 MB, `127.0.0.1:3160`), `funcode-portal-banco-1` (384 MB, sem porta), redes `funcode-portal_banco` e `funcode-portal_saida`, volume `funcode-portal_dados` | Na pasta: `RELEASE=x docker compose down`. Com `-v`, **apaga o banco** |
| GitHub, segredos | `PORTAL_VPS_HOST`, `PORTAL_VPS_SSH_KEY`, `PORTAL_VPS_KNOWN_HOSTS` | `gh secret delete NOME` |
| GitHub, pacotes | Imagem `funcode-portal` | Apagar o pacote |

Nada da landing nem dos outros projetos é alterado.

## Instalar (uma vez)

1. **Conferir** na VPS: `free -m`, `df -h /opt` (o deploy exige 4 GB livres) e `ss -ltn | grep 3160` (tem de vir vazio).
2. **DNS:** criar o `A` de `app`. Esperar `getent hosts app.funcode.com.br` mostrar o IP da VPS.
3. **Arquivos:** copiar `infra/vps` para uma pasta temporária da VPS e, dentro dela, como root:

   ```bash
   install -d -m 700 /opt/funcode/portal /opt/funcode/backups/portal
   install -m 644 compose.portal.yaml /opt/funcode/portal/compose.yaml
   install -m 600 portal.env.example /opt/funcode/portal/portal.env
   install -m 600 portal-backup.env.example /opt/funcode/portal/backup.env
   install -m 755 funcode-portal-deploy funcode-portal-backup funcode-portal-restaurar /usr/local/bin/
   install -m 644 funcode-portal-backup.service funcode-portal-backup.timer /etc/systemd/system/
   (umask 077; echo "BANCO_SENHA=$(openssl rand -hex 24)" > /opt/funcode/portal/.env)
   sed -i "s|^AUTH_SECRET=.*|AUTH_SECRET=$(openssl rand -base64 32)|" /opt/funcode/portal/portal.env
   ```

   Não trocar `BANCO_SENHA` depois do primeiro deploy: o banco guarda a senha de quando nasceu.
4. **nginx e certificado:** primeiro só a parte HTTP, depois o arquivo inteiro.

   ```bash
   sed '/^# HTTPS/,$d' nginx-funcode-app.conf > /etc/nginx/sites-available/funcode-app
   ln -s ../sites-available/funcode-app /etc/nginx/sites-enabled/funcode-app
   nginx -t && systemctl reload nginx
   certbot certonly --webroot -w /var/www/certbot -d app.funcode.com.br --deploy-hook "systemctl reload nginx"
   install -m 644 nginx-funcode-app.conf /etc/nginx/sites-available/funcode-app
   nginx -t && systemctl reload nginx
   ```
5. **Chave de deploy:** criar um par novo no PC (`ssh-keygen -t ed25519 -N "" -C "github-actions funcode-portal" -f funcode_portal_deploy`), fora do repositório. Fazer uma cópia do `authorized_keys` e acrescentar uma linha:

   ```
   restrict,command="/usr/local/bin/funcode-portal-deploy" ssh-ed25519 AAAA... github-actions funcode-portal
   ```
6. **Segredos no GitHub:** `gh secret set` para os três nomes da tabela. A chave privada entra pela entrada padrão (`< arquivo`), nunca na linha de comando.
7. **Primeiro deploy:** `gh workflow run deploy-portal.yml`.
8. **Conteúdo e admin**, na VPS (a senha do admin aparece uma vez só):

   ```bash
   cd /opt/funcode/portal && export RELEASE=$(cat .release)
   docker compose run --rm portal seed
   docker compose run --rm -e ADMIN_EMAIL=... portal admin
   ```
9. **Backup:** `systemctl daemon-reload && systemctl enable --now funcode-portal-backup.timer`, depois `systemctl start funcode-portal-backup` e uma restauração (abaixo).
10. **Conferir:** `https://app.funcode.com.br/api/health` responde `{"ok":true}`; entrar como admin; `free -m` de novo.

O curso nasce não publicado: publicar em Admin, Curso.

## Deploy

Só à mão: `gh workflow run deploy-portal.yml`. Ordem: testes, imagem, trava, baixar, **backup**, migração, subir, conferir a saúde. O portal sai do ar por alguns segundos na troca.

- **Imagem que não baixa ou migração que falha:** a versão no ar nem é tocada.
- **Versão nova que não responde:** a anterior volta sozinha e o workflow fica vermelho.
- **O log do GitHub é público.** O detalhe fica em `/opt/funcode/portal/deploy.log`, na VPS.
- **O deploy não reinstala os arquivos de `infra/vps`.** Mudou algum, copiar de novo.
- **O deploy não roda o seed.** Mudou `conteudo/`, rodar o seed depois.

### Instalar a E3 (exercícios)

Sem migração nova e sem chave nova. Nesta ordem:

1. `gh workflow run deploy-portal.yml`.
2. Na VPS, publicar as missões da semana 1 na versão 2:

   ```bash
   cd /opt/funcode/portal && export RELEASE=$(cat .release)
   docker compose run --rm portal seed
   ```
3. Só então soltar a versão nova do Codey (pela tag). O Codey antigo continua funcionando com o portal novo.

### Instalar a E4 (link do repositório)

Sem migração e sem chave nova. Nesta ordem:

1. `gh workflow run deploy-portal.yml`.
2. Na VPS, o mesmo `seed` da E3, que publica a missão s01-m2 na versão 3.
3. Só então soltar a versão nova do Codey.

Se o Codey novo chegar antes do portal, o link do repositório espera na fila do PC.

### Instalar a E5 (link publicado)

Sem migração, sem chave nova e sem `seed`: nenhuma missão mudou, e a coluna `linkPublicado` já existe. Rodar `gh workflow run deploy-portal.yml` e só então soltar a versão nova do Codey. Se o Codey chegar antes, o link espera na fila do PC.

### Instalar a A1 (telão e celular)

Tem migração nova (`20261230000000_aula_ao_vivo`, só acrescenta uma coluna) e nenhuma chave nova. Nesta ordem:

1. `gh workflow run deploy-portal.yml` (a migração roda no deploy).
2. Na VPS, o mesmo `seed` da E3, que grava os slides das 12 semanas. Sem ele a tela do professor não tem aula para escolher.

O endereço que aparece no telão sai de `PUBLIC_APP_URL`. Mudou um texto de `conteudo/semanas`, rodar o seed de novo: nasce um roteiro novo, e aula em andamento ou já dada continua com o antigo. O teste longo dos 30 celulares roda no PC: `pnpm --filter @funcode/portal build` e `pnpm --filter @funcode/portal aula:longa` (uns 5 minutos).

### Instalar a A2 (missão da aula)

Tem migração nova (`20261231000000_missao_da_aula`: duas tabelas e duas colunas opcionais) e nenhuma chave nova. Basta `gh workflow run deploy-portal.yml`. Não precisa de seed (os slides da A1 já dizem qual é a missão), nem de mexer na ponte ou no SQL dela. O convite só aparece em Codey com esta versão; o antigo continua igual, sem convite. Publicar o portal antes do instalador.

**O que a volta não desfaz:** a migração. A versão anterior roda com o banco novo. Por isso toda migração precisa servir às duas versões: primeiro acrescentar e, só em um deploy seguinte, remover.

**Migração que falhou** bloqueia os próximos deploys, até ser marcada como desfeita. Olhar o `deploy.log`, corrigir no repositório e rodar com o SHA que falhou:

```bash
cd /opt/funcode/portal
RELEASE=<sha que falhou> docker compose run --rm portal prisma migrate resolve --rolled-back <nome da migração>
```

**Voltar à mão** para a versão anterior:

```bash
cd /opt/funcode/portal && export RELEASE=$(cat .release-anterior)
docker compose up -d --no-deps portal && echo "$RELEASE" > .release
```

## Backup

- Diário: `diario-*.dump`, por 14 dias (`RETENCAO_DIAS`). Antes de cada migração: `deploy-*.dump`, os 5 últimos.
- Cada arquivo é lido inteiro antes de valer. Um backup que falha não apaga os antigos.
- **Cópia fora da VPS: destino ainda não escolhido.** Preencher `COPIA_COMANDO` em `backup.env` com um comando que cifre e envie `$1`: o arquivo tem dados pessoais. Sem ela, perder a VPS é perder o banco. Precisa existir antes da primeira matrícula.
- **Falha:** a unidade do systemd fica em erro, aparece `ULTIMA-FALHA` na pasta dos backups e o próximo deploy avisa. Para receber mensagem, preencher `AVISO_COMANDO`. Um backup que nem chega a rodar (VPS desligada) não avisa ninguém.

## Restaurar

Testar um backup, sem tocar no banco em uso: `funcode-portal-restaurar /opt/funcode/backups/portal/<arquivo>.dump`. Ele restaura em um banco separado, compara as linhas de cada tabela e apaga a cópia.

**Voltar os dados de verdade** (perde o que entrou depois do backup):

```bash
cd /opt/funcode/portal && export RELEASE=$(cat .release)
docker compose stop portal
funcode-portal-backup
funcode-portal-restaurar /opt/funcode/backups/portal/<arquivo>.dump --manter   # mostra o nome da cópia
docker compose exec -T banco psql -U funcode -d postgres -1 -v ON_ERROR_STOP=1 \
  -c "ALTER DATABASE funcode RENAME TO funcode_antes" -c "ALTER DATABASE <cópia> RENAME TO funcode"
docker compose start portal
```

Com a ponte instalada ([PONTE.md](PONTE.md)), pará-la antes do `ALTER DATABASE`, que recusa um banco em uso, e religar depois:

```bash
(cd /opt/funcode/ponte && export RELEASE=$(cat .release) && docker compose stop ponte)
# ... os comandos acima ...
funcode-ponte-banco
(cd /opt/funcode/ponte && export RELEASE=$(cat .release) && docker compose start ponte)
```

Em um servidor novo, criar o usuário da ponte antes de restaurar, senão a restauração para no meio: `docker compose exec banco createuser -U funcode funcode_ponte`.

Conferir o portal e só então apagar o antigo: `docker compose exec banco dropdb -U funcode funcode_antes`. Se o backup for de antes de uma migração, voltar também a versão ou rodar `docker compose run --rm portal migrar`.

## Chaves do `portal.env`

Mudou o arquivo, aplicar com `export RELEASE=$(cat .release); docker compose up -d portal`.

- `CADASTRO_ABERTO`: só `sim` abre o cadastro pela própria pessoa. Fechado, a tela avisa, o servidor recusa e o admin cria contas em Pessoas.
- `SMTP_*`: vazio, nada é enviado. A tela de recuperar a senha manda pedir uma senha provisória à equipe, e o link nunca vai para o log. O DNS do domínio ainda proíbe e-mail (`docs/INFRA.md`).
- `PONTE_URL`: vazio, a ligação com o Codey some das telas e o servidor recusa. Ligar só com a ponte no ar (`docs/PONTE.md`).
- `PASSE_CHAVE_PRIVADA`: segredo que assina o passe de 14 dias do Codey. Vazio ou inválido, o portal segue igual e não emite passe. Passos em "Chave do passe".
- Trocar `AUTH_SECRET` derruba todas as sessões.
- `PAGAMENTO`: `desligado` (padrão e o valor em produção), `simulado` ou `asaas`.
  - `desligado`: a compra não aparece e o servidor recusa.
  - `simulado`: Asaas falso dentro do próprio portal, com a faixa "Ambiente de teste. Nada é cobrado.". Recusado em `funcode.com.br`.
  - `asaas`: **cobra de verdade**. Só liga com `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN` e a frase de `PAGAMENTO_LIBERADO` (em `apps/portal/src/server/configuracao.ts`).
  - Configuração errada desliga a compra e escreve o motivo no log; o portal continua no ar.

## Chave do passe

O Codey traz a chave pública (`CHAVE_PUBLICA` em `apps/codey/src/portal/passe.ts`); a privada fica só na VPS. São um par: trocar uma exige trocar a outra e publicar um Codey novo.

Instalar, com a chave privada em um arquivo fora do repositório. Na VPS, como root:

1. Fazer o deploy do portal com a L2.
2. Abrir `/opt/funcode/portal/portal.env` em um editor e pôr o valor em `PASSE_CHAVE_PRIVADA=`, sem aspas e em uma linha. Não passar o valor na linha de comando.
3. `chmod 600 /opt/funcode/portal/portal.env`
4. `cd /opt/funcode/portal && export RELEASE=$(cat .release) && docker compose up -d portal`
5. Conferir com um Codey conectado: Ajustes, Portal mostra "Acesso confirmado".
6. Apagar o arquivo do PC.

Par novo, se a chave vazar ou se perder (a primeira linha vai para o `portal.env`, a segunda para `CHAVE_PUBLICA`; não rodar com a tela compartilhada):

```bash
node -e 'const {publicKey:p,privateKey:k}=require("node:crypto").generateKeyPairSync("ed25519");console.log(k.export({type:"pkcs8",format:"der"}).toString("base64"));console.log(p.export({type:"spki",format:"der"}).toString("base64"))'
```

## Cobrar de verdade

O Fun Code é um conceito, sem venda: nada disto foi feito. Se um dia mudar, falta nesta ordem:

1. Conta Asaas do Fun Code e chave do ambiente de testes. Repetir lá os casos de `apps/portal/testes/pagamento.test.ts`, que hoje rodam contra um Asaas falso.
2. Termo revisado por advogado (`apps/portal/src/lib/termo.ts` é provisório).
3. Decidir parcelamento, renovação e devolução parcial. A devolução é feita no Asaas; o portal só acompanha.
4. E-mail funcionando e cópia do backup fora da VPS.
5. Aviso do Asaas em `https://app.funcode.com.br/api/pagamentos/aviso`, com um token novo de 32 letras ou mais. A fila dele pausa depois de 15 falhas; a conferência do portal, a cada 10 minutos, cobre a pausa.
6. Chave de produção, liberação e uma compra real pequena, devolvida em seguida.
