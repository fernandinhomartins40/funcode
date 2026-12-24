# Fun Code: contexto e levantamento

Registro vivo do que foi pedido, descoberto e decidido. Ler antes de continuar o projeto em outra conversa.
Última atualização: 20/12/2026.

## 1. O que o dono pediu

- **Fun Code** (funcode.com.br): curso para **maiores de 18 anos**, em geral recém-saídos do terceirão, criarem **aplicativos e jogos com IA**. Visual jovem, mas não é curso infantil.
- **Duas modalidades:** presencial com apoio online (Palmital, em parceria com uma faculdade, e cidades da região) ou **só online**, com vídeos gravados, para o Brasil inteiro. Sem lives.
- **Codey:** app de Windows, cópia do **Fuseco** dentro do repositório `funcode`. Fuseco e Codey seguem como **dois produtos separados**. Na fala do dono, "codebase" quer dizer Codey.
- **Manter a esfera**, que também ensina. Passos guiados, exercícios, painel para facilitar a programação e uso livre, sem ajuda.
- **Nada do projeto do aluno na nuvem:** fica no PC e no GitHub dele. A nuvem mostra o Codey de longe, como o Remote Control do Claude, e guarda só dados como nome do projeto.
- **Página da família e amigos** fica, para o aluno compartilhar o que faz (não é controle dos pais).
- **Aprender IA é o esqueleto, não uma cópia:** adaptar visual, textos, rotinas e ensino. Manter a aula no telão com o celular acompanhando.
- **Publicar:** botão para front-end no começo, Supabase para back-end e VPS com GitHub Actions no avançado.
- **Módulos extras pagos à parte:** aplicativo nativo e IA dentro do aplicativo.
- **Vídeos:** roteiro para o dono gravar e aulas em motion, no método do Fuse Aprova, para gravar menos.
- A trajetória do dono alimenta o curso (exemplos, ordem, erros). **O foco do curso não muda por causa dela.**
- O artefato visual virou plano em 20/12/2026: landing no ar e implementação descrita em `docs/PLANO.md` e `docs/AGENTES.md`.
- Registrar o aprendizado em MD.

## 2. Identidade visual

Arquivos em `identidade-visual/` (94 arquivos, 135 MB, vindos do Drive do dono).

| Cor | Hex | Papel |
|---|---|---|
| Roxo | `#6339F5` | Primária |
| Lima | `#C9FA45` | Destaques e botões |
| Quase preto | `#161329` | Contraste |
| Lavanda | `#F5F3FC` | Base |

- Títulos em **Sora**, textos em **Inter**. O Fuseco já usa as duas fontes.
- Logo com no mínimo 120 px; respiro igual à altura do triângulo; sem distorcer, recolorir ou aplicar efeitos.
- Lima não serve para texto em fundo claro (contraste de cerca de 1,2:1).
- Pendências: logo em SVG; roxo e lima dos PNGs diferem do manual; falta o logo para fundo roxo; PNGs pesados para web; depoimentos da landing de referência parecem fictícios.

## 3. Repositórios que servem de base

### Fuseco = `C:\FuseDev\codefuse` (GitHub `codefuse`), versão 1.7.0
- Electron + Node/TypeScript + Express + `ws`; tela em React 18 + Vite + Tailwind 4. Servidor local em `127.0.0.1:4777`.
- IAs: Claude (Agent SDK), Codex (`codex app-server`) e Antigravity (`agy`).
- Já tem: contas separadas por pasta, equipe de IAs por projeto, coordenador com plano que espera o ok, cartões Permitir/Negar, portão (lint, tipos, testes e build), cópias isoladas (`git worktree`), voz, memória de projeto, controle de gasto e geração de mídia.
- **Controle remoto já existe** (no Fuseco; no Codey foi trocado na L2, seção 33): `src/ponte.ts` abre um túnel de saída até o Fuse Control (`wss://.../api/ponte`), sem abrir porta no PC. Hoje serve a **um** dono; para alunos precisa ser multiusuário.
- Regras herdadas: nunca trocar de conta sozinho; nunca ler credenciais; servidor só em `127.0.0.1`; chaves no cofre do Windows.
- Instalador sem assinatura digital: o SmartScreen avisa. Resolver antes de vender.

### Fusemotion = `C:\FuseDev\fuse-motion`
- Prova de que o Fuseco vira outro produto. Reaproveita só os motores do Claude e do Codex.
- Traz pronto: assistente em passos (estilo, marca, roteiro, estúdio), prévia ao vivo, cursores dos agentes, login da IA dentro do app, Node embutido, **licença assinada** (vale 14 dias offline), compra por **Pix (Asaas)** e instalador gerado pelo GitHub Actions.
- O princípio "o dono não vê código" vira, no Codey, "vê quando estiver pronto para entender".

### Aprender IA = GitHub `aprender-ia` (aprenderia.site)
- Portal de cursos **pronto e no ar**, base natural do EAD. Turborepo + pnpm, Next.js 15, Prisma, PostgreSQL 16, Auth.js, Tailwind + shadcn/ui e PWA.
- Aluno: trilha, aula, lição, missões, conquistas, diário, projeto final, certificados e planos.
- Admin: cursos, aulas, alunos, turmas, planos, assinaturas, cobranças, financeiro, gamificação, landing, notificações, e-mail, relatórios e auditoria.
- Banco já tem curso, módulo, lição, exercício, progresso, sequência, conquista, missão, turma, encontro, presença, plano, assinatura, pagamento e push.

### Outros
- `cursos`: método da Regra dos 7 minutos, duelos de prompt, caça ao erro e gerador de apostilas.
- `fuse-acesso`: passe assinado (Ed25519) para apps de desktop, com limite de aparelhos.
- `fuse-control`: catálogo, saúde das VPS e conector `Fuse Admin v1`.
- `velomail`: e-mails transacionais.

## 4. Stack e deploy habituais

- TypeScript, React, Next.js ou Vite, Tailwind + shadcn/ui, Prisma e PostgreSQL 16 em Docker.
- Push na `main` > GitHub Actions testa > monta a imagem > GHCR > a VPS só baixa, migra e sobe, com volta automática se falhar.
- nginx do host > porta local > contêineres com limite de CPU, memória e log.

## 5. Infraestrutura

Detalhes, IPs e portas em `docs/INFRA.md`.
Resumo: portal e ponte na VPS B (portas 3160 e 3161); VPS C não é necessária no início; VPS A fora, por falta de disco. A landing está no ar em https://funcode.com.br (porta 3162, ver `docs/LANDING.md`).

## 6. Regras de IA

- Alunos são maiores de 18 (decisão do dono em 20/12/2026), então as regras para menores saíram do plano. A compra pede a confirmação da idade.
- **Login do Claude em produto de terceiros:** a Anthropic pede aprovação prévia. Não depende da idade; ver antes de vender com Claude. https://code.claude.com/docs/en/agent-sdk/overview

## 7. Proposta atual (versão de 20/12/2026, aguardando o dono)

Página em `docs/proposta/index.html`. Roteiros em `docs/ROTEIROS.md` e `conteudo/semanas/`. Ementa em `docs/PLANO-DE-AULA.md`. Negócio em `docs/NEGOCIO.md`.

- **Codey, três telas:** Início (esfera, projetos em volta, próximo passo), Oficina (guia, jogo ou app, Painel, Código, Histórico e conversa) e Exercícios.
- **Esfera:** cada arco do anel é um passo. Cores: lavanda espera, vermelho ouve, roxo pensa, lima fala. Também mostra o ciclo Pedir, Planejar, Criar, Testar e Salvar.
- **Painel ligado ao código:** o controle marca a linha que mudou, e mudar a linha move o controle.
- **Com guia ou sem guia:** a mesma tela. O passo só fecha quando o aluno faz.
- **IA pelo CLI**, com a conta do próprio aluno. Sem API.
- **Repositório:** `apps/codey`, `apps/portal`, `apps/ponte`. O Codey troca nome, identificador, pasta de dados, nomes no cofre, porta (4780) e endereço da ponte.
- **Aula ao vivo:** base em `LessonScript`, `ScriptStep`, `LiveSession` e `StepProgress` do Aprender IA. Novo: abrir missão no Codey da turma, votação, código no slide, quem travou e em qual passo.
- **Currículo:** 12 semanas. Começar (1 a 3), Aplicativos (4 a 6), Jogos (7 a 9), Mundo real (10 a 12).
- **Vídeos:** 72, sendo 12 aberturas com o dono, 36 motions e 24 gravações de tela.
- **Publicar:** Cloudflare Pages recomendado; Netlify de reserva. O botão usa a API; o MCP serve para a IA explicar falhas.
- **Hospedagem:** portal e ponte na VPS B. A VPS C não é necessária para começar.

## 8. Decisões pendentes (recomendação primeiro)

1. Novo Codey: seguir nesta direção.
2. Computador: notebook do aluno, e não o laboratório da faculdade.
3. IA das aulas: a que o aluno já tiver.
4. Botão Publicar: Cloudflare Pages.
5. Divisão com a faculdade: percentual a informar.
6. Módulos extras: entram ou não na divisão.
7. Narração dos motions: voz do dono, clonada com autorização dele.
8. Preço do curso só online.
9. Depois de um ano: renovar só a plataforma.
Decidido em 20/12/2026: `codefuse`, `funcode` e `fuse-motion` **continuam públicos por enquanto**. O dono estourou o limite do GitHub Actions e, com repositório privado, ficaria sem deploy e automações. Não sugerir de novo; ele avisa se mudar.

## 9. Cuidados aprendidos

- **Rodar uma cópia do Fuseco liga o túnel real.** Mesmo com `PAINEL_DADOS` separado, ele usa as chaves do cofre do Windows: conecta ao Fuse Control e pode gastar crédito do DeepSeek. Antes de abrir uma cópia, criar a configuração da ponte com `ligado: false` e bloquear as chaves. O Codey precisa de nomes próprios no cofre.
- O `node_modules` de `C:\FuseDev\codefuse` está incompleto (faltam `tsx` e `express`). Os prints vieram do app empacotado em `release/win-unpacked`.
- **Tudo fica no Git**, inclusive marca, proposta, negócio e infraestrutura (pedido do dono em 20/12/2026): as pastas locais podem ser apagadas. O repositório é público por enquanto e o dono vai torná-lo privado ao terminar a implementação. Só senhas e chaves ficam fora.

## 10. O que a trajetória do dono mostra

Leitura de 20/12/2026: 215 repositórios no GitHub (171 com código próprio, sem cópias de projetos abertos) e 922 pedidos salvos do Claude Code desde outubro. O histórico do Codex e o das outras ferramentas não foram lidos. Os números dizem se a prática existe no repositório, não a qualidade.

