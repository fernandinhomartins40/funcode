# Infraestrutura

## VPS e domínio (leitura em 20/12/2026, nada foi alterado)

| | VPS A | VPS B | VPS C |
|---|---|---|---|
| Host | srv953808 | srv953800 | srv2288899 |
| IP | 72.60.10.112 | 72.60.10.108 | 189.12.82.221 |
| Plano | KVM 2 (2 vCPU, 8 GB, 100 GB) | KVM 4 (4 vCPU, 16 GB, 200 GB) | KVM 2 (2 vCPU, 8 GB, 100 GB) |
| Sistema | Ubuntu 22.04 | Ubuntu 22.04 | Ubuntu 26.04 |
| Estado | **disco em 96%**, sem swap | disco em 64%, 7,4 GB de RAM disponíveis, swap toda usada | criada em 18/12/2026, uso a confirmar |

- funcode.com.br: registrado em 16/12/2026, vence em 16/12/2027, DNS na Hostinger.
- Desde 20/12/2026, `A` de funcode.com.br aponta para a **VPS B** (antes: `2.57.91.91`, página estacionada). `www` é CNAME do domínio. HTTPS do Let's Encrypt com renovação automática.
- O DNS bloqueia e-mail hoje (SPF `-all`, MX nulo, DMARC `reject`). Precisa mudar antes de enviar e-mail pelo domínio.
- Portas e contêineres foram lidos com `ss -ltn` e `docker ps`.

- VPS C: o acesso por SSH com a chave deste PC foi recusado. Não aparece nos repositórios consultados.
- Portas ocupadas na VPS B: 22 53 80 443 1936 3001 3002 3050 3060 3091 3092 3095 3096 3097 3100 3101 3120 3121 3130 3140 3150 3151 3190 3196 3200 3210 3710 3900 3901 7003 8290 8390 18789 65529.
- **Em uso pelo Fun Code:** 3162 (landing), pasta `/opt/funcode/site`, nginx `sites-available/funcode`.
- **Portal:** 3160, `/opt/funcode/portal`, nginx `funcode-app`, chave `~/.ssh/funcode_portal_deploy` (só roda o deploy). Cópia das chaves anteriores: `authorized_keys.bak-funcode-portal`.
- Livre e reservada: 3161 (ponte), ainda não instalada. O que será criado está em [PONTE.md](PONTE.md). Conferir de novo antes do deploy.
- **Portal:** ainda não instalado. O que será criado e como desfazer está em [PORTAL.md](PORTAL.md).
- A chave SSH de deploy fica em `~/.ssh/funcode_deploy` no PC do dono e em segredo no GitHub; só roda `/usr/local/bin/funcode-site-deploy`. Cópia das chaves anteriores na VPS: `/root/.ssh/authorized_keys.bak-funcode`.
- A conexão do GitHub Actions até a VPS expirou uma vez (20/12/2026); o workflow tenta até 4 vezes.
