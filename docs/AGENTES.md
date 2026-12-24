# Agentes e tarefas

Fila de trabalho do [PLANO.md](PLANO.md). Cada tarefa cabe em uma sessão e deixa o projeto funcionando.

**Próxima tarefa: A3.** Ler antes as seções 42 e 43 do CONTEXTO.

## 1. Como lançar sem estourar o limite

1. **Um agente por vez.** Nunca dois em paralelo, nem subagentes dentro da tarefa.
2. **Olhar o uso antes** (`/usage`), na janela de 5 horas e na semana:

| Tamanho | Só começar com uso da janela abaixo de | Uso da semana abaixo de |
|---|---:|---:|
| P (pequena) | 75% | 90% |
| M (média) | 55% | 80% |
| G (grande) | 30% | 70% |

   São margens de partida. Depois de três tarefas, ajustar pelo gasto real anotado na seção 5.
3. **Sessão nova a cada tarefa.** O agente lê só a própria tarefa e os arquivos listados nela, não o projeto inteiro.
4. **Commit em cada parte pronta.** Se o limite acabar, o trabalho está salvo e a próxima sessão continua pela seção 5.
5. **Parar com 85% da janela usada:** fazer commit, anotar onde parou e encerrar.
6. **Duas tentativas por problema.** Se o mesmo erro continuar, parar e relatar.
7. **Testar no PC antes do push**, e um push por tarefa. Instalador só por tag.
8. **Modelo certo:** Sonnet para adaptar e montar telas; Opus para segurança, contratos e revisão. Imagens, sempre pelo Codex. Tarefas com "Codex pode" podem ir para a conta do Codex e poupar o limite do Claude.

## 2. Os agentes

| Agente | Cuida de | Pode mexer em |
|---|---|---|
| **Base** | Repositório, contratos, CI e VPS | Raiz, `packages/contratos`, `infra`, `.github` |
| **Codey** | App de Windows | `apps/codey` |
| **Portal** | Site do aluno, professor e admin | `apps/portal`, `packages/db`, `packages/auth` |
| **Ponte** | Ligação segura entre PC e nuvem | `apps/ponte`, `apps/codey/src/ponte*`, telas de acompanhar |
| **Ensino** | Missões, exercícios e aula ao vivo | `conteudo`, telas de ensino do Codey e do portal |
| **Vídeo** | Roteiros e motions | `conteudo/videos`, `docs/ROTEIROS.md` |
| **Revisor** | Confere cada fase, sem criar função nova | Lê tudo; corrige só o que achar de errado |

Limites de todos: não editar `C:\FuseDev\codefuse`, `fuse-motion`, `fuseaprova` nem o `aprender-ia`; só ler. Na VPS, mexer apenas em `/opt/funcode`, `/usr/local/bin/funcode-*` e no nginx do Fun Code. Não mudar preço, acordo, DNS ou segredo sem a tarefa pedir.

## 3. Mensagem para lançar

Trocar o código da tarefa e colar em uma sessão nova, aberta em `C:\FuseDev\funcode`:

```
Faça a tarefa B1 de docs/AGENTES.md.
Leia as seções 1, 2 e 5 desse arquivo, a tarefa B1 e só os arquivos que ela lista.
Siga as regras da seção 2 e o "Pronto de verdade" (seção 13) de docs/PLANO.md.
Não use subagentes. Faça commit em cada parte pronta e um push no fim.
Ao terminar ou parar, atualize a seção 5 e me diga o que foi testado e o que faltou.
```

## 4. Tarefas

### Fase 0: Base

**B1. Organizar o repositório** · Base · P · Sonnet · Codex pode
- Ler: PLANO seções 3 e 9; `aprender-ia/package.json` e `turbo.json`.
- Fazer: workspace pnpm com `apps/portal`, `apps/ponte` e `packages/*` (o `codey` fica fora); `CLAUDE.md` curto com as regras da seção 2 do PLANO; workflow de checagem que só roda na pasta alterada.
- Pronto quando: `pnpm install` e `pnpm check` passam, e mexer em `docs/` não dispara nenhum workflow.