| Projetos criados em | Quantos | Testes | Deploy automático | Imagem no GHCR | Volta de versão | Correções nos commits |
|---|---:|---:|---:|---:|---:|---:|
| abr a jun/2025 | 42 | 5% | 17% | 5% | 7% | 32% |
| jul a ago/2025 | 27 | 30% | 67% | 11% | 33% | 51% |
| set a dez/2025 | 50 | 14% | 22% | 8% | 12% | 57% |
| jan a jul/2026 | 22 | 55% | 73% | 27% | 23% | 37% |
| ago a dez/2026 | 30 | 70% | 90% | 60% | 43% | 20% |

- Ferramentas, segundo o dono: Hostinger, Lovable, Cursor e, hoje, VS Code com Claude e Codex. Os commits mostram também Replit em junho de 2025.
- 85 dos 171 projetos não mudaram depois dos primeiros 15 dias. Vira a lição "termine um antes de abrir outro".
- Ferramentas mais comuns: React (152), TypeScript (150), Zod (141), Tailwind (139), Vite (129), Express (79), Prisma (70). Supabase aparece em 9.
- Os padrões atuais estão em `fuse-engineering-standard`. Usar como régua e como base das regras do Codey.

## 11. Publicação e back-end (conferido em 20/12/2026)

- **Cloudflare Pages grátis:** 500 publicações por mês. Uso comercial conferido na E5 (seção 40). https://developers.cloudflare.com/pages/platform/limits/
- **Netlify grátis:** 300 créditos por mês e 15 por publicação, ou seja, 20 publicações; depois pausa. https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/
- **Vercel Hobby:** só uso pessoal, sem fins comerciais. https://vercel.com/docs/limits/fair-use-guidelines
- **Supabase grátis:** 2 projetos ativos, 500 MB de banco, pausa após cerca de uma semana parado. https://supabase.com/pricing

## 12. Aulas em motion, método do Fuse Aprova

- Plano em `C:\FuseDev\fuseaprova\docs\videoaulas\PLANO.md`; código em `marketing\stories-palmital` (Remotion 4.0.539, `src/videoaula`, `scripts/roteiro-md.py`, `narracao.py`, `lote.py`).
- Roteiro em MD vira JSON; cada cena usa um tipo pronto (texto, cartões, comparação, conta, barra, resumo). Faltam cenas de código, terminal e caminho dos dados.
- Render no PC, nunca na VPS. 720 px, 24 quadros, CRF 30 e fundo parado: 0,7 a 0,9 MB por aula de cerca de 1 minuto. Entrega pelo nginx com X-Accel-Redirect.
- Acertar a pronúncia do nome antes de produzir em lote: o Fuse Aprova refez vídeos por isso.

## 13. Imagens

- Usar primeiro o kit em `identidade-visual/`. O que faltar é gerado pelo **Codex**, em alta definição, fiel às referências e em PNG sem fundo. **Nunca desenhar ilustração em SVG.**
- Comando que funcionou: `codex exec --skip-git-repo-check -s workspace-write -i <referência> - < pedido.txt`, com `$imagegen` no início do pedido. O executável vem na extensão do VS Code (`openai.chatgpt-*/bin/windows-x86_64/codex.exe`).
- Originais gerados: `identidade-visual/fun-code/geradas-codex/`. No site entram só versões WebP ou AVIF leves, servidas pela própria VPS.

## 14. Achados para a implementação (20/12/2026)

- **A esfera do Fuseco conversa pela API paga do DeepSeek** (`src/jarvis/cerebro.ts`), não pelo CLI. No Codey ela usa a IA do aluno.
- **O túnel do Fuseco repassa qualquer pedido ao PC.** Serve para um dono só. No Codey, a ponte aceita apenas uma lista fechada de mensagens.
- O Aprender IA não tem cobrança automática; o Pix pelo Asaas está em `fuse-motion/licencas/compra.mjs`.
- A aula ao vivo do Aprender IA consulta o passo do professor a cada 8 s, sem WebSocket.

## 15. Plano de aula (20/12/2026)

- O dono pediu o plano das aulas presenciais (que ele dá) e online (que ele grava): roteiro e conteúdo direto ao ponto, teoria e prática em toda aula, ementa completa. "Não quero só vender o curso, quero que as pessoas saiam fazendo."
- **Fonte única:** `conteudo/semanas/01.md` a `12.md`. Cada semana tem: o que o aluno sai fazendo, teoria com código, aula presencial de 3 h com tabela de tempos (Leve pronto, Se a turma travar, Só avance quando), os 6 vídeos (abertura, 3 motions em cenas com Fala e Na tela, 2 telas com Mostre e Diga, Faça agora em todos), prática, desafio, exercícios com resposta e "pronto quando".
- **Ementa:** `docs/PLANO-DE-AULA.md`, gerada a partir das semanas (objetivos, carga horária, avaliação 60% entregas e 40% projeto final, certificado, custos do aluno, preparação do instrutor, quadro dos 72 vídeos). Ao mudar uma semana, atualizar o resumo de lá.
- **Conferido rodando:** testes da API da semana 10 (passam e falham quando a validação quebra); SQL do placar da semana 9 num PostgreSQL de verdade (a regra de leitura precisava deixar cada um ver as próprias partidas, senão o `insert ... returning` falha); validação da versão no `publicar.sh` da semana 12 (recusa comando enfiado pela chave do robô).
- Custos que o aluno pode ter: domínio (cerca de R$ 40 por ano) e VPS (cerca de R$ 30 a R$ 60 por mês) a partir da semana 11. No presencial, VPS de laboratório por dupla e subdomínio da turma cobrem a aula. Avisar na matrícula.
- Artefato "Plano de aula Fun Code": https://claude.ai/artifact/JHyfrXvQTtteW9kqTZXWTC (slug `8c0a2e7d-a454-4abd-9024-2d998ceced73`). Gerado por `python docs/plano-aula/gerar.py` (precisa de `pip install markdown`), que lê as semanas e a ementa e escreve `docs/plano-aula/publico/`. Para atualizar: mudar o MD, rodar o gerador e republicar os arquivos de `publico/` no mesmo slug.
- Artefato "Proposta Fun Code": https://claude.ai/artifact/Ndc8wKtyxAd3C3cgfAFnMF.
- O servidor de artefatos não torna nada público: o dono abre cada artefato no claude.ai e ativa o link público em Compartilhar.

## 16. Base do repositório (B1)

- `pnpm check` roda o teste da landing e o script `check` de cada pacote que tiver um. Pacote novo com código precisa declarar o seu `check`, senão nada é conferido.
- O Aprender IA usa Turborepo; aqui não foi adotado na B1 porque não há o que montar. Reavaliar na P1.
- `checagem.yml` lista os caminhos do workspace. `docs/` e `conteudo/` não disparam nada; quando o conteúdo passar a ser validado (B2 ou P3), incluir `conteudo/**`.

## 17. Contratos (B2)

- `packages/contratos` compila para `dist/` (fora do Git). No workspace, `pnpm check` monta os contratos antes de quem depende deles. O Codey copia `dist/` para uma pasta com outro nome (o `.gitignore` ignora `dist/`) e instala o Zod.
- **Ponte:** `lerDoCodey` no servidor e `lerDaNuvem` no Codey são os únicos jeitos de ler mensagem. Até 16 KB em bytes, antes do JSON; o motivo da recusa não traz conteúdo e pode ir ao log. No WebSocket, limitar também o tamanho do quadro (`maxPayload`) com `MAXIMO_BYTES_MENSAGEM`.
- `fala` e `pedido` recusam bloco de código e caminho absoluto. É rede de proteção: código solto na frase passa. Usar `limparParaNuvem` antes de mandar.
- `mandar-mensagem` recusa texto que começa com `/` ou `!`, que no CLI são comandos (trocar conta, rodar no terminal).
- `passo-feito` pode chegar repetido ou atrasado: o servidor grava uma vez só por aluno, projeto, missão, versão e passo.
- `abrir-missao` não diz quem pediu; o Codey pergunta ao aluno antes de abrir.
- Escolhas onde o plano era omisso: `abriu` diz onde (`projeto`, `painel`, `codigo`, `historico`); `arquivo-contem` procura texto literal e nunca olha arquivo conhecido de segredo (`.env`, `.git`, chaves); pergunta de conceito das semanas entra como `preveja-o-resultado` com `codigo: null`; `complete` tem uma lacuna `____` com opções; `ordene` guarda os itens na ordem certa.
- **Fora da lista:** ver a seção 18.

## 18. Revisão dos contratos (B3): o que cada tarefa precisa saber

A lista da ponte continua fechada: quatro mensagens de cada lado. O que falta nela não é erro da B2, é assunto das tarefas abaixo.

- **O que a rede de proteção não pega:** código solto ou em HTML na frase, caminho relativo, `//servidor/pasta` e pastas do Linux fora das mais comuns. Rota de site como `/home/` ou `/a/b`, fora de um endereço completo, vira `[caminho no PC]`. Depois de um caminho, o resto da linha some, porque nome de pasta tem espaço.
- **P1 (banco):** não existem nos contratos, de propósito: tudo de `Dispositivo`, `Votacao`, `Voto`, `PedidoAjuda`, `PaginaFamilia`, `Inscricao` e `ModuloExtra`; em `ProjetoAluno`, tipo, links e visível para a família; em `ProgressoMissao`, ajuda pedida e data de início. `semana` e `ordem` da `Missao` saem do `id` (`s07-m1`). `ProgressoMissao` precisa de chave única por aluno, projeto, missão, versão e passo.
- **P3:** exercício das semanas com resposta aberta precisa virar um dos quatro tipos. Incluir `conteudo/**` em `checagem.yml`.
- **L1:** repassar a mensagem já validada, nunca o texto bruto (chave repetida no JSON é lida de outro jeito por outro programa). `passo-feito` repetido grava uma vez só; `feitoEm` vem do PC, então recusar data no futuro. Pareamento e revogação: rota HTTP própria do portal, com limite de tentativas no código de 8 letras.
- **L2:** `passo-feito` não tem confirmação. O Codey guarda até confirmar por rota HTTP (ou consulta do progresso) e reenvia sem medo de repetir. No texto de `mandar-mensagem`, `@arquivo` no CLI anexa arquivo ao pedido: entregar como texto puro ou neutralizar o `@`, e testar com `@.env`. Quem lê a mensagem não pode remover o começo do texto depois de validar.
- **L1 e L2 (resolvido na L1, seção 32):** `mandar-mensagem` e `parar` não diziam a qual projeto se referem. Se o aluno trocar de projeto no PC, a ordem cai no errado. Recomendação: campo `projeto` obrigatório nas duas, e o Codey recusa se não for o aberto. É campo, não mensagem nova; antes de L1 não exige subir `VERSAO_PONTE`.
- **L3:** nada avisa que um `pedido` foi respondido no PC. Tirar da tela quando a `situacao` sair de `esperando-permissao`, e o Codey ignora resposta a pedido que já acabou.
- **L4:** repetir os ataques de `packages/contratos/testes/revisao.test.mjs` com o Codey de verdade.
- **E1:** missão só de origem confiável: a que vem no instalador ou pacote assinado, conferido no PC. Missão solta vinda da nuvem com `arquivo-contem`, somada ao `passo-feito`, revelaria conteúdo de arquivo por tentativa. `abrir-missao` leva só `id` e `versao`. Conferir o caminho real do arquivo (links que saem do projeto). `nomeProjeto` serve para a nuvem; para criar a pasta, aplicar também as regras do Windows (`CON`, ponto no fim).
- **E2:** o contrato descreve o controle, não o valor. Ao gravar `ajustes.js`: texto e opção com `JSON.stringify`, cor só `#rrggbb`, número finito dentro dos limites, opção só da lista. `constructor` e `toString` são chaves válidas: usar `Object.hasOwn`.
- **E3:** resposta de exercício por rota HTTP do portal, com `id`, `versao` e resposta curta.
- **E4 e E5:** links do GitHub e da publicação por rota HTTP, aceitando só `https` e os servidores esperados.
- **A2:** pedido de ajuda por rota HTTP: missão e passo, sem texto da conversa.

