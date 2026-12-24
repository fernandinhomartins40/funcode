# Plano de implementação do Fun Code

Versão de 20/12/2026. As tarefas prontas para lançar estão em [AGENTES.md](AGENTES.md). Contexto e motivos em [CONTEXTO.md](CONTEXTO.md).

## 1. O que vamos entregar

| Peça | Endereço | Para quem | Situação |
|---|---|---|---|
| Landing | funcode.com.br | Interessados | **No ar**, com dados de exemplo |
| Portal | app.funcode.com.br | Aluno, professor, admin, família | A construir sobre o Aprender IA |
| Codey | App de Windows | Aluno | A construir sobre o Fuseco |
| Ponte | ponte.funcode.com.br | Liga Codey e portal | A construir; aproveita a conexão do Fuseco |
| Vídeos | Dentro do portal | Aluno | A produzir: 36 em motion, 24 de tela, 12 com o dono |

**Primeira meta: turma piloto.** Ela precisa das fases 0 a 5 e dos vídeos das semanas 1 a 3. O resto do conteúdo pode sair com o curso andando, sempre duas semanas à frente da turma.

## 2. Regras que não mudam

1. **Aluno adulto.** Compra pede confirmação de 18 anos.
2. **IA só pelo CLI, com a conta do aluno.** Sem chave de API obrigatória. O Codey nunca lê, copia ou registra credenciais e nunca troca de conta sozinho.
3. **Projeto do aluno fica no PC e no GitHub dele.** A nuvem recebe nome do projeto, missão, passo, situação e o texto que a tela remota mostra. Nunca recebe arquivos.
4. **Servidor do Codey só em `127.0.0.1`.**
5. **A esfera fica.** Com guia e sem guia usam a mesma tela.
6. **Fuseco e Codey são produtos separados.** Correção passa de um para o outro só quando o dono pedir.
7. **Aprender IA é esqueleto.** Aproveitar código, nunca textos, cursos, marca ou visual.
8. **A VPS não compila.** GitHub monta, VPS baixa.
9. **Imagens:** kit da marca primeiro; o que faltar, Codex, em PNG sem fundo. Nada de ilustração em SVG.

## 3. Organização do repositório

```
apps/
  site/        landing estática (no ar)
  codey/       app de Windows; npm e lockfile próprios, fora do workspace
  portal/      Next.js (aluno, professor, admin, família)
  ponte/       servidor WebSocket pequeno
packages/
  db/          Prisma e PostgreSQL
  auth/        login
  contratos/   tipos e validação (Zod) usados por Codey, portal e ponte
conteudo/
  semanas/     missões, exercícios e roteiros das 12 semanas (a fonte única)
  videos/      projeto Remotion e roteiros dos motions
infra/vps/     o que é instalado na VPS
docs/
```

- `portal`, `ponte` e `packages` usam pnpm. O `codey` continua com npm, porque o empacotador do Electron já funciona assim no Fuseco e no Fusemotion.
- `conteudo/semanas` alimenta o portal (seed), a aula no telão e o Codey. O texto é escrito uma vez só. Foi a lição do `PADRAO-NOVO-CURSO.md` do Aprender IA.

## 4. O que reaproveitar, adaptar e descartar

### 4.1 Codey, a partir do Fuseco

Origem: `C:\FuseDev\codefuse`, commit `3d06a21`, versão 1.7.0. Copiar os arquivos versionados (`git archive`), sem histórico, `data/`, `config/` pessoal ou `node_modules`. Registrar a origem em `apps/codey/ORIGEM.md`.