**B2. Contratos** · Base · M · Opus · depende de B1
- Ler: PLANO seções 5, 6 e 7.
- Fazer: em `packages/contratos`, esquemas Zod da missão, do exercício, do painel e das mensagens da ponte (lista fechada, com versão e tamanho máximo). Sem dependência além do Zod, para o Codey poder usar uma cópia compilada.
- Pronto quando: testes aceitam os exemplos válidos e recusam mensagem desconhecida, campo extra e texto grande demais.

**B3. Revisão da base** · Revisor · P · Opus · depende de B2
- Pronto quando: contratos cobrem todos os campos das seções 5 a 7, e nada de conteúdo do aluno passa do combinado.

### Fase 1: Codey próprio

**C1. Copiar o Fuseco** · Codey · M · Sonnet · depende de B1
- Ler: PLANO 4.1; `codefuse/CLAUDE.md`, `electron-builder.yml`, `electron/main.ts`, `src/chaves.ts`, `src/config.ts`, `src/ponte.ts`.
- Fazer: copiar com `git archive 3d06a21`; criar `ORIGEM.md`; aplicar a tabela de identidade; ponte **desligada por padrão** e sem endereço do Fuse Control.
- Cuidado: não abrir o app antes de trocar o nome no cofre e desligar a ponte. Uma cópia antiga já se conectou ao painel real.
- Pronto quando: `npm ci`, `check` e `test` passam; Codey e Fuseco abrem juntos; um não enxerga contas, projetos nem chaves do outro.

**C2. Tirar o que não é do curso** · Codey · M · Sonnet · depende de C1
- Fazer: remover os itens "Tirar" da seção 4.1, com rotas, telas e testes deles.
- Pronto quando: testes passam e a busca por `deepseek|fusai|groq|nvidia|openrouter|fuseagencia` não acha nada no código.

**C3. Esfera com a IA do aluno** · Codey · G · Opus · depende de C2
- Ler: `src/jarvis/cerebro.ts`, `contratos.ts`, `conversa.ts`, `fluxos.ts`, `montagem.ts`; `src/motores/contrato.ts`, `src/sessoes.ts`.
- Fazer: novo cérebro com o mesmo contrato `Cerebro`, usando o motor e a conta escolhidos pelo aluno. Comandos simples (abrir, parar, próximo passo) resolvidos no PC, sem gastar IA.
- Pronto quando: conversa, plano e permissão funcionam com Claude e com Codex, sem nenhuma chave; sem login, a esfera explica como entrar.

**C4. Primeira abertura** · Codey · M · Sonnet · depende de C3
- Ler: `fuse-motion/src/contas.ts` e a tela de contas dele; `src/gestao-login.ts`.
- Fazer: boas-vindas, login da IA dentro do app, checagem do Git, pasta dos projetos. Cada falta vem com a solução.
- Pronto quando: em um usuário novo do Windows, dá para chegar ao primeiro pedido sem terminal.

**C5. As três telas** · Codey · G · Sonnet · depende de C4
- Ler: `docs/proposta/index.html` (seção `#codey`); `Central.tsx`, `nucleo.ts`, `ProjetoAberto.tsx`, `Conversa.tsx`, `PedidoPermissao.tsx`.
- Fazer: Início, Oficina e Exercícios com a marca Fun Code; anel da esfera em passos; com guia e sem guia; "Me explica" no pedido. Usar missão de exemplo.
- Pronto quando: aprovado pelo dono em prints de 1280 e 1920 px; o teclado alcança tudo.

**C6. Instalador e revisão da fase** · Revisor · M · Opus · depende de C5
- Ler: `fuse-motion/.github/workflows/instalador.yml` e `scripts/testar-empacotado.mjs`.
- Fazer: workflow por tag `codey-v*`; abrir o app empacotado no teste; conferir as regras 2 a 6 do PLANO.
- Pronto quando: o instalador gerado no GitHub abre em um Windows limpo.

### Fase 2: Portal