## 19. Codey copiado (C1)

- O que separa os dois apps está em `apps/codey/ORIGEM.md`. Nome novo de dado, variável, pasta ou branch no Codey nunca repete o do Fuseco.
- O Fuseco passa as variáveis dele (`PAINEL_DADOS` e outras) aos programas que abre. Por isso o Codey usa `CODEY_*`.
- A tela "Contas" do Codey só oferece pastas `.codey-*`. Um login do Claude ou do Codex que o aluno já tenha em `.claude` ou `.codex` não aparece: decidir na C4 se o primeiro uso deve oferecer.
- O login do Antigravity é um só por usuário do Windows (cofre, nome fixo do `agy`): não dá para separar.
- Ainda com o nome ou a cara do Fuseco: ícone da janela e da bandeja, rótulo do topo, textos das telas, persona e palavra de ativação "Fuseco" (C3 e C5). Com os dois apps ouvindo, a mesma palavra chama os dois.
- `npm ci` avisa que os scripts de instalação de `electron-winstaller`, `esbuild` e `uiohook-napi` (este removido na C2, sem uso) não foram aprovados; `check`, testes, build e app funcionam. Conferir na C6, ao gerar o instalador.
- O teste "comando travado é morto no limite junto com os filhos" (`portao.test.ts`) falhou uma vez com o PC carregado e passou nas duas seguintes.
- `npm test` do Fuseco de origem não deve ser rodado neste PC como comparação: usa o cofre real do dono.

## 20. Codey sem o que não é do curso (C2)

- **Cérebro:** o contrato `Cerebro` não mudou. `criarCerebro()` em `apps/codey/src/jarvis/cerebro.ts` só responde "ainda não disponível" (`AINDA_SEM_CONVERSA`) e é criado em `jarvis/montagem.ts`. `estado().cerebro` é `false` e mostra um aviso em Ajustes > Voz: ligar os dois na C3.
- **Prontos para a C3, no mesmo arquivo:** `FERRAMENTAS`, `rodarFerramenta`, `retrato` e a trava de aprovar só com pedido (`falaPede`). Seguem `persona.ts`, `frases.ts` e o histórico em `config.ts` (`lerHistoricoJarvis`), hoje sem uso. A ligação antiga do histórico e do contexto está em `montagem.ts` no commit `a318cf2`.
- **IA auxiliar:** plano automático, memória e correção de fala recebem `pensar`, que hoje devolve `undefined` (`servidor.ts`). Sem ela, o pedido sem `@` vai direto para a IA principal; dá para incluir tarefa à mão no plano.
- **Saiu:** orquestrador com push (ficou `orquestra/portao.ts`), mapa de código, chaves extras, crédito, vozes e transcrição pela internet, migração, `docs/` do app e `uiohook-napi`.
- Para conferir o app por DevTools: os comandos que dependem de desenho ficaram sem resposta uma vez, com a janela aberta há vários minutos; reabrir resolveu. Causa não identificada.

## 21. Esfera com a IA do aluno (C3)

- **Cérebro:** o contrato `Cerebro` não mudou. `jarvis/cerebro.ts` faz uma pergunta por vez pelo CLI (`pergunta.ts`), com a conta que o aluno escolheu. Uma conta pronta: usa essa. Duas ou mais: a esfera pergunta uma vez e guarda em `voz.json` (`iaConversa`); muda em Ajustes > Voz > "IA que conversa". Nunca troca de conta ou de motor sozinha.
- **Turno só de conversa** (`OpcoesTurno.conversa`): Claude com `tools: []`, sem MCP, skill, hook nem CLAUDE.md, um pedido e nada salvo. Codex efêmero, só leitura, sem ambiente, ferramentas e MCPs do aluno desligados; se mesmo assim aparecer uma ferramenta, o turno é encerrado. O Antigravity não conversa: não há como fechar as ferramentas dele.
- **Ações:** a IA escreve `@acao-<código da mensagem> {json}` e o Codey executa só as ferramentas previstas. Aprovar pedido exige que o aluno peça na própria frase (`falaPede`, que entende "não aprova"). Texto de projeto ou de comando vai marcado como dado.
- **Contexto curto:** até 12 mensagens dos últimos 30 minutos, até 3 idas à IA e 4 ações por fala. Erro não é repetido pelo Codey. Cancelar encerra o processo do CLI.
- **Sem gastar IA:** abrir, parar, status, próximo passo, ajuda, cancelar, relatório e responder permissão com frase clara. "Próximo passo" responde pela missão (seção 36).
- **Quando gasta IA:** conversa livre, pedido sem `@` que vira plano (IA principal do projeto) e o trabalho das IAs. `pensar` foi ligado só para o plano. Resumo ao abrir, memória que aprende sozinha e correção de cada fala ficaram sem IA, porque o aluno não os pediu.
- **Edição e comando são coisas diferentes:** com "Trabalhar sem pedir permissão" desligado, edição dentro da pasta do projeto passa sozinha nos três motores; comando abre Permitir/Negar. No Claude, `echo texto > arquivo` conta como edição e não abre o cartão.
- **Decisão tomada por padrão (C4), o dono pode reverter:** "Trabalhar sem pedir permissão" vem **desligado** no Codey, nos três motores, porque a aula 1 ensina a ler, negar e permitir e o PLANO 4.1 pede que o aluno veja e decida. O aluno liga em Ajustes > IAs, depois de ler o risco e confirmar. Para voltar ao padrão do Fuseco: `lerIas()` em `apps/codey/src/ias.ts`. Quem já tinha a escolha gravada em `config/ias.json` continua com ela.
- **Provado só com modelo falso:** Claude e Codex de verdade, versões instaladas, ligados a um servidor local que imita a resposta. Nenhuma conta foi usada. A palavra de ativação "Codey" também não foi medida com voz real (`ativacao.ts`).
- **Teste intermitente do portão, resolvido na C4:** com o PC carregado o `taskkill /T` demora (medido: 9 a 100 s) e muitas vezes sai com 255, porque um processo da árvore sai sozinho enquanto ele ainda encerra os outros (34 de 64 rodadas); uma vez deu "não há suporte para a operação tentada". E o portão não esperava por ele: dava o resultado com o `taskkill` ainda rodando. Agora `src/processos.ts` (`matarArvore`) confere quem ficou vivo, tenta de novo até 3 vezes e devolve a falha, e a etapa só termina depois disso. Limite conhecido: um neto criado enquanto o `taskkill` lista a árvore, sem ligação com a saída do comando, escaparia (não visto em nenhuma rodada).
- **Para a C4:** o texto de como entrar está em `jarvis/ia-da-esfera.ts` (`comoEntrar`). Se os botões de Contas mudarem, mudar junto.
- **Para a C5:** o cartão do plano na Central cobre a fala; sem a voz baixada, cada fala gera um 409 inofensivo em `/api/jarvis/falar` no console; o aviso "Falta baixar a voz" fica fixo sobre a legenda.

### Roteiro do teste com contas de verdade: a semana 1 inteira (dono)

Um passo a passo só. Substitui o roteiro antigo da C3. Usar contas de teste, se possível. Reservar cerca de uma hora e uns 15 pedidos curtos em cada IA.

**Antes:** criar o GitHub App (`docs/GITHUB_APP.md`). Sem ele, a missão 2 só fecha colando o endereço do repositório e pedindo o envio à IA.

1. Em `apps/codey`, no PowerShell: `npm run build`, depois `$env:CODEY_DADOS="$env:TEMP\codey-teste"; $env:CODEY_GITHUB_CLIENT_ID="..."; $env:CODEY_GITHUB_SLUG="..."; npm run app`. Os dados ficam separados; o cofre do Windows, não: um Codey já conectado neste PC usa as mesmas entradas.
2. Fazer a primeira abertura. Em Ajustes > Contas, entrar no Claude e no Codex. Em Ajustes > IAs, deixar "Trabalhar sem pedir permissão" desligado.
3. **Claude, com guia.** Missões > Sua primeira página > **Criar e começar**. Levar o pedido pronto para a conversa e trocar o que está entre colchetes. Conferir: o plano aparece uma vez só e nada começa antes de **Começar**. Se a IA mostrar o plano de novo e parar, anotar: é a última linha do pedido pronto.
4. Fechar a missão 1: testar na Prévia e trocar uma palavra no Bloco de Notas, pela dica. Fazer os dois exercícios.
5. **Três versões no GitHub**, no mesmo projeto, pelo Histórico. Conferir as três versões no site do GitHub. Junto, fazer os itens 3 a 5 de `GITHUB_APP.md`.
6. Publicar: itens 2 a 6 de `docs/CLOUDFLARE.md`, neste projeto.
7. Voltar uma versão. A tela Publicar deve dizer que há mudanças; publicar de novo.
8. **Codex, sem guia.** Missões > Começar de novo, escolher o Codex, e repetir 3 a 5. Uma das versões, pedir com `@codex`: deve abrir Permitir/Negar. Negar uma vez e permitir na outra. No meio, ligar e desligar o guia: nenhum passo pode sumir.
9. Só o começo, até a página pronta: **Claude sem guia** e **Codex com guia**.
10. No meio de um pedido, fechar o app e abrir. Desligar a internet, salvar uma versão, religar e enviar.
11. Na esfera: perguntar "o que é uma variável?" e "próximo passo"; apertar Esc numa resposta longa.
12. Com o Codey conectado ao portal, abrir **Acompanhar**: os passos e os links **Site** e **GitHub** aparecem.
13. No fim: sair do GitHub e da Cloudflare no Codey, terminar os itens 7 a 12 de `CLOUDFLARE.md` se quiser, e apagar `%TEMP%\codey-teste`. O login das IAs fica em pastas `.codey-*` do usuário.