| Parte | Arquivos no Fuseco | Decisão |
|---|---|---|
| Motores das IAs | `src/motores/*` | **Igual.** É o CLI que o dono pediu para manter |
| Sessão, fila e permissões | `src/sessoes.ts`, `src/prioridade.ts` | Igual |
| Passos legíveis ("Editou X +4 −1") | `src/passos.ts`, `src/frases-passos.ts` | Igual; alimenta a explicação para o aluno |
| Contas e login | `src/perfis.ts`, `src/gestao-login.ts`, `src/identidade.ts` | Igual, com tela mais simples. Comparar com `fuse-motion/src/contas.ts`, que já faz o login dentro do app sem nada instalado |
| Proteção de origem | `src/origem.ts` | Igual |
| Portão (lint, tipos, testes, build) | `src/orquestra/portao.ts` | Adaptar: roda antes de salvar, com linguagem simples |
| Esfera | `web/src/lib/nucleo.ts`, `web/src/components/Central.tsx` | Manter o desenho; acrescentar o anel dividido em passos |
| Conversa e cartão Permitir | `Conversa.tsx`, `PedidoPermissao.tsx` | Adaptar: acrescentar "Me explica" |
| Voz local | `src/voz/transcricao.ts`, `fala.ts`, `vad.ts` | Manter como opcional, baixada depois. Não travar a instalação |
| **Cérebro da esfera** | `src/jarvis/cerebro.ts` | **Trocar.** Hoje usa a API paga do DeepSeek. No Codey, a conversa vai para a conta da IA do aluno, pelo CLI |
| Túnel | `src/ponte.ts` | Aproveitar conexão, ping e reconexão. **Não** aproveitar o repasse livre de pedidos (seção 6) |
| Instalador | `electron/`, `electron-builder.yml` | Adaptar nomes; seguir `fuse-motion/.github/workflows/instalador.yml` |
| Licença | `fuse-motion/src/licenca.ts`, `licencas/passe.mjs` | Adaptar: passe assinado, vale 14 dias sem internet |
| Orquestrador com push automático | `src/orquestra/coordenador-novo.ts`, `juncao.ts`, `supervisor.ts`, `grafo.ts` | **Tirar.** O aluno precisa ver e decidir |
| Chaves extras, crédito, vozes pagas | DeepSeek, Fusai, NVIDIA, Groq, OpenRouter, Gemini voz | **Tirar** |
| Migração do Painel Claude | `electron/migracao.ts` | Tirar; o Codey começa limpo |

**Identidade do Codey** (para conviver com o Fuseco no mesmo PC):

| Item | Fuseco | Codey |
|---|---|---|
| `appId` e AUMID | `com.codefuse.app` | `br.com.funcode.codey` |
| Executável | `codefuse` | `codey` |
| Pasta de dados | `%APPDATA%\codefuse` | `%APPDATA%\codey` |
| Serviço no cofre | `codefuse` | `codey` |
| Porta | 4777 | 4780 |
| Nome do MCP | `codefuse` | `codey` |
| Pasta no projeto | `.fuseco` | `.codey` |
| Atalhos globais | `Ctrl+Shift+Space` | Sem atalho global no começo |

### 4.2 Portal, a partir do Aprender IA

Origem: repositório privado `aprender-ia`, commit `35a8354`. Next.js 15, React 19, Prisma 6, Auth.js 5, PostgreSQL 16.

| Parte | Decisão |
|---|---|
| `packages/auth`, recuperação e troca de senha | Adaptar: nome do pacote, e-mails e identificador |
| Curso, módulo, lição, progresso, exercício | Adaptar (seção 5) |
| Turmas, encontros, presença (`turmas.ts`, `editor-encontros`, `chamada-encontro`) | Aproveitar; já têm modalidade, cidade, vagas e sala |
| Aula ao vivo (`apresentar.ts`, `acompanhar.ts`, `aula.ts`, `modo-apresentacao`, `palco-slide`, `segue-o-professor`) | Adaptar: slides próprios, votação, código e missão no Codey |
| Planos, assinaturas, cobrança, regras de acesso | Aproveitar o motor. **Não há cobrança automática lá:** o Pix vem do Fusemotion |
| Admin, auditoria, relatórios, notificações, PWA, push | Aproveitar, com menu reduzido |
| `api/fuse-admin` | Manter, para o Fuse Control enxergar o projeto |
| Conquistas e ofensiva | Adaptar ao tom adulto: menos enfeite, mais projeto pronto |
| Prompts, PTCF, BNCC, oficina de prompt, diário docente, acervo, apostila, dados de empreendedores | **Descartar** |
| Landing e editor de landing | Descartar; a landing é `apps/site` |
| Visual | Refazer com a marca Fun Code |
| `docs/PADRAO-VPS-MULTI-APPS.md`, `docs/DEPLOY.md` | Seguir como referência |