**P1. Copiar o esqueleto** · Portal · G · Sonnet · depende de B2
- Ler: PLANO 4.2 e 5; `schema.prisma`, `packages/auth`, `docs/PADRAO-VPS-MULTI-APPS.md` do Aprender IA.
- Fazer: copiar do commit `35a8354` só o que a tabela manda; renomear pacotes para `@funcode/*`; retirar os descartados; esquema novo com **uma** migração inicial.
- Pronto quando: sobe com banco vazio, login funciona e a busca por `aprender|professor da rede|bncc|ptcf` não acha nada visível.

**P2. Visual Fun Code** · Portal · M · Sonnet · depende de P1
- Ler: `apps/site/publico/estilo.css`; `docs/proposta/index.html` (seções `#portal`, `#celular`, `#admin`).
- Fazer: cores, fontes, menu e componentes do portal; início do aluno, trilha, lição e perfil.
- Pronto quando: aprovado pelo dono em prints de 1280 e 390 px; contraste conferido.

**P3. Conteúdo a partir dos arquivos** · Ensino · M · Sonnet · depende de P2 e B2
- Fazer: seed que lê `conteudo/semanas`, valida e grava sem duplicar; as 12 semanas com título, objetivo e projeto; semana 1 completa.
- Pronto quando: rodar o seed duas vezes não muda nada e o progresso do aluno é mantido.

**P4. Turmas e admin** · Portal · M · Sonnet · depende de P2
- Fazer: turmas por cidade, vagas, encontros, presença, lista de espera, alunos; menu do admin reduzido.
- Pronto quando: duas pessoas disputando a última vaga resultam em uma só matrícula, com teste.

**P5. Portal no ar** · Base · M · Opus · depende de P1
- Ler: `infra/vps/*`, `docs/LANDING.md`, `docs/INFRA.md`.
- Fazer: medir a memória da VPS B; `app.funcode.com.br` no DNS e HTTPS; compose com banco; deploy com migração e volta automática; backup diário com cópia fora da VPS.
- Pronto quando: o site responde, um deploy quebrado de propósito volta sozinho e um backup foi restaurado em banco separado.

**P6. Matrícula e pagamento** · Portal · G · Opus · depende de P4 e P5
- Ler: `fuse-motion/licencas/compra.mjs` e testes; `assinaturas.ts`, `motor-acesso.ts` do Aprender IA.
- Fazer: inscrição com modalidade, cidade, 18 anos e aceite; Pix no portal e cartão na página do Asaas; confirmação consultando o Asaas; acesso de 1 ano; lista de espera para cidade sem turma.
- Cuidado: usar o ambiente de testes do Asaas. CPF e chave nunca no log nem no banco.
- Pronto quando: pagar, expirar, pagar duas vezes e fechar a página foram testados, e só pagamento confirmado libera o acesso.

**P7. Revisão do portal** · Revisor · M · Opus · depende de P3 e P6
- Pronto quando: aluno A não abre nada do aluno B, rotas de admin recusam aluno e os erros achados têm teste.

### Fase 3: Ligação

**L1. Servidor da ponte** · Ponte · M · Opus · depende de B2 e P5
- Ler: PLANO 6; `fuse-control/src/routes/projetos.js`.
- Fazer: `apps/ponte` com vários aparelhos, chave por aparelho, limites e auditoria; deploy em `ponte.funcode.com.br`.
- Pronto quando: testes provam isolamento entre alunos, recusa de mensagem fora da lista, revogação na hora e reconexão.

**L2. Parear e conectar o Codey** · Ponte · M · Opus · depende de L1 e C3
- Ler: `apps/codey/src/ponte.ts`, `fuse-motion/src/licenca.ts`.
- Fazer: código de 8 letras, chave no cofre, mensagens da lista e passe assinado de 14 dias. Apagar o repasse livre (`atenderPedido`).
- Pronto quando: o Codey funciona sem internet, e nenhum teste consegue ler arquivo ou rodar comando pela ponte.

**L3. Acompanhar pelo celular** · Ponte · M · Sonnet · depende de L2
- Fazer: tela com situação, conversa curta, responder pedido, mandar mensagem e parar; aviso no celular quando há pedido esperando.
- Pronto quando: pedido respondido pelo celular anda no PC, e PC desligado aparece como desligado.

**L4. Revisão de segurança** · Revisor · M · Opus · depende de L3
- Pronto quando: um teste com portal mal-intencionado não passa da lista fechada.