Anotar na seção 41 o que saiu diferente. Só depois disso a E6 está completa.

## 22. Primeira abertura (C4)

- **Caminho:** boas-vindas e quatro passos (IA, Git, Pasta, Primeiro projeto) em `web/src/components/Inicio.tsx`; o campo do primeiro pedido recebe o foco. Todo passo tem volta, o ponto em que parou fica em `config/aluno.json` e quem já tem projeto não vê as boas-vindas. Em Ajustes > Este computador dá para refazer as checagens e ver as boas-vindas de novo.
- **Login na própria tela** (`src/login-ia.ts`): o CLI que vem com o app (`claude auth login`, `codex app-server`) abre o navegador; o Codey mostra o link para copiar, aceita o código do Claude, cancela e desiste em 10 minutos. Link e código não são gravados nem vão para o log. O túnel (`ponte.ts`) recusa `/api/login*`. Só se entra em conta nova da IA oferecida.
- **Contas já logadas neste PC:** mantido como estava. Só aparecem pastas `.codey-*`; o aluno entra de novo dentro do Codey, separado do Fuseco e do CLI dele.
- **Desligar uma IA (D3):** `src/ofertas.ts`, campo `oferecida`. Nada foi retirado agora. O Antigravity aparece só em Ajustes.
- **Git:** o app procura no PATH e nas pastas de instalação, leva à página oficial de download (não instala nada) e confere de novo sem precisar reabrir. Dá para adiar e criar mesmo assim, sem histórico de versões nem envio ao GitHub. Nome e e-mail só são pedidos se faltarem e vão apenas para o `.git` dos repositórios que o Codey cria; a configuração global não é tocada.
- **Pasta dos projetos:** sugestão `%USERPROFILE%\ProjetosCodey`. Recusa raiz de disco, pasta sem permissão de escrita e menos de 0,5 GB livres; avisa abaixo de 5 GB e em pasta do OneDrive. Nada é apagado nem movido.
- **Dados de quem usa:** `apps/codey/config/*` fica fora do Git, menos `perfis.json` e `projetos.json`, que são os únicos dessa pasta que entram no instalador. **Para a C6:** arquivo novo de configuração que precise ir no pacote tem de ser listado em `electron-builder.yml`.
- **Como foi provado:** app empacotado sem instalar (`electron-builder --dir`), com usuário e pastas de teste, PATH sem Git nem CLIs, só pelo teclado, em 1280 x 800. O Git "aparecendo" foi simulado com uma junção; o login concluído, com credencial falsa e um modelo falso local. O login real foi aberto até o link e cancelado. **Falta (dono ou C6):** um usuário novo do Windows de verdade e um login completado com conta real.
- **Conversa e plano não leem o `settings.json` da conta** (turno fechado); o trabalho no projeto lê.
- **Para a C5:** sem conta, a Central não convida a conectar a IA (só "Nenhum projeto ainda"; o Novo projeto manda ir a Ajustes, Contas); o aviso "Falta baixar a voz" continua fixo; os títulos de Ajustes > Este computador ficam apagados; sem a voz, cada resposta falada gera o 409 da seção 21 no console.

## 23. Telas de ensino (C5)

- **Telas:** Início (esfera com anel, projetos em volta, próximo passo, ciclo do pedido), Oficina (guia, prévia, Painel, Código, Histórico, conversa), Exercícios (os quatro tipos) e boas-vindas na marca. "Com guia / Sem guia" é o mesmo desenho com o guia desligado (`localStorage` "guia").
- **Real e exemplo:** projetos, conversa, plano, permissões e histórico da conversa são reais. A missão `s07-m1`, o jogo, o painel e os exercícios são exemplo (marcado na tela), só em memória: passos não são conferidos e acertos não são guardados. **Não existe prévia de projeto real no app:** Prévia, Painel e Código do projeto dizem que chegam depois; o isolamento da prévia (origem, sandbox, CSP) ainda está por fazer.
- **Encaixes** (E1 feita, seção 36): E2 troca `PAINEL_EXEMPLO`, `VALORES_EXEMPLO` e `linhasDeAjustes`, e entra em `VistaDoProjeto.tsx`; E3 troca `EXERCICIOS_EXEMPLO` (`src/ensino/exemplo.ts`), com a correção em `src/ensino/exercicios.ts`.
- **Contratos:** `src/ensino/tipos.ts` espelha `packages/contratos` (o Codey está fora do workspace). `exemplo.test.ts` valida o exemplo contra os contratos quando `packages/contratos/node_modules` existe; sem ele, o teste é pulado.
- **Me explica** (`src/ensino/explicar.ts`): feito no computador, sem IA, e não aprova nada. O pedido de permissão do Claude passou a mostrar até 4.000 letras (antes 200, e o fim de um comando ficava escondido).
- **Esfera:** medida neste PC (8 threads, não é um PC fraco), no Início parado: 18,7% de um núcleo (2,3% da máquina) e GPU 3,7%, a 20 quadros; com reduzir movimento ou janela oculta, cerca de 0%. O vidro com refração saiu. **Para a C6:** medir em um PC de 8 GB com vídeo integrado.
- **Para a C6:** ícone e imagens novos vêm de `build/imagens.py` (kit em `identidade-visual/`). Para testar com modelo falso, o projeto usa o `env` do `settings.json` de uma conta de teste; a conversa da esfera e o plano não leem esse arquivo, e só foram vistos com o `dist/` de teste alterado à mão (recompilado depois).

## 24. Instalador e revisão da fase 1 (C6)

- **Gerar o instalador:** `git tag codey-v<versão>-teste.N` e enviar a tag (ou rodar "Instalador do Codey" à mão no GitHub). A versão sai do `package.json` de `apps/codey` e a tag precisa combinar. O arquivo fica 7 dias como artifact da execução; nada vira release (faltam Z3 e D3). Um push comum só roda "Checagem do Codey", e só se `apps/codey` mudar (Markdown não conta).
- **O teste do app** é `apps/codey/scripts/testar-app.mjs`: com a pasta `release/win-unpacked`, roda em qualquer PC, com usuário de teste; com o `.exe` do instalador, só no GitHub.
- **Tamanho:** instalador 368,6 MB, instalado 1.207 MB. Pesam `codex.exe` (372 MB), `claude.exe` (342 MB), o Electron (250 MB) e `codex-code-mode-host.exe` (79 MB).
- **Scripts de instalação:** `electron-winstaller` e `esbuild` estão recusados em `allowScripts` do `package.json`; nenhum é necessário. Pacote novo com script volta a avisar e precisa de decisão.
- **O Claude não lê mais a configuração que vem no projeto** (`settingSources: ["user"]`). Provado com o CLI real e modelo falso: `.claude/settings.json` e `.mcp.json` de um projeto baixado rodavam comandos sem cartão e trocavam o endereço da IA. O `CLAUDE.md` da raiz continua chegando, como texto (até 40 mil letras, sem seguir `@importações`). Skills, agentes e servidores do projeto deixam de valer. O Codex já ignora o `.codex` de projeto não confiado.
- **"Sempre neste projeto"** agora é do Codey, igual nos três motores: vale para o mesmo texto, a mesma ferramenta e o mesmo projeto, guardado como hash em `data/estado.json`. Não aparece para gravação de arquivo nem para pedido cortado. Regras antigas em `.claude/settings.local.json` não valem mais.
- **Enter e Esc** só respondem ao pedido que se vê (`data-pid`). Cartão de pedido novo precisa desse atributo.
- **Política de conteúdo** em `src/origem.ts` (`CABECALHOS_DO_PAINEL`): script só do próprio painel, sem iframe. **Para a E2:** a prévia precisa de origem própria e de abrir `frame-src` só para ela.
- **Projeto real sem missão** mostra "Este projeto não tem missão" e não acende o anel. A E1 pôs a missão ali com `GuiaDaMissao`.
- **Limites conhecidos:** um programa que o aluno já permitiu rodar tem os poderes dele e pode falar com o servidor local (o "Me explica" acusa a porta 4780, mas não impede). A ponte repassava quase todas as rotas: resolvido na L2 (seção 33). O "Me explica" lê o texto do comando e não o conteúdo de um script. O Antigravity não vem no pacote e a configuração de projeto dele não foi testada.
- **O projeto é um conceito (dono, 23/12/2026):** experimento, sem venda. As licenças do Claude e do Codex não travam nenhuma tarefa. O instalador continua sem release pública.
- **Licenças, para rever só se um dia houver venda:** o Claude Agent SDK é "todos os direitos reservados" e remete aos termos da Anthropic, sem permissão de redistribuir escrita no pacote (junto da D3). Codex e sherpa-onnx são Apache 2.0, mas os pacotes npm não trazem o texto da licença, que precisa ir junto; o Codex traz bibliotecas LGPL 2.1 com os textos delas. As fontes são OFL. Falta uma tela ou arquivo de licenças antes de distribuir.

## 25. Portal: o que a P1 deixou (para P2 a P5)

**Decisões (todas reversíveis):**
- Turborepo não foi adotado: `pnpm -r` já roda na ordem das dependências. Não há `packages/ui`, `types` nem `config`.
- Entrada só por e-mail e senha. O cadastro é aberto, pede 18 anos e não dá acesso a nada: o acesso vem de uma assinatura (hoje o admin libera 1 ano em Pessoas; na P6, o pagamento).
- A sessão tem linha na tabela `sessions`. Sair, trocar a senha, redefinir e mudar o papel valem na hora.
- Sem acesso gratuito, conquistas, ofensiva, login por telefone, importação em lote e chaves pelo painel. O que entrou e saiu está em `apps/portal/ORIGEM.md`.
- E-mail só por SMTP (`SMTP_*`). O Velomail tem API própria: se for preciso, entra na P5.
- Limite de tentativas em memória: serve para um contêiner só.

