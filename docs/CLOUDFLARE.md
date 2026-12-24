# Publicar no Cloudflare Pages

O botão **Publicar** do Codey põe o projeto do aluno no Cloudflare Pages, na conta dele. Conferido na documentação da Cloudflare em 24/12/2026; as fontes estão em CONTEXTO, seção 40.

Hoje o aluno entra com um **token** que ele mesmo cria. Isso funciona sem nenhum cadastro nosso. O login pelo site da Cloudflare, mais fácil, já está pronto no Codey e espera o cadastro abaixo.

## Testar com uma conta de verdade (fazer uma vez)

Nada foi testado na Cloudflare real, só em uma Cloudflare falsa local. Com uma conta de teste:

1. No Codey, criar um projeto com o modelo **Página** e abrir **Publicar**, no alto do projeto.
2. Clicar em **Criar o token**. Na Cloudflare, a permissão deve vir marcada: **Account, Cloudflare Pages, Edit**, e nenhuma outra. Continuar até **Create token** e copiar.
3. Colar no Codey. Deve aparecer a escolha do endereço. Se ele pedir o código da conta, anotar: quer dizer que esse token não lista contas.
4. Escolher um nome, confirmar e publicar. Medir quanto tempo leva até "Seu projeto está no ar!".
5. Abrir o código QR com a câmera do celular. Conferir a página e a letra miúda do endereço.
6. Mudar um texto no projeto. A tela deve dizer que há mudanças. Publicar de novo e recarregar no celular.
7. Repetir do 4 ao 5 com o modelo **Jogo da nave** e jogar com o dedo.
8. Criar um projeto do Pages pelo painel da Cloudflare e tentar usar o mesmo nome no Codey: ele tem que parar e perguntar.
9. Publicar um projeto com uma imagem de nome com acento (`foto do João.png`) e ver se ela abre.
10. Na Cloudflare, apagar o token e publicar de novo: o Codey deve pedir para entrar outra vez.
11. Entrar com outro token, usar **Tirar do ar** e conferir no painel que o projeto sumiu.
12. Clicar em **Sair**, conferir o aviso e apagar o token na Cloudflare.

Anotar o que for diferente em CONTEXTO, seção 40.

## Ligar o login pelo site (só o dono)

Com ele, o aluno clica em **Entrar na Cloudflare**, autoriza no navegador e pronto. Não há token para copiar.

1. Na conta da Cloudflare que será dona do cadastro, abrir **Manage Account > OAuth clients > Create client**.
2. Preencher:

| Campo | O que pôr |
|---|---|
| Client name | `Codey do Fun Code` |
| Response type | `code` |
| Grant type | Authorization Code e Refresh Token |
| Token authentication method | **None** (app de computador, com PKCE) |
| Redirect URLs | `http://127.0.0.1:4780/cloudflare/volta` |

3. Em **scopes**, marcar só a escrita do **Pages**. Se a tela exigir, também a leitura da conta. Anotar o nome exato de cada escopo. Fora da tela, a lista sai em `GET https://api.cloudflare.com/client/v4/oauth/scopes`.
4. **Não** gerar nem guardar client secret: o Codey não usa.
5. Testar antes de tornar público, com a própria conta dona. Abrir o Codey com `CODEY_CLOUDFLARE_CLIENT_ID` e `CODEY_CLOUDFLARE_ESCOPOS` (os escopos separados por espaço) e fazer o roteiro acima.
6. Preencher os dois valores em `apps/codey/src/publicar/cloudflare-app.ts`. Nenhum dos dois é segredo.
7. Para qualquer aluno poder entrar, tornar o cadastro **público**. A Cloudflare pede logo, site, escopos e a prova de que o domínio é seu, com um registro TXT no DNS. **Tornar público não tem volta.**
8. Lançar uma versão nova do Codey.

**Dúvida que só o teste responde:** a documentação não diz se aceita o retorno em `http://127.0.0.1`. Se a Cloudflare recusar, o token continua funcionando.