### Fase 4: Ensino no Codey

**E1. Motor de missões** · Ensino · G · Opus · depende de C5 e B2
- Ler: PLANO 7; `src/sessoes.ts`, `src/passos.ts`.
- Fazer: carregar a missão, criar o projeto pelo modelo, conferir as provas, guardar o progresso no PC e enviar quando houver internet.
- Pronto quando: cada tipo de prova tem teste, e fechar o app no meio não perde o passo.

**E2. Modelos e painel** · Ensino · G · Sonnet · depende de E1 · Codex pode
- Fazer: modelos `pagina`, `quiz` e `jogo-nave`, com `ajustes.js` e `painel.json`; ligação nos dois sentidos. O jogo usa as figuras da landing.
- Pronto quando: mudar o controle muda a linha e mudar a linha muda o controle, mesmo depois de a IA editar o projeto.

**E3. Exercícios** · Ensino · M · Sonnet · depende de E1 · Codex pode
- Fazer: os quatro tipos no Codey e no portal, com o mesmo arquivo; erro explica e deixa tentar de novo.
- Pronto quando: responder em um aparece no outro.

**E4. Salvar no GitHub** · Ensino · M · Opus · depende de E1
- Ler: PLANO 8; `src/orquestra/portao.ts`.
- Fazer: login por dispositivo, criar repositório, resumo do que mudou, salvar, histórico e voltar para uma versão.
- Pronto quando: chave ou senha no projeto barra o envio, e voltar versão não apaga trabalho não salvo.

**E5. Botão Publicar** · Ensino · M · Opus · depende de E4 e D4
- Fazer: conferir limites e termos atuais do Cloudflare Pages; login na conta do aluno; publicar, mostrar o link e explicar falhas.
- Pronto quando: `pagina` e `jogo-nave` abrem no celular pelo link publicado.

**E6. Revisão do ensino** · Revisor · M · Opus · depende de E2, E3 e E5
- Pronto quando: uma missão inteira foi feita de verdade, com guia e sem guia, com Claude e com Codex.

### Fase 5: Aula no telão

**A1. Telão e celular** · Ensino · G · Sonnet · depende de P3 e P4
- Ler: `apresentar.ts`, `acompanhar.ts`, `modo-apresentacao.tsx`, `palco-slide.tsx`, `segue-o-professor.tsx` do Aprender IA; `docs/proposta/index.html` (seção `#aula`).
- Fazer: slides gerados de `conteudo/semanas`, consulta a cada 3 s, código legível no telão, votação, resumo do aluno.
- Pronto quando: 30 celulares simulados acompanham sem erro e o professor retoma depois de fechar o navegador.

**A2. Missão da aula no Codey** · Ponte · M · Opus · depende de A1, L3 e E1
- Fazer: professor abre a missão para a turma; painel mostra quem abriu, terminou e travou; botão de ajuda.
- Pronto quando: só quem está na turma e no encontro recebe, e o aluno pode recusar.

**A3. Ensaio geral** · Revisor · M · Opus · depende de A2
- Pronto quando: a aula 1 foi ensaiada com telão, dois celulares e dois Codeys, inclusive com a internet caindo.

### Fase 6: Conteúdo

**V1. Estúdio dos motions** · Vídeo · M · Sonnet · depende de B1
- Ler: CONTEXTO seção 12; `stories-palmital/src/videoaula/modelo.tsx`, `scripts/roteiro-md.py`, `narracao.py`.
- Fazer: `conteudo/videos` com marca Fun Code e cenas novas de código, terminal e caminho dos dados.
- Pronto quando: o motion S01-M1 sai com menos de 3 MB e letra legível no celular.

**V2. Voz e pronúncia** · Vídeo · P · Sonnet · depende de V1 e D7
- Fazer: acertar Fun Code, Codey, GitHub, Supabase, deploy e Docker em frases curtas.
- Pronto quando: o dono aprovou uma amostra. Só depois produzir em lote.

**V3. Semanas 1 a 3** · Vídeo · G · Sonnet · depende de V2 e E2
- Fazer: uma semana por sessão, a partir de `conteudo/semanas/NN.md` (roteiros, teoria, exercícios e prática já escritos): 3 motions por semana, missões no Codey e slides.
- Pronto quando: cada semana foi feita do começo ao fim em um Codey limpo.