**Cuidados:**
- Arquivo `"use server"` é rota pública: só em `server/acoes-*.ts`, e toda função começa por `exigirSessao`, `exigirInstrutor` ou `exigirAdmin` (há teste que cobra). Consulta e notificação ficam em arquivo comum.
- O middleware só anota o caminho. Desvio feito nele sai com o endereço interno do servidor e quebra atrás do nginx.
- Link para e-mail usa `PUBLIC_APP_URL`, nunca o cabeçalho `Host`.
- **P2:** as cores estão em `apps/portal/tailwind.config.ts` e os componentes em `globals.css`. As telas copiadas (turma, encontros, chamada) usam os mesmos nomes de classe. Os formulários do servidor limpam os campos depois de enviar, até quando dá erro.
- **P3:** o curso tem `slug` `fun-code` (criado por `admin:criar`) e nasce não publicado; o seed deve atualizar esse mesmo. A lição mostra só `conteudo.texto`: definir o formato e a tela. `Exercise.id` e `Missao.id` são os do contrato.
- **P4 (página da turma no admin):** comprida demais e com a coluna da direita vazia; dividir em abas (Chamada, Encontros, Alunos, Dados).
- **P4:** adicionar aluno à turma conta e grava sem trava: falta a trava e o teste da última vaga. A lista de pessoas mostra 100, sem páginas. Inscrição e lista de espera têm tabela (`inscricoes`), sem tela.
- **P5:** variáveis em `apps/portal/.env.example`. O nginx precisa sobrescrever `X-Real-IP` e passar `X-Forwarded-Proto` (sem isso o limite por IP e o cookie seguro falham). Aplicar a migração com `pnpm --filter @funcode/db deploy` e criar o admin com `admin:criar`. O `start` escuta só em `127.0.0.1`: no contêiner, ajustar. Falta o Dockerfile (o `next.config` não usa `standalone`).
- **Testes:** usam `embedded-postgres` (baixa o Postgres pelo npm), sem Docker. Rodam contra o portal construído.

## 26. Portal: visual (P2), aguarda aprovação

- O dono reprovou o visual da P1 ("coisa de amador"). Na P2 o redesenho foi profundo, com professor e admin juntos. As funções novas do admin (vagas com trava, lista de espera) continuam na P4.
- Cores em `apps/portal/tailwind.config.ts` (exportadas em `cores`); `testes/contraste.test.ts` confere o AA de cada par usado. Par novo entra no teste.
- Assinatura visual: a porta do símbolo (`--porta`), nas 12 semanas e no destaque. Peças comuns em `components/pecas.tsx`; o menu vira barra de baixo no celular.
- A trilha mostra sempre 12 semanas; a que não tem módulo aparece fechada. A P3 só precisa criar módulos com `ordem` de 1 a 12.
- **Cuidado (Next 15):** `loading.tsx` na mesma pasta de uma página com formulário de ação deixa o botão preso em "Aguarde". Há teste.
- **Cuidado:** o React limpa o formulário depois de uma ação, mesmo com erro. Usar `useEnvio` (`components/envio.ts`).
- Admin: os filtros de "quem precisa de atenção" estão em `server/painel.ts`. `comAcesso` repete a regra de `lib/motor-acesso` como filtro do banco: mudar as duas juntas.
- Imagens só do que já existia. Faltam, se o dono quiser: logo em SVG e ícone de 512 px para instalar no celular.
- Não testado: leitor de tela, celular de verdade, e-mail e push com serviço real.

## 27. Conteúdo do curso no portal (P3)

- **Arquivos:** `conteudo/semanas/NN/` tem `semana.json` (título, projeto, entrega, objetivos e a ordem das lições), `s01-l1.json` (lição em blocos: `titulo`, `texto`, `lista`, `codigo`, `dica`, `pedido`, `exercicio`, `missao`), `exercicios.json` e `missao-M.json` (contratos). Nos textos valem só `**negrito**` e crase. Os `NN.md` continuam sendo o roteiro do professor. Esquema e seed em `packages/db/src/conteudo.ts`.
- **Rodar:** `pnpm --filter @funcode/db seed` (com `DATABASE_URL`). Só grava o que mudou. O curso nasce não publicado e não há tela para publicar: `seed -- --publicar`. Na P5 o contêiner precisa levar `conteudo/`.
- **Não apaga:** lição, exercício ou missão que sai dos arquivos é arquivado; o `id` não muda nem é reaproveitado. Mudou a resposta de um exercício ou a prova de uma missão: subir `versao`, senão o seed recusa.
- **Semanas fechadas:** existem no banco só com título, projeto e objetivos. Um teste compara as 12 com o `PLANO-DE-AULA.md`; mudou lá, mudar no `semana.json`.
- **Gabarito:** fica no servidor (`server/exercicios.ts`). Texto de exercício não leva crase, porque o Codey mostra como texto puro.
- **Para a E1 a E3:** as missões `s01-m1` e `s01-m2` descrevem o Codey de hoje (sem prévia, sem tela de código e sem botão de salvar: o aluno usa o Bloco de Notas e pede o commit à IA). Quando essas telas existirem, atualizar os passos.

## 28. Turmas, vagas e lista de espera (P4)

- **Uma porta só:** `apps/portal/src/server/vagas.ts` é o único código que põe alguém numa turma ou muda o limite de uma turma existente. Trava a linha da turma (`SELECT ... FOR UPDATE`), conta e grava na mesma transação. A P6 (pagamento) tem de matricular por `colocarNaTurma`; há teste que cobra.
- **Lista de espera:** linhas de `inscricoes` com `listaDeEspera` e `fila` (id da turma lotada, ou `cidade:UF:nome` sem acento). Um lugar por pessoa em cada fila. Ao ser chamada, a linha fica como registro, com `fila` nula. A fila de cidade é chamada de dentro de uma turma da mesma cidade.
- **Quem chama é o admin.** Vaga que abre não puxa ninguém sozinha. O admin continua podendo incluir pelo e-mail quem não está na fila, e em turma em rascunho ou em andamento.
- **O aluno** entra na fila pela tela Turma (só se não tem turma), vê a própria posição e nunca os colegas. Turma aparece para ele só com inscrições abertas, sem sala nem link.
- **Admin:** a turma virou abas com endereço (Chamada, Encontros, Alunos, Lista de espera, Dados). Histórico saiu do menu (fica na Visão geral e em Curso) e entrou Curso, onde se publica e despublica. Publicar recusa curso sem lição.
- **Confirmações:** usar `Dialogo` ou `Confirmar` (`components/dialogo.tsx`) em toda ação que apaga ou fecha algo.
- **P5:** aplicar também a migração `20261225000000_lista_de_espera`. Sem `SMTP_*`, o aviso de "abriu vaga" fica só no portal.
- **Não testado:** leitor de tela, celular de verdade, e-mail e push com serviço real.

## 29. Portal no ar (P5): só a parte de repositório

- **Nada foi instalado.** VPS, DNS, certificado, chave e segredos aguardam o dono. Roteiro, volta e restauração em [PORTAL.md](PORTAL.md).
- **Imagem:** `apps/portal/Dockerfile`, usuário comum, sem segredo. O contêiner aceita `servir`, `migrar`, `seed`, `admin` e `prisma` (`comando.sh`). Por isso `prisma` e `tsx` são dependências de produção em `packages/db`.
- **Migração:** a volta automática não desfaz o banco. Toda migração precisa servir também à versão anterior.
- **Log do GitHub é público** (o repositório é): o script de deploy só mostra o andamento lá, e o detalhe fica na VPS. Não imprimir log do portal no workflow.
- **Cadastro:** fechado por padrão, abre com `CADASTRO_ABERTO=sim`. **E-mail:** sem `SMTP_*`, a recuperação de senha recusa e não cria token. As duas regras estão em `apps/portal/src/server/configuracao.ts`.
- **Testes:** `testes/fechado.test.ts` roda o portal como vai ao ar; `testes/correio.ts` é um servidor de e-mail falso, que confere o link sem mandar nada para fora.
- **Em aberto para o dono:** destino da cópia fora da VPS e canal do aviso de falha.
- **Não testado:** GHCR, workflow e certificado de verdade, o timer rodando em um systemd de verdade e a memória na VPS B.

## 30. Matrícula e pagamento (P6): só em modo de teste

- **Decisão do dono (23/12/2026):** o projeto é um conceito, um experimento sem venda. Nenhuma cobrança real pode ser possível. Não há conta nem chave Asaas.
- **Três estados** (`PAGAMENTO`): `desligado`, `simulado` e `asaas`. Regras e o que faltaria para vender em [PORTAL.md](PORTAL.md).
- **Quem decide o pagamento:** só `conferirPagamento` (`server/compras.ts`), com a resposta do provedor. Aviso, botão e conferência de 10 minutos apenas pedem essa conferência. Valor, moeda ou referência diferente não libera nada e aparece para o admin.
- **Vaga:** a cobrança guarda o lugar por 60 minutos. Quem paga depois e acha a turma cheia recebe o acesso e vai para a frente da fila; nenhum pago some nem é tirado da fila.
- **Ordem das travas:** pagamento, pessoa, turma. Mudar a ordem traz travamento entre transações.
- **CPF:** vai direto ao provedor; não fica no banco nem no log. Um teste procura em todas as tabelas.
- **Preços:** os do NEGOCIO.md, gravados em `plans` no primeiro uso com a compra ligada. Nada foi publicado.
- **Testes sem rede:** `testes/sem-rede.mjs` bloqueia e registra qualquer conexão para fora do PC.
- **Não testado:** Asaas de verdade e o ambiente de testes dele. O falso segue a documentação pública.

## 31. Revisão do portal (P7)

- **Regra que mudou: suspender vale para todos.** Professor ou admin suspenso perde a área da equipe e o curso na hora. Quem decide é `papelAtivo` (`packages/auth/src/permissao.ts`); nunca comparar `papel` direto para liberar algo. Se o único admin ficar suspenso, o comando `admin` do contêiner devolve o acesso.
- **Senha:** trocar a senha ou gerar uma provisória anula os links de recuperação abertos. A senha nova tem de ser diferente da atual.
- **Avisos no aparelho:** o servidor só fala com os serviços dos navegadores (lista em `server/push.ts`), no máximo 10 aparelhos por pessoa. Navegador novo pode precisar entrar na lista.
- **Painel externo:** cada chamada que muda algo vale uma vez só. A memória é do processo: com mais de um contêiner do portal, passar para o banco.
- **Cabeçalho de segurança (CSP):** em `next.config.mjs`. Script, imagem ou fonte de outro endereço é bloqueado de propósito; precisar de um é mudar ali.
- **Matriz de acesso** (`testes/matriz.test.ts`): descobre sozinha as rotas e as ações. Rota ou ação nova sem lugar na matriz faz o teste falhar: dizer ali quem pode usar.
- **Ensaio da volta:** a versão `9e3529b` rodou no PC sobre o banco com a migração da P6. Os testes dela passam, menos o que compara a migração com o esquema antigo, como esperado. Backup, restauração e troca do banco pelo restaurado também foram ensaiados.
- **Em aberto:** regras de senha e de entrada que dependem de decisão do dono foram no relato da P7; devolução cujo aviso se perca não é percebida sozinha (rever antes de vender); envio de aviso por e-mail é um por vez.
- **Sem causa apurada:** com o PC sobrecarregado, o navegador às vezes registra o erro 418 do React ao abrir uma página. Ela se refaz sozinha e a tela final sai certa. Não se repetiu com o PC livre, nem com rede e processador lentos no navegador.
- **Não testado:** leitor de tela, celular de verdade, e-mail e avisos com serviço real.