### 4.3 Outras fontes

| Precisa de | Vem de |
|---|---|
| Pix pelo Asaas | `fuse-motion/licencas/compra.mjs` |
| Passe assinado e painel de licenças | `fuse-motion/licencas/passe.mjs`, `fuse-motion/src/licenca.ts` |
| Motions | `fuseaprova/marketing/stories-palmital`: `src/videoaula/modelo.tsx`, `scripts/roteiro-md.py`, `narracao.py`, `lote.py`, `confere_nome.py` |
| Deploy por comando forçado | Já adaptado em `infra/vps/funcode-site-deploy` |
| E-mail transacional | `velomail` |
| Padrões e revisão | `fuse-engineering-standard` no GitHub |

## 5. Dados

PostgreSQL só do Fun Code, em contêiner próprio. Do esquema do Aprender IA ficam usuário, sessão, curso, módulo, lição, exercício, matrícula, progresso, turma, encontro, presença, plano, assinatura, pagamento, notificação, roteiro, sessão ao vivo, passo e auditoria.

Novos modelos:

| Modelo | Guarda | Não guarda |
|---|---|---|
| `Dispositivo` | Aluno, nome do PC, resumo (hash) da chave, último contato, revogado em | A chave |
| `ProjetoAluno` | Nome, tipo, missão atual, link publicado, link do GitHub, visível para a família | Código, arquivos, caminho da pasta |
| `Missao` | Semana, ordem, versão, conteúdo validado | |
| `ProgressoMissao` | Passos feitos, com guia ou sem, ajuda pedida, datas | Conversa com a IA |
| `Votacao` e `Voto` | Pergunta do passo, opção, aluno | |
| `PedidoAjuda` | Aluno, missão, passo, aberto e atendido em | |
| `PaginaFamilia` | Endereço secreto, projetos escolhidos, ativa ou não | Dados de contato do aluno |
| `Inscricao` | Nome, contato, modalidade, cidade, turma, aceite e data | CPF, que vai direto ao Asaas |
| `ModuloExtra` | Vínculo de compra com o módulo opcional | |

Acesso: matrícula paga libera 12 semanas de curso e **1 ano de plataforma**. Cidade sem turma entra em lista de espera, não em matrícula.

## 6. Ponte: ver e comandar o Codey de longe

O túnel do Fuseco repassa **qualquer** pedido ao servidor local, porque só o dono o usa. Com muitos alunos isso seria perigoso: quem invadisse o portal comandaria os computadores de todos. Por isso a ponte do Codey fala uma **lista fechada de mensagens**.

**Codey → nuvem:** `situacao` (projeto, missão, passo, o que a IA está fazendo), `fala` (texto curto da conversa aberta), `pedido` (permissão esperando resposta), `passo-feito`.

**Nuvem → Codey:** `responder-pedido`, `mandar-mensagem`, `parar`, `abrir-missao`. Nada além disso: sem ler arquivo, sem rodar comando, sem mudar conta ou configuração.

