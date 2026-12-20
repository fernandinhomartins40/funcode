# Landing (funcode.com.br)

Página estática em `apps/site/publico`, sem build. Um contêiner nginx na VPS serve tudo, inclusive imagens e fontes.

## Deploy

Push na `main` que mexa em `apps/site/**` → testes → imagem no GHCR → a VPS baixa e sobe → conferência em `https://funcode.com.br/saude`. Se a versão nova não responder, a VPS volta para a anterior.

- Porta local: 3162. Pasta na VPS: `/opt/funcode/site`. Comando: `/usr/local/bin/funcode-site-deploy`.
- A chave do GitHub só roda esse comando.
- Segredos no GitHub: `VPS_HOST`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`.
- Mudou algo em `infra/vps/`? O deploy não reinstala esses arquivos: copie para a VPS e rode `nginx -t` antes de recarregar.

## Onde mudar

- Textos e preços: `index.html`.
- Etapas, cidades, passos do Codey e pedidos do jogo: listas no começo de `app.js`.
- Imagens: WebP ou AVIF, até 200 KB (o teste barra acima disso). O cache é de 30 dias, então **trocou a imagem, troque o nome do arquivo**.
- Imagem nova: primeiro o kit da marca; se faltar, gerar pelo Codex no mesmo estilo, em PNG sem fundo.

## Antes de divulgar

- [ ] Trocar depoimentos, nomes e projetos por casos reais, com autorização. Hoje são inventados.
- [ ] Confirmar datas, vagas, cidades e o preço do online (R$ 1.190 é exemplo).
- [ ] Confirmar as exigências de computador.
- [ ] Ligar os botões de inscrição ao portal. Hoje só mostram um aviso e não enviam dados.
- [ ] Publicar contato, política de privacidade e termos.
- [ ] Tirar o aviso "Site em preparação" do rodapé.
- [ ] Liberar o Google: tirar o `meta robots` do `index.html` e o `X-Robots-Tag` do `nginx.conf`.