## 32. Ponte (L1)

- **Instalada na VPS em 24/12/2026** pelo roteiro. Conferido pela internet: saúde ok, sem chave ou com chave falsa 401, tela de outra origem 403, porta 3161 fechada para fora; os contêineres dos outros projetos não mudaram. Funcionamento, limites, roteiro e volta em [PONTE.md](PONTE.md).
- **Decisão que o dono pode rever:** `mandar-mensagem` e `parar` levam `projeto` obrigatório, sem subir `VERSAO_PONTE` (ninguém usava ainda). O Codey recusa se não for o projeto aberto; a ponte não confere isso.
- **Decisão que o dono pode rever:** qualquer senha nova desconecta todos os computadores, que precisam de outro código. Suspender derruba, mas não revoga.
- **Onde mora a regra:** revogação, suspensão, senha e fim de sessão avisam a ponte por gatilhos do banco. `passo-feito` só é gravado pela função `ponte_registrar_passo`, usada pela ponte e pelo portal. Mudar uma delas é migração nova.
- **L2:** a chave nasce no PC (`fcd_...`) e nunca vai ao portal, só o resumo. O botão do Codey se chama "Conectar ao portal" (é o que a tela do aluno manda procurar). Rotas, espera para reconectar e o que fazer com cada código estão em PONTE.md. Passo que não vale (missão desconhecida, passo que não existe) volta com 422 e sai da fila. Copiar `packages/contratos/dist` de novo: o contrato mudou, e hoje o Codey ainda não usa cópia compilada.
- **L2, passe de 14 dias:** feito na L2 (seção 33). A chave do aparelho diz quem é a pessoa, não se ela pagou.
- **L3:** formatos em `packages/contratos/src/tela.ts`. A ponte não guarda falas: quem abre a tela vê a conversa dali em diante, mais a última situação e o pedido aberto. Se precisar das últimas falas, só na memória. O aviso no celular (push) sai do portal: falta decidir como a ponte o chama.
- **A2:** o professor ainda não tem caminho na ponte. Hoje só o próprio aluno alcança os computadores dele.
- **`pnpm check`** agora roda um pacote por vez: ponte e portal sobem bancos e servidores, e juntos deixavam o PC lento.
- **Um contêiner só:** quem está conectado e os limites ficam na memória do processo. Mais de um exige repassar mensagens entre eles.
- **Não testado:** conexão completa de um Codey pela internet, celular de verdade, leitor de tela e o Codey (só clientes de teste).

## 33. Codey ligado ao portal (L2)

O repasse livre do Fuseco (`atenderPedido`, canais, endereço digitado) foi apagado. O código novo está em `apps/codey/src/portal`; o que cada mensagem faz está em [PONTE.md](PONTE.md).

**Decisões que o dono pode rever**

- **O passe não trava nada.** O PLANO não diz o que ele libera. Hoje só mostra "Acesso confirmado até". Dura sempre 14 dias, mesmo que o acesso termine antes. Relógio atrasado não estica.
- **Mensagem de longe sempre pede permissão**, mesmo com "sem pedir permissão" ligado no PC.
- **De longe só se autoriza o que aparece inteiro no resumo.** O resto (arquivo fora do projeto ou oculto, web, MCP, comando comprido) só pode ser negado; autorizar é no computador.
- **Mensagem de longe vai direto à IA principal**, não ao coordenador. Um "ok" do celular não começa um plano.
- **`abrir-missao` só pergunta** ao aluno no PC. Hoje só existe a missão de exemplo.
- **A fila de passos continua depois de desconectar**, mas cada passo só sobe para a conta que estava conectada quando foi feito (L3). Feito sem conta nenhuma, vai para a primeira que conectar.
- **Suspenso guarda a chave; revogado apaga.**

**Para as próximas tarefas**

- **L3:** esconder "autorizar" quando o resumo mandar ver no computador; ordem recusada no PC não devolve erro; fala longa chega cortada; o que foi dito com a conexão caída não chega depois.
- ~~**E1:** passo e `missao` na `situacao`.~~ Feito (seção 36).
- **Contratos:** mudou `packages/contratos`, rodar `pnpm --filter @funcode/contratos copiar`. Um teste de cada lado acusa cópia velha.
- **Tela do Codey:** o estado do portal vem só pelo `/ws`. A resposta do POST pode chegar atrasada e apagar um aviso mais novo.
- **Teste de ponta a ponta:** `apps/portal/testes/codey.test.ts`, com portal, ponte e banco locais e modelo falso. Só roda no Windows com as dependências do Codey instaladas; no GitHub é pulado.

**Instalado em 24/12/2026:** portal com a L2, chave do passe e `PONTE_URL`. Em produção foi conferido só o pedido de código.

**Não testado:** pareamento completo e conexão em produção, instalador e janela do Electron, Codex e Antigravity de verdade com mensagem de longe (o Claude foi testado com o programa real e modelo falso), leitor de tela.

## 34. Acompanhar pelo celular (L3)

Tela em `/app/acompanhar`; o fluxo do aviso e a ordem de instalação estão em [PONTE.md](PONTE.md).

**Decisões que o dono pode rever**

- **Aviso pelo banco, lido a cada 3 segundos.** Sem segredo entre portal e ponte, sem dependência nova no portal e nada se perde se um deles reiniciar.
- **Aviso só depois de 10 segundos** sem nenhuma tela aberta, no máximo 1 a cada 30 segundos e 12 por hora.
- **Aba escondida desconecta** (na hora no celular, 1 minuto no computador). A conversa dita nesse tempo não volta.
- **"Acompanhar" no menu só no computador.** No celular, pelo Início e pelo Perfil.
- **`conta` do Codey é HMAC do `AUTH_SECRET`.** Trocar o segredo deixa os passos ainda na fila sem destino.
- ~~A inscrição de aviso continua depois de sair.~~ Mudou na L4 (seção 35).

**Para a L4 olhar**

- `ponte_avisar_pedido` e a fila `ponte_avisos` (o que a ponte consegue fazer com o acesso dela).
- A tela contra uma ponte ou um Codey mal-intencionados: texto é só texto e tudo passa por `packages/contratos`.
- O resumo do pedido é o único freio para autorizar de longe: a tela confia na frase do Codey para esconder o botão.

**Não testado:** celular de verdade, push pelos serviços reais (e o iPhone, que exige o portal instalado na tela inicial), leitor de tela, produção, Claude e Codex de verdade e a janela do Electron.

## 35. Revisão de segurança da fase 3 (L4)

Instalação em [PONTE.md](PONTE.md), "Instalar a L4". Testes: `hostil`, `resumo` e `da-nuvem` no Codey; `filtros`, `revisao` e `codey` no portal.

**Decisões que o dono pode rever**

- **Pedido que nasceu de mensagem do celular não autoriza código pelo celular.** Testes, scripts, `node` e instalação de pacote ficam para o PC. Se o turno começou no PC, o celular autoriza, lendo o que o script faz.
- **"Sempre neste projeto" vale só para o que começou no PC.**
- **Pedido do Antigravity só se autoriza no PC:** o nome da ferramenta é escrito pelo próprio agente.
- **Sair do portal desliga os avisos daquele aparelho**, e outra pessoa entrar no mesmo navegador também. Voltam ao abrir Acompanhar ou Avisos. Sessão que só venceu não desliga.

**Para quem mexer depois**

- O Prisma do portal (`packages/db`) recusa `undefined` em filtro. Filtro opcional se escreve com spread: `...(termo && { nome: termo })`. Criar o cliente só ali.
- `auth()` devolve `null` sem `user.id`. Rota nova não precisa conferir de novo.
- Permissão nova para a ponte no banco faz o teste da lista inteira falhar: mudar a lista de propósito.
- Comando novo que o celular possa autorizar entra em `comando.ts`, com teste em `resumo.test.ts`.

**Limites aceitos:** código ou segredo contado em frase não é reconhecido; a IA muda arquivos comuns do projeto sem perguntar, também a pedido do celular.

## 36. Motor de missões (E1)

O motor (`apps/codey/src/ensino/motor.ts`) confere e guarda; a tela só mostra e pede. Progresso em `data/missoes.json`, com cópia ao lado para o caso de o arquivo estragar.

**Decisões que o dono pode rever**

- **Os passos fecham em qualquer ordem**, porque o PLANO (seção 7) fecha o passo quando o aluno faz. O guia aponta o primeiro que falta. Passo feito não desfaz, e um mesmo ato fecha um passo só.
- **O que já existia antes da missão não conta:** arquivo igual ao de antes e envio antigo ao GitHub não fecham passo.
- **Recomeçar é sempre em outro projeto.** Nada é apagado. Nome repetido ganha número.
- **Versão nova da missão:** passos que não mudaram continuam feitos; missão terminada não reabre.
- **Semanas 2 a 12** aparecem em "Ainda não disponíveis", só com o título.
- **"Salve mais duas" (`s01-m2`) fecha com um envio.** O contrato não tem quantidade. Resolver na E4 ou mudar a missão.

**Mudou conteúdo em `conteudo/semanas`?** Rodar `node packages/contratos/copiar-para-codey.mjs`. Um teste acusa cópia velha.

**Encaixes: tudo entra por `motor.sinal(projetoId, sinal)`**

- **E2:** `{ tipo: "valor-mudou", chave }`, os modelos em `src/ensino/modelos.ts` (hoje só o mínimo de `pagina`; missão sem modelo aparece como não disponível) e a Oficina de exemplo, que ainda usa `Guia.tsx` e `exemplo.ts`.
- **E3:** a tela Exercícios ainda é a de exemplo.
- **E4:** `{ tipo: "salvou-github", commit }` e `{ tipo: "portao-verde" }`. Até lá o motor lê do Git do projeto que um envio ao GitHub aconteceu; o mesmo commit não conta duas vezes.
- **E5:** `{ tipo: "publicou" }`.

**Ficou para depois:** trazer os passos feitos em outro PC (`GET /api/codey/progresso`). Hoje cada PC mostra só o que foi feito nele; a nuvem junta tudo.

**Não testado:** Claude, Codex e Antigravity de verdade numa missão, envio ao GitHub real (só repositório local fazendo o papel dele), voz de verdade dizendo "próximo passo", o app instalado, portal em produção e leitor de tela.

## 37. Modelos, Painel, prévia e Código (E2)