- **Projeto na ordem:** `mandar-mensagem` e `parar` dizem o projeto. O Codey recusa se não for o aberto no PC.
- **Parear:** o Codey mostra um código de 8 letras, válido por 10 minutos e para um uso. O aluno digita no portal. A chave vai para o cofre do Windows; o servidor guarda só o resumo.
- **Quem pode o quê:** o aluno vê e comanda só o próprio Codey. O professor vê missão, passo e quem travou, e pode abrir a missão da aula durante o encontro. Não lê a conversa do aluno.
- **Memória:** `situacao` e `fala` ficam só em memória. Fechou o Codey, sumiu. No banco entram apenas os dados da seção 5.
- **Controle do aluno:** "Acompanhar pelo celular" é ligado por ele, com aviso visível, e pode ser desligado no próprio PC.
- **Limites:** tamanho e número de mensagens por aparelho; comandos registrados na auditoria.

Na aula ao vivo, a primeira versão mantém a consulta periódica do Aprender IA, com 3 s no lugar de 8 s. Para uma turma de 20 a 30 alunos isso basta e evita peça nova.

## 7. Missões: o formato que liga tudo

Cada missão é um arquivo em `conteudo/semanas/NN/missao-M.json`, validado por `packages/contratos`.

```json
{
  "id": "s07-m1",
  "versao": 1,
  "titulo": "Sua nave no espaço",
  "modelo": "jogo-nave",
  "passos": [
    {
      "titulo": "Mude a velocidade",
      "fazer": "No Painel, mexa em Velocidade e jogue de novo.",
      "porque": "Um número no código decide como o jogo se comporta.",
      "dica": "Procure o controle Velocidade.",
      "pedidoPronto": null,
      "prova": { "tipo": "valor-mudou", "chave": "velocidade" }
    }
  ],
  "exercicios": ["s07-e1", "s07-e2"]
}
```

- **O passo fecha quando o aluno faz**, não quando clica em "próximo". Provas previstas: `abriu`, `valor-mudou`, `arquivo-contem`, `portao-verde`, `salvou-github`, `publicou` e, só quando não houver como medir, `marcou`.
- **Painel ligado ao código:** cada modelo traz `ajustes.js`, um arquivo com constantes exportadas, e `painel.json`, que descreve os controles. O Codey lê e grava só nesse arquivo. Mexeu no controle, a linha acende; mexeu na linha, o controle anda.
- **Modelos iniciais:** `pagina`, `quiz`, `app-tarefas`, `jogo-nave`, `mundo-3d`, `api-postgres`.
- **Exercícios:** caça ao erro, preveja o resultado, complete, ordene. Rodam no Codey e no celular.

## 8. Salvar e publicar

- **GitHub:** login pelo fluxo de dispositivo em um GitHub App próprio, com o mínimo de permissões. O Codey explica repositório privado e público antes de criar.
- **Salvar:** o portão roda, o aluno vê o que mudou em linguagem simples e o Codey faz commit e push. Nunca com push forçado.
- **Publicar:** Cloudflare Pages na conta do aluno, pela API. Antes de construir, confirmar o uso comercial do plano grátis e a melhor forma de login (decisão D4).
- **Banco:** Supabase na conta do aluno, a partir da semana 5. O Codey barra chave secreta em código de front-end.
- **VPS:** semanas 10 a 12, com o aluno fazendo por SSH e GitHub Actions. O Codey ajuda, mas não guarda a chave.

## 9. Infraestrutura

Tudo na **VPS B**, no padrão da landing: só `127.0.0.1`, limite de memória, nginx do host, imagem do GHCR, comando forçado e volta automática.

| Serviço | Porta | Memória máxima |
|---|---:|---:|
| Landing (no ar) | 3162 | 64 MB |
| Portal | 3160 | 512 MB |
| Ponte | 3161 | 128 MB |
| PostgreSQL | sem porta no host | 384 MB |

- A VPS B tinha 7,4 GB livres e swap toda usada em 20/12. Medir antes de subir o portal e de novo depois.
- Os 72 vídeos devem ocupar menos de 2 GB, sendo os de tela a maior parte. Entrega por `X-Accel-Redirect`, só para quem tem acesso.
- Backup diário do banco, com cópia fora da VPS e **restauração testada** antes da primeira matrícula.
- O DNS hoje proíbe e-mail do domínio (SPF `-all`, MX nulo). Ajustar SPF, DKIM e DMARC antes do primeiro envio.
- GitHub Actions: cada workflow só roda quando a pasta dele muda; instalador só por tag. Assim os limites duram quando o repositório virar privado.