**V4. Vídeos no portal** · Portal · M · Sonnet · depende de P5 e V1
- Fazer: envio, player com legenda e retomada, entrega protegida pelo nginx.
- Pronto quando: link copiado não abre para quem não tem acesso.

**V5. Semanas 4 a 12** · Vídeo · G por semana · Sonnet · depende de V3
- Fazer: nove sessões, uma por semana do curso, na ordem, a partir de `conteudo/semanas/NN.md`. Criar os modelos de cena que faltarem (código, terminal, caminho dos dados).
- Pronto quando: duas semanas à frente da turma.

### Fase 7: Lançamento

**Z1. Auditoria final** · Revisor · G · Opus · depende das fases 1 a 5, V3 e V4
- Ler: checklist do `fuse-engineering-standard`.
- Pronto quando: sem falha grave aberta em acesso, pagamento, ponte e dados pessoais.

**Z2. Página da família e certificado** · Portal · M · Sonnet · depende de E5
- Fazer: aluno escolhe o que mostrar; endereço secreto que ele pode trocar; certificado com código de conferência.
- Pronto quando: nada aparece sem o aluno escolher, e desligar tira do ar na hora.

**Z3. Assinar e distribuir o Codey** · Codey · M · Opus · depende de C6, L2 e D10
- Pronto quando: instala e atualiza em dois PCs limpos sem alerta de app desconhecido.

**Z4. Landing de verdade** · Portal · P · Sonnet · depende de P6
- Ler: `docs/LANDING.md`.
- Fazer: turmas e vagas vindas do portal, inscrição ligada, depoimentos de exemplo retirados, contato, privacidade e termos.
- Pronto quando: a lista "Antes de divulgar" está toda marcada.

**Z5. Piloto** · Revisor · M · Opus · depende de Z1 a Z4
- Fazer: 3 a 5 pessoas fazem a semana 1; anotar onde travam; corrigir os cinco problemas mais comuns.
- Pronto quando: todas publicaram o primeiro projeto.

### Fase 8: Depois do lançamento

| Tarefa | Agente | Tamanho | Resultado |
|---|---|---|---|
| X1. Módulo extra: aplicativo nativo | Ensino | G | Curso pago à parte, do app às lojas |
| X2. Módulo extra: IA dentro do app | Ensino | G | Curso pago à parte, com limite de gasto e chave protegida |
| X3. Voz no Codey | Codey | M | Falar com a esfera, com download opcional |

## 5. Situação

Estados: `a fazer`, `fazendo`, `parada`, `pronta`, `aprovada`. Só o dono aprova telas.