**Onde está:** `apps/codey/modelos/` (os três modelos) e, em `src/ensino/`, `ajustes.ts` (ler e gravar o `ajustes.js`), `painel.ts`, `arquivos.ts` (o que do projeto pode ser lido), `previa.ts`, `oficina-rotas.ts` e `erros-da-previa.ts`.

**Decisões**

- **Os modelos usam `<script>` comum, sem `export` nem `import`.** Módulo ES não carrega em `file://`; assim o projeto abre na prévia, publicado e com dois cliques. As constantes do topo do `ajustes.js` valem para os outros scripts. O Painel também entende `export const`, se o aluno ou a IA escrever.
- **O `ajustes.js` nunca é executado.** O `acorn` só monta a árvore; gravar troca apenas os caracteres do valor. No Windows o arquivo é aberto com trava exclusiva enquanto é lido e gravado.
- **A tela pergunta a cada segundo** (`GET /api/projetos/:id/oficina`), sem vigia de arquivos.
- **Prévia:** servidor à parte, só em `127.0.0.1`, porta sorteada, um segredo por projeto no endereço, iframe em sandbox sem a própria origem e `frame-src` do painel só para ele. A política da página não deixa pedir nada a `http:`, o que inclui o Codey. Arquivo oculto, com cara de segredo, atalho, junção e link físico não são servidos. Testes em `previa.test.ts`.
- **O projeto `pagina` da semana 1 continua começando vazio.** O modelo pronto de página só vem pela Oficina ("comece de um modelo").
- As figuras do jogo são cópias das da landing. As três miniaturas em `web/src/img/modelo-*.webp` são prints dos próprios modelos rodando; refazer se o visual deles mudar.

**Encaixes**

- **E3:** `EXERCICIOS_EXEMPLO` (`src/ensino/exemplo.ts`) é o que resta de exemplo. A explicação por linha (`explicar.ts`) já aparece no Código.
- **E4:** `arquivos.ts` já lista o que é do projeto. Ao salvar no GitHub, não confundir com o que a prévia serve (ela não serve oculto, mas o Git pode levar).
- **E5:** o publicado roda sem a ponte da prévia: os modelos não dependem dela.
- Sinal `valor-mudou`: o motor guarda o valor de quando a missão começou (`valores` em `data/missoes.json`) e conta mudança vinda do Painel, do editor ou da IA.

**Limites conhecidos da prévia:** o projeto pode usar a internet por `https` (bibliotecas e fontes de fora), então um código ruim pode mandar para fora o que está nos arquivos servidos do próprio projeto. Se o projeto levar o iframe para outro endereço, o navegador bloqueia e a prévia fica cinza até recarregar. Atributo "oculto" do Windows não conta como oculto (só nome começando com ponto).

**Não testado:** IA de verdade reescrevendo o `ajustes.js`, o app instalado (Electron), celular de verdade com toque, som do jogo, Firefox e Edge (só Chrome sem janela), leitor de tela e projeto muito grande.

## 38. Exercícios no Codey e no portal (E3)

**Como ficou**

- Um arquivo (`conteudo/semanas/NN/exercicios.json`), copiado para o Codey junto das missões, e uma correção só (`packages/contratos/src/correcao.ts`).
- O gabarito vai no instalador e o repositório é público: aceito num curso para adultos. A tela não recebe resposta, dica nem explicação antes da hora.
- O Codey só envia acerto, pela rota HTTP (`docs/PONTE.md`). O portal corrige de novo e grava um acerto por versão, com trava na conta.
- A fila em disco virou genérica (`apps/codey/src/portal/fila.ts`) e serve passos e exercícios.

**Decisões (o dono pode rever)**

- Versão velha no Codey: o portal recusa e o aluno vê o exercício sem resolver na versão nova. Versão nova, exercício não publicado ou sem acesso: fica na fila, sem travar o resto.
- Passo com `missao-desconhecida` agora espera na fila (antes era apagado).
- Feito sem conta vai para a primeira que conectar. Em PC compartilhado, cada conta só vê e envia o seu; desconectado, os dela somem até voltar.
- Passos feitos em outro PC **não** são trazidos: o progresso das missões é por projeto neste PC, não por conta, e importar misturaria pessoas em PC compartilhado.
- O "Ordene" do portal ganhou uma alça de arrastar.

**Encaixes**

- **E4:** quando o Codey salvar no GitHub, rever o texto da missão s01-m2.
- **E5:** link que abre outro site (WhatsApp) não funciona na Prévia; a dica da s01-m1 manda abrir o arquivo no navegador.
- **E6:** 11 semanas ainda sem exercícios escritos.

**Não testado:** leitor de tela, celular ou toque de verdade, app instalado (Electron), produção, conta e modelo de verdade, Firefox e Edge.

## 39. Salvar no GitHub, histórico e voltar (E4)

**Como ficou**

- Código em `apps/codey/src/versoes/`. A vista **Histórico** mostra o que mudou, salva com uma frase, envia, lista as versões e volta.
- O Git do projeto nunca é usado com as configurações dele: o Codey lê e grava por um repositório temporário limpo. Sem hooks, filtros, shell ou prompt, e com tempo máximo.
- **Voltar** guarda antes o que não estava salvo (em **Guardados**, no fim do Histórico) e cria a versão "Volta para: ...". Nenhum commit some. Um diário em disco desfaz a volta que falhar no meio, até com o app encerrado à força.
- **Barreira de segredos** (`src/orquestra/segredos.ts`): confere todos os commits ainda não enviados, não só a pasta. Se a conferência falhar, não envia.
- **Token** só no cofre do Windows. No envio, vai pelo ambiente daquele único processo `git`.
- O sinal `salvou-github` sai depois do envio confirmado, e o mesmo commit não conta duas vezes.
- O portal recebe só o link do repositório, em `ProjetoAluno.linkGithub`.

**Decisões (o dono pode rever)**

- GitHub App com permissões mínimas, em vez de OAuth App. O motivo e o passo a passo estão em `docs/GITHUB_APP.md`.
- "Salve mais duas" virou dois passos (mudar uma cor, mudar um texto). A s01-m2 está na versão 3, com 5 passos, e funciona com ou sem o GitHub App.
- Voltar para uma versão que tem segredo é recusado.
- O `.gitignore` de hoje fica ao voltar, para um `.env` antigo não passar a aparecer.
- Projeto com Git LFS não é salvo pelo Codey, e arquivos em `.github/workflows` não são enviados: pediriam permissão a mais.
- Repositório nasce privado. Público pede confirmação e avisa que o nome e o e-mail do Git ficam visíveis.
- Enviar não bloqueia a IA; salvar, voltar e ligar o repositório esperam ela terminar.
- O comentário `codey: nao e segredo` libera uma linha que só parece segredo. Chave de formato conhecido continua barrada.

**Encaixes**

- **E5:** a conta da Cloudflare pode seguir `conta.ts` e o cofre com nome próprio. A mesma barreira de segredos serve antes de publicar. Pedir versão salva antes de publicar usa `estado()` de `versoes.ts`.
- **E6:** nenhuma tela do portal mostra ainda o link do repositório. Refazer a s01-m2 inteira com conta de verdade.

**Não testado:** GitHub de verdade (o App ainda não existe), app instalado (Electron), leitor de tela, projeto muito grande, Windows sem Git instalado de fato (só simulado), produção.

## 40. Botão Publicar (E5)

**D4: o que a documentação da Cloudflare diz (24/12/2026)**