## 10. Fases

Uma fase só começa quando a anterior passou na revisão. Só a fase 6 pode correr junto, porque depende de conteúdo e não de código.

| Fase | Resultado que dá para ver | Tarefas |
|---|---|---|
| 0. Base | Repositório organizado, contratos prontos | B1 a B3 |
| 1. Codey próprio | Codey instala ao lado do Fuseco, com esfera, três telas e IA do aluno | C1 a C6 |
| 2. Portal | Login, trilha, turmas e matrícula por Pix no ar | P1 a P7 |
| 3. Ligação | Celular mostra o Codey e responde a um pedido | L1 a L4 |
| 4. Ensino no Codey | Missão completa: guia, painel, exercício, salvar e publicar | E1 a E6 |
| 5. Aula no telão | Aula inteira com telão, celular e Codey | A1 a A3 |
| 6. Conteúdo | Semanas 1 a 3 prontas; depois, as outras | V1 a V5 |
| 7. Lançamento | Piloto com pessoas reais e landing com dados reais | Z1 a Z5 |
| 8. Depois | Módulos extras pagos e voz no Codey | X1 a X3 |

## 11. Decisões

Enquanto o dono não disser outra coisa, os agentes usam a coluna "Padrão".

| | Decisão | Padrão | Trava |
|---|---|---|---|
| D1 | Computador dos alunos | Notebook do aluno | Nada |
| D2 | IA das aulas | A que o aluno tiver; aulas gravadas no Codex | Z1 |
| D3 | **Autorização da Anthropic** para login do Claude em produto vendido, e termos equivalentes da OpenAI e do Google | Não pedir agora: projeto é conceito, sem venda (dono, 23/12/2026). Rever só se for vender | Venda, se houver |
| D4 | Servidor do Publicar | Cloudflare Pages | E5 |
| D5 | Percentual da faculdade | Registrar o valor pago; dividir fora do sistema | Nada |
| D6 | Extras entram na divisão | Não | X1 e X2 |
| D7 | Voz dos motions | Voz de IA no piloto | V2 |
| D8 | Preço do só online | R$ 1.190, de exemplo | Venda online |
| D9 | Depois de 1 ano | Renova só a plataforma | Nada |
| D10 | Assinatura digital do instalador | Necessária antes de vender | Z3 |
| D11 | Parcelamento no cartão | Página do Asaas, sem cartão no portal | P6 |

## 12. Riscos

| Risco | O que fazemos |
|---|---|
| Uma empresa de IA não autorizar o login | Três motores no Codey; o curso não depende de um só |
| Limite da assinatura do aluno acabar no meio da aula | Missões curtas, exercícios sem IA e projeto pronto para continuar |
| Windows bloquear o instalador | Assinatura digital e teste em PC limpo |
| Computador fraco | Teste com 8 GB; voz e 3D opcionais |
| VPS B sem memória | Limites por contêiner e medição a cada peça nova |
| Conteúdo atrasar | Piloto começa com 3 semanas prontas; manter 2 à frente |
| Repositório público | Nenhuma senha no Git; tornar privado ao terminar, como o dono decidiu |
| Limite da conta de IA durante a construção | Uma tarefa por vez, com parada limpa (AGENTES.md) |

## 13. Pronto de verdade

Uma tarefa só termina quando:

1. os testes dela passam e foram rodados, não presumidos;
2. a tela foi aberta e conferida em 1280 e 390 px, ou o app foi aberto de verdade;
3. nenhum texto, marca ou dado do Fuseco ou do Aprender IA aparece para o aluno;
4. não há segredo no código nem em log;
5. a situação foi atualizada em AGENTES.md e o commit enviado.