| Ordem | Tarefa | Estado | Commit | Uso da janela, antes e depois | Onde parou ou o que faltou |
|---:|---|---|---|---|---|
| 0 | Landing | pronta | `3636266` | | Aguarda o olhar do dono |
| 1 | B1 | pronta | `d04657f` | não medido | Pacotes vazios até B2, P1 e L1; `pnpm check` só testa a landing por enquanto; Turbo fica para quando houver o que montar |
| 2 | B2 | pronta | `2226bdd` | não medido | A lista fechada não cobre pareamento, resposta de exercício, links do projeto, pedido de ajuda nem confirmação de recebimento: decidir antes de L1, L2, E3 e A2 (CONTEXTO, seção 17) |
| 3 | B3 | pronta | `02f3c30` | não medido | Contratos corrigidos. Pontos em aberto separados por tarefa (P1, P3, L1 a L4, E1 a E4, A2) em CONTEXTO, seção 18: ler antes de começar cada uma. O dono decide se `mandar-mensagem` e `parar` levam o nome do projeto, antes de L1 |
| 4 | C1 | pronta | `42a8d42` | não medido | `npm ci`, `check` e `test` passam (321 de 328; 7 de voz pulados por falta do modelo). Só o Codey foi aberto, com dados de teste: o Fuseco não estava aberto, e a convivência foi provada por nomes, porta, pasta e cofre. Falta o dono abrir os dois juntos. Ícone, textos das telas e a palavra de ativação ainda dizem Fuseco (CONTEXTO, seção 19) |
| 5 | C2 | pronta | `57e782f` | não medido | `check`, `test` (222 de 229; 7 de voz pulados) e builds passam. A busca só acha um falso positivo: um hash `integrity` do `package-lock.json`. Conversa livre e plano automático ficam indisponíveis até a C3 (CONTEXTO, seção 20). Ícone, nome "Fuseco" nas telas e palavra de ativação seguem para C3 e C5 |
| 6 | C3 | pronta | `0154fe3` | não medido | **Falta o teste com contas de verdade**, que é do dono (roteiro em CONTEXTO, seção 21). Conversa, plano e permissão conferidos no app com o Claude e o Codex instalados, ligados a um modelo falso local; sem login, a esfera explica como entrar. `check`, `test` (251 de 258; 7 de voz pulados) e builds passam; um teste antigo falha às vezes com o PC carregado (seção 21). O dono decide se "Trabalhar sem pedir permissão" continua ligado por padrão: ligado, o cartão Permitir/Negar não aparece |
| 7 | C4 | pronta | `8f02277` | não medido | Critério provado com simulação: app empacotado sem instalar, usuário de teste, sem Git nem CLIs, só teclado, do primeiro clique ao primeiro pedido (modelo falso). **Ressalva:** falta o teste em um usuário novo do Windows e um login completado com conta real (dono ou C6); o login real foi conferido só até o link. "Trabalhar sem pedir permissão" passou a vir desligado (CONTEXTO, seção 21) e o teste intermitente do portão foi resolvido. Detalhes e notas para C5 e C6 na seção 22 |
| 8 | C5 | pronta | `e5b980f` | não medido | **Aguarda o olhar do dono** nos prints de 1280 e 1920. Missão, painel e exercícios são exemplo; prévia, Painel e Código de projeto real chegam depois. Falta medir a esfera em PC fraco (CONTEXTO, seção 23). `check`, `test` (285 passam, 7 de voz pulados) e builds passam |
| 9 | C6 | pronta | `6e42f9e` | não medido | O instalador 0.1.0 (368,6 MB) foi gerado no GitHub, instalou, abriu e desinstalou no runner limpo ([execução](https://github.com/fernandinhomartins40/funcode/actions/runs/51427502206), tag `codey-v0.1.0-teste.1`); workflows em `e9bfd7e`. Revisão das regras 2 a 6: erros corrigidos com teste (CONTEXTO, seção 24). `check`, `test` (302 passam, 7 de voz pulados) e builds passam. **Fica para o dono:** instalar em um usuário novo do Windows e entrar com conta real; medir a esfera em PC de 8 GB com vídeo integrado; olhar os prints; termos de redistribuição do Claude (D3) e assinatura (Z3) antes de publicar |
| 10 | P1 | pronta | `80c3635` | não medido | Portal sobe com banco novo; entrar, sair, senha errada e rota sem sessão testados nos três papéis (`pnpm check`: 28 testes no portal, 7 no login). Conferido no Chrome a 1280 e 390 px. **Falta:** e-mail e push com serviço real, leitor de tela, deploy (P5). Telas de planos, cobranças e aula ao vivo ficaram para P6 e A1 (`apps/portal/ORIGEM.md`; CONTEXTO, seção 25) |
| 11 | P2 | pronta | git log "P2:" | não medido | **Aguarda aprovação do dono** nos prints de 1280 e 390 px. A pedido dele, o redesenho foi profundo e incluiu professor e admin. Contraste conferido por teste; `pnpm check` passa (70 testes no portal). Falta: leitor de tela e celular de verdade (CONTEXTO, seção 26) |
| 12 | P3 | pronta | git log "P3:" | não medido | **Aguarda o olhar do dono** nas telas e no texto da semana 1. Semana 1 com 5 lições, 8 exercícios e 2 missões; semanas 2 a 12 fechadas. Rodar o seed no banco de produção é da P5; o curso só aparece com `--publicar`. Falta: a missão feita no Codey de verdade com conta real, leitor de tela e celular de verdade (CONTEXTO, seção 27) |
| 13 | P4 | pronta | git log "P4:" | não medido | **Aguarda o olhar do dono** nos prints de 1280 e 390 px. Última vaga com trava no banco e teste de concorrência; lista de espera por turma e por cidade; turma em abas; páginas em Pessoas; publicar o curso em Admin, Curso. `pnpm check` passa (100 testes no portal). Falta: leitor de tela, celular de verdade e e-mail com serviço real (CONTEXTO, seção 28) |
| 14 | P5 | pronta | `9e3529b` | não medido | No ar em https://app.funcode.com.br (`docs/PORTAL.md`). Deploy, backup e restauração conferidos na VPS; os outros contêineres ficaram iguais. A volta automática só foi provada no ensaio do PC. Falta: o dono entrar como admin, cópia do backup fora da VPS e e-mail do domínio |
| 15 | P6 | pronta | git log "P6:" | não medido | **Aguarda o olhar do dono** nas telas. Só em modo de teste, com um Asaas falso: em produção a compra fica desligada e o servidor recusa. Nada foi conferido no Asaas de verdade nem no ambiente de testes dele. Falta: deploy (leva a migração nova), parcelamento, devolução parcial, preço da renovação, revisão jurídica do termo, leitor de tela e celular de verdade (`docs/PORTAL.md`; CONTEXTO, seção 30) |
| 16 | P7 | pronta | git log "P7:" | não medido | Matriz automática de rotas e ações: aluno A não abre nada do B, e as áreas da equipe recusam aluno, professor, suspenso e anônimo. Suspender agora vale também para a equipe. **As correções esperam o deploy.** A volta para a versão no ar com o banco já migrado foi ensaiada no PC. Falta: leitor de tela, celular de verdade, e-mail e avisos com serviço real (CONTEXTO, seção 31) |
| 17 | L1 | pronta e no ar | git log "L1:" | não medido | **Aguarda o olhar do dono** na tela de computadores. Servidor, pareamento, revogação, progresso por HTTP e deploy manual prontos; testes com conexões de verdade e ensaio no Docker do PC (deploy, versão quebrada que volta, HTTPS, 300 conexões, restauração). Instalada na VPS em 24/12/2026. `PONTE_URL` ligado com a L2. Não testado: celular de verdade e leitor de tela (CONTEXTO, seção 32) |
| 18 | L2 | pronta | git log "L2:" | não medido | **Aguarda o olhar do dono** nas telas do Codey (Ajustes, Portal). Pareamento, conexão, lista fechada, fila de passos e passe de 14 dias prontos, com teste de ponta a ponta local e teste de ponte mal-intencionada. No ar desde 24/12/2026: portal, `PASSE_CHAVE_PRIVADA` e `PONTE_URL`. Decisões para rever e o que não foi testado: CONTEXTO, seção 33 |
| 19 | L3 | pronta | git log "L3:" | não medido | **Aguarda o olhar do dono** nos prints de 390 e 1280 px. Tela de acompanhar, aviso no celular e passos separados por conta, com teste de ponta a ponta local (portal, ponte, Codey, modelo falso e push falso). No ar desde 24/12/2026. Não testado: celular, push real, leitor de tela e produção (CONTEXTO, seção 34) |
| 20 | L4 | pronta e no ar | commits "L4:" | não medido | Portal e ponte de mentira, hostis, não passam da lista fechada. Pedido reconferido na hora de autorizar, resumo do que o script faz, filtro sem valor recusado no banco e aviso preso à sessão. CONTEXTO, seção 35 |
| 21 | E1 | pronta | git log "E1:" | não medido | Missões da semana 1 de ponta a ponta com IA falsa, com e sem guia, sobrevivendo ao app encerrado à força. Encaixes para E2 a E5 e o que não foi testado: CONTEXTO, seção 36 |
| 22 | E2 | pronta | git log "E2:" | não medido | Modelos pagina, quiz e jogo da nave; Painel ligado ao ajustes.js nos dois sentidos; prévia isolada; vista Código. Decisões, encaixes para E3 a E5 e o que não foi testado: CONTEXTO, seção 37 |
| 23 | E3 | pronta e no ar | git log "E3:" | não medido | Exercícios reais no Codey e no portal, com a mesma correção; responder em um aparece no outro. Portal e missões na versão 2 instalados em 24/12/2026; o Codey novo ainda não foi lançado. Decisões e o que não foi testado: CONTEXTO, seção 38 |
| 24 | E4 | pronta; portal no ar | git log "E4:" | não medido | Salvar, histórico e voltar sem perder trabalho; barreira de segredos; login por código e envio ao GitHub, provados com GitHub falso e Git de verdade. **Falta o dono criar o GitHub App** (`docs/GITHUB_APP.md`). Portal e missão na versão 3 instalados em 24/12/2026. Decisões e o que não foi testado: CONTEXTO, seção 39 |
| 25 | E5 | pronta; portal no ar | git log "E5:" | não medido | Botão Publicar no Cloudflare Pages, na conta do aluno: token no cofre, barreira de segredos, código QR, tirar do ar e link no portal. Provado com uma Cloudflare falsa. Portal instalado em 24/12/2026; o Codey novo ainda não foi lançado. **Falta testar com conta de verdade** (`docs/CLOUDFLARE.md`). Decisões e o que não foi testado: CONTEXTO, seção 40 |
| 26 | E6 | pronta, com teste real pendente | git log "E6:" | não medido | Semana 1 percorrida com e sem guia, com Claude e Codex, tudo com IA, GitHub e Cloudflare falsos. **Falta a missão com contas de verdade**, que o critério pede e só o dono pode fazer (roteiro em CONTEXTO, seção 21; precisa do GitHub App). Gravação que se perdia no Windows corrigida; links do projeto em Acompanhar. Portal e missões (versões 3 e 4) no ar desde 24/12/2026; o Codey novo ainda não foi lançado. Decisões e pendências: CONTEXTO, seção 41 |
| 27 | A1 | pronta; no ar | git log "A1:" | não medido | **Aguarda o olhar do dono** nos slides da semana 1 e nas telas. Telão, celular, professor e resumo, com 30 celulares simulados. Portal e 235 slides no ar desde 24/12/2026. Não testado: projetor, celular de verdade, leitor de tela e produção (CONTEXTO, seção 42) |
| 28 | A2 | pronta; falta publicar | git log "A2:" | não medido | Professor abre a missão, o Codey convida, o aluno começa ou recusa, pede ajuda e o professor acompanha e atende. Provado com dois Codeys de verdade, IA falsa e internet cortada. Portal com migração nova, sem seed e sem mexer na ponte. **O convite só chega ao aluno com o Codey novo lançado.** Decisões e o que não foi testado: CONTEXTO, seção 43 |
| 29 | A3 | a fazer | | | |
| 30 | V1 | a fazer | | | |
| 31 | V2 | a fazer | | | Precisa de D7 |
| 32 | V3 (3 sessões) | a fazer | | | |
| 33 | V4 | a fazer | | | |
| 34 | Z2 | a fazer | | | |
| 35 | Z3 | a fazer | | | Precisa de D10 |
| 36 | Z1 | a fazer | | | |
| 37 | Z4 | a fazer | | | |
| 38 | Z5 | a fazer | | | |
| 39 | V5 (9 sessões) | a fazer | | | |
| 40 | X1 a X3 | a fazer | | | |

## 6. Só o dono pode fazer

- **D3 (fora da lista):** autorização da Anthropic e termos da OpenAI e do Google. O dono disse em 23/12/2026 que o projeto é um conceito, sem venda. Só volta se um dia for vender ou distribuir ao público.
- [ ] Só se um dia for vender: conta Asaas do Fun Code, chaves e o roteiro "Cobrar de verdade" de `docs/PORTAL.md`. A P6 foi feita sem conta, por decisão de 23/12/2026.
- [ ] Comprar a assinatura digital do instalador (antes de Z3).
- [ ] Fechar o percentual com a faculdade e o preço do só online.
- [ ] Definir a voz dos motions (antes de V2).
- [ ] Gravar as 12 aberturas e as 24 telas, seguindo [ROTEIROS.md](ROTEIROS.md).
- [ ] Revisar contrato, privacidade e termos com um advogado (antes de Z4).