- **Fica o Pages.** Não há impedimento. Para sites novos, a Cloudflare já recomenda [Workers com arquivos estáticos](https://developers.cloudflare.com/pages/get-started/direct-upload/), mas o Pages segue em todos os planos e o envio direto continua documentado. Se um dia mudar, o caminho é [este](https://developers.cloudflare.com/workers/static-assets/direct-upload/).
- **[Limites grátis](https://developers.cloudflare.com/pages/platform/limits/):** 500 montagens por mês, uma por vez; 20.000 arquivos por site; 25 MiB por arquivo; 100 projetos por conta. O endereço `*.pages.dev` não muda depois de criado.
- **Uso comercial:** nada nos [termos](https://www.cloudflare.com/terms/) nem nos [termos da plataforma](https://www.cloudflare.com/service-specific-terms-developer-platform/) proíbe. A restrição achada é não coletar dados de cartão em site com serviço gratuito. Não é parecer jurídico.
- **Login:** desde junho de 2026 há [OAuth público](https://developers.cloudflare.com/changelog/post/2026-06-03-public-oauth-clients/) para apps de terceiros, com PKCE e sem login por código. Só o dono pode cadastrar. O que funciona sem cadastro é o token criado pelo aluno, com uma permissão só: **Account, Cloudflare Pages, Edit**.

**Como ficou**

- Código em `apps/codey/src/publicar/`; tela em `Publicar.tsx`, pelo botão **Publicar** no alto do projeto.
- A conta entra por token colado. O login pelo site aparece sozinho quando o cadastro for preenchido (`docs/CLOUDFLARE.md`). Tudo só no cofre do Windows.
- O pacote é lido uma vez para a memória. A barreira de segredos confere esses bytes e são eles que sobem. Se a conferência falhar, nada é publicado.
- `publicou` só vai ao motor depois que o endereço responde. Passados 2 minutos, a tela oferece **Conferir de novo**.
- O portal recebe só o link, em `ProjetoAluno.linkPublicado`, pela rota `POST /api/codey/publicado`. A ponte não mudou: o celular não publica.
- Dependências novas: `@noble/hashes` (o BLAKE3 que o envio exige) e `uqr` (código QR feito no PC).
- Depois da E5, `cross-spawn`, `hono` e `ws` foram atualizados por correções de segurança publicadas. Cuidado: `npm audit fix --omit=dev` tira as ferramentas de desenvolvimento do PC; rodar `npm ci` em seguida.
- Nenhuma missão mudou.

**Decisões (o dono pode rever)**

- `painel.json`, README e outros arquivos de trabalho só vão se a página os citar. A tela lista o que vai e o que fica.
- Projeto com montagem: só publica pasta pronta (`dist`, `build` ou `out`) se o aluno escolher. O Codey não monta o projeto.
- Limite do Codey menor que o da Cloudflare: 5.000 arquivos e 200 MB por publicação.
- Nome que já existe na conta pede para digitar o nome. Projeto ligado ao Git é recusado.
- **Tirar do ar** apaga o projeto na Cloudflare, só se foi criado por este Codey e ainda é o mesmo.
- A IA espera só enquanto os arquivos são lidos, não durante o envio.
- Salvar versão antes é sugestão, não obrigação.

**Encaixes**

- **E6:** a missão de publicar usa o sinal `publicou`. Site do Pages sem `404.html` mostra a página inicial em qualquer endereço. Nenhuma tela do portal mostra ainda o link publicado.
- **Z2:** instalar o portal antes de soltar o Codey novo (`docs/PORTAL.md`). Fazer o roteiro de `docs/CLOUDFLARE.md` com conta de verdade.

**Limites conhecidos:** atributo "oculto" do Windows não conta como oculto (só nome começando com ponto). Arquivo com acento no nome gera aviso. A Cloudflare não lista os códigos de erro de limite, então a mensagem é geral.

**Não testado:** Cloudflare de verdade (só uma falsa local, que segue a documentação), OAuth de verdade e o retorno em `127.0.0.1`, celular de verdade, app instalado (Electron), leitor de tela, produção.

## 41. Revisão do ensino (E6)

**A missão com contas de verdade não foi feita.** Tudo aqui foi provado com Claude, Codex, GitHub e Cloudflare falsos, no Codey de verdade. O roteiro do dono está na seção 21.

**O que foi conferido**

- A semana 1 inteira na tela, como aluno, nas quatro combinações (com e sem guia, com Claude e com Codex): começar, missão 1, exercícios, missão 2, Histórico, enviar e publicar. O teste `semana1.test.ts` repete as quatro, com o app encerrado à força. O Codex falso é `codex-falso.mjs`; o que as duas IAs falsas fazem está em `ia-falsa.mjs`.
- Trocar de guia no meio, fechar o app com plano esperando, ficar sem internet no envio e na publicação, trocar de projeto durante o envio, dois projetos ao mesmo tempo, voltar versão depois de publicar, projeto de modelo e projeto vazio.
- `valor-mudou`, `portao-verde`, `publicou` e `salvou-github` no servidor de verdade, numa missão montada só para isso. A semana 1 não usa os três primeiros.

**A falha que ia e vinha em `exercicios-codey.test.ts` era do Codey**

No Windows, trocar um arquivo pelo novo falha se outro programa estiver lendo o antigo. O teste lia a fila na hora da gravação; no PC do aluno, o antivírus faz o mesmo. A fila ficava como estava até a próxima ronda, e um passo podia se perder. `gravarAtomico` agora insiste por até meio segundo. `portao.test.ts` e `fechado.test.ts` não falharam de novo; sem prova de defeito, nada mudou neles.

**Decisões (o dono pode rever)**

- Projeto novo com nome repetido ganha número, em qualquer caminho; renomear para um nome que já existe é recusado. O portal só conhece o projeto pelo nome.
- Projeto que já tinha repositório ou site antes da primeira missão manda os links quando ela começa.
- Pedido feito na Prévia ou no Histórico leva para a Conversa, onde o plano espera o ok.
- Reabrir o app volta ao último projeto aberto.
- No portal, os links ficam em **Acompanhar**, no quadro "Seus projetos", só para o dono deles. Projeto sem link não aparece. Suspenso continua sem ver a tela.
- Missão 1 na versão 3 e missão 2 na versão 4: só textos. Passo já feito continua feito.

**Encaixes**

- **A1 e A2:** quem ajuda não vê os links do aluno; se precisar, é decisão de acesso, com teste na matriz. O nome do projeto é a chave no portal.
- **Z2:** instalar portal e seed antes do Codey novo. Com a missão antiga no portal, os passos esperam na fila.

**Pendências**

- Semanas 2 a 12 sem missões e sem exercícios (V1 a V5). Publicar não faz parte de nenhuma missão ainda; é assunto da semana 2.
- `exercicio-certo` não existe como prova de passo: exercício não fecha passo de missão.
- "Ligue o projeto ao GitHub" fecha com **Já fiz**, mesmo sem ligar. Conferir sozinho pede uma prova nova no contrato. O mesmo vale para "Quebre e volte".
- Renomear um projeto cria outro no portal; o antigo fica com os passos e links velhos.
- Quem já tem dois projetos com o mesmo nome continua com eles até renomear.

**Não testado:** contas e modelos de verdade, app instalado (Electron), voz, celular de verdade, leitor de tela e produção. O fechamento do app no meio de uma publicação foi conferido só pelos testes da E5.

## 42. Telão e celular (A1)

**Como ficou**

- Os slides saem do `NN.md` de cada semana (`packages/db/src/roteiro.ts`). A semana 1 tem também `conteudo/semanas/01/aula.json`, que só diz a ordem e aponta para lições, exercícios e missões: nenhum texto repetido. Texto comprido ou código que não cabe derruba o teste e o seed, com a semana e o slide na mensagem.
- Semana 1: 28 slides e 4 votações. Semanas 2 a 12: sem votação, porque o `.md` não tem opções; os exercícios viram "Para a turma responder", com a resposta só nas anotações e no resumo.
- Professor em `/professor/aula/[encontro]`, telão em `.../telao`, aluno em `/app/aula`. Sem WebSocket: o celular pergunta a cada 3 s (20 s com a aba escondida), com sorteio de 20% e resposta 304 quando nada mudou.
- O roteiro gravado nunca muda. A sessão guarda o slide atual e o mais longe a que chegou (`maiorPasso`, a única coluna nova).

**Decisões (o dono pode rever)**

- Um voto por pessoa, sem troca. Votação encerrada não reabre. "Mostrar o resultado" é encerrar.
- Entra na aula quem é da turma e está com a conta ativa; a assinatura não é conferida.
- Conduz o professor da turma ou o admin.
- Retomar a aula encerrada da mesma semana reabre a mesma sessão, com os votos. Sessão esquecida aberta vence em 12 h.
- O professor vê só totais. O telão não mostra nomes.

**Encaixes**

- **A2:** o slide de missão leva `missao` (o id); a tela do professor (`components/aula/controle.tsx`) e o estado em `server/aula.ts` são o lugar de "quem abriu, terminou e travou" e do botão de ajuda.
- **Presença:** a chamada (`MeetingAttendance`) não é tocada. O número de celulares acompanhando fica só na memória do servidor; para sugerir presença, seria preciso gravar quem consultou.
- **V1 a V5:** para ter votação e ordem de aula, criar `NN/aula.json` e os exercícios com opções.

**Limites:** os limites de pedidos e a contagem de celulares valem para um contêiner só. Num PC carregado por outros programas, o teste longo chegou a ver atrasos de 7 s; com o PC livre, 95% viram o slide novo em cerca de 3 s.

**Não testado:** projetor, passador de slides físico, celular e rede móvel de verdade, leitor de tela, tela cheia em outro monitor e produção.

**Testes no Windows (24/12/2026)**

- Criar o banco de teste levou de 10 a 74 s neste PC, e com ele cheio a pasta temporária demora a ser solta (EBUSY). O caso "compra desligada" ganhou limite de 300 s e a limpeza insiste mais. Falha dessas no PC: repetir com ele livre e conferir a rodada do GitHub.
- O teste que procura o token do GitHub vazado agora segura o envio até ele ser visto; antes, com o PC cheio, a conferência podia nem rodar.

## 43. Missão da aula no Codey (A2)

**Como ficou**

- No slide de missão, o professor clica em **Abrir para a turma**. O Codey de cada aluno mostra um convite: Começar ou Agora não. Nada é criado, aberto ou executado sem o clique, e depois dele o caminho é o de sempre (escolher ou criar o projeto).
- **Caminho escolhido: HTTP do portal, sem a ponte.** O Codey pergunta em `GET /api/codey/aula`, com a chave do aparelho: a cada 5 s com a aula no ar e a cada 15 s sem ela, com sorteio e 304. Motivos: quem conecta depois recebe sem reenvio; encerrar retira o convite sozinho; a regra de acesso fica em um lugar só (`apps/portal/src/server/missao-da-aula.ts`); o professor não ganha nenhum comando na ponte, onde só o próprio aluno alcança os computadores dele; e o Codey antigo nem pergunta.
- O passo vem da fila de progresso que já existia. O painel não pede nada novo ao Codey.
- **Começar** grava no portal antes de abrir. Missão fechada, aula encerrada ou vencida, outra turma ou convite inventado dão a mesma recusa (404), e o cartão diz "O professor já fechou esta missão. Nada foi aberto.".

**Quem recebe:** aluno da turma daquele encontro, conta ativa, senha provisória já trocada e chave valendo. Sair da turma tira na hora o convite, a ajuda e a linha no painel.

**O que passa a ir para a nuvem:** a resposta ao convite, a hora em que ele chegou e, na ajuda, o número do passo. O contrato (`missao-da-aula.ts`) recusa qualquer outro campo.

**O que o professor vê:** nome do aluno, passo, situação e pedido de ajuda. As consultas não leem nome do projeto, links nem nome do computador. O telão não mostra nada disso.

**Situações do painel**

- **Travado:** pediu ajuda, ou começou e está há 10 minutos ou mais sem fechar um passo (`PARADO_MIN`). Conta a hora em que o passo chegou ao portal, não o relógio do computador do aluno.
- **Terminou:** todos os passos feitos. Quem já tinha terminado e clica em Começar volta ao passo 1, porque o Codey abre um projeto novo.
- **Convite na tela**, **Agora não** e **Codey não conectado** (o convite não chegou a nenhum computador).

**Decisões (o dono pode rever)**

- Uma missão aberta de cada vez. Abrir outra fecha a anterior. Fechar ou encerrar a aula cancela os pedidos de ajuda abertos; quem começou continua no próprio ritmo.
- Quem recusou ainda pode começar por **Missões**. Quem começou em um computador não recusa pelo outro.
- Pedido de ajuda sem internet não fica guardado: a tela diz que não saiu. Chegar meia hora depois não ajudaria.
- O aluno também pede ajuda pelo celular, na tela da aula. O passo sai do progresso, não do que o celular disser.
- O convite não toma o foco de quem está escrevendo.

**Achado no caminho:** passo que falhava por falta de internet, sem a ponte cair junto, só era reenviado na ronda de 5 minutos. O professor veria um aluno parado à toa. Agora ele vai assim que o portal volta a responder.

**Encaixes**

- **A3:** ensaiar com a turma toda e o Codey instalado.
- **V1 a V5:** só a semana 1 tem missão. Com a missão no conteúdo e em `aula.json`, o botão aparece sozinho.
- **Z2:** portal primeiro, instalador depois. Codey com catálogo mais velho que o portal mostra "Este Codey ainda não tem esta missão", e o professor continua vendo "Convite na tela".
- `CODEY_DE_TESTE` aponta os testes de ponta a ponta para outra cópia do app, para conferir um Codey antigo.

**Limites:** 90 pedidos por minuto por computador e 3000 por endereço de rede, contados em um contêiner só. O professor pode levar até uns 5 s para ver uma mudança, e o Codey até uns 17 s para notar que a aula começou.

**Não testado:** app instalado (Electron), turma e rede de verdade, leitor de tela e produção.
