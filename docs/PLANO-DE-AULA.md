# Plano de aula do Fun Code

Ementa completa e guia para dar o curso nas duas modalidades. Versão de 20/12/2026.

Cada semana tem um arquivo próprio em [`conteudo/semanas/`](../conteudo/semanas/), que é a fonte única: teoria, aula presencial minuto a minuto, roteiro dos seis vídeos, prática, desafio, exercícios com resposta e a lista de "pronto quando". Este documento junta tudo em uma visão só. Quando mudar uma aula, mude o arquivo da semana e depois o resumo aqui.

## 1. Identificação

| | |
|---|---|
| Curso | Fun Code: crie aplicativos e jogos com IA |
| Público | Maiores de 18 anos, em geral recém-saídos do ensino médio. Não precisa saber programar |
| Duração | 12 semanas |
| Presencial (híbrido) | 1 encontro de 3 h por semana em Palmital e região, mais os vídeos da semana para rever |
| Só online | 6 vídeos por semana (sem aula ao vivo), prática guiada e entregas pela plataforma |
| Ferramentas | Codey (app de Windows com a IA), GitHub, Supabase, Docker, uma VPS e um domínio |
| Certificado | Ao cumprir os critérios da seção 6 |

## 2. Objetivo

Ao final, o aluno cria sozinho, com a IA como parceira, um aplicativo ou jogo com login e banco de dados, protegido, publicado no próprio domínio, em um servidor dele, com publicação automática e testes. E sabe explicar o que fez, achar um erro e voltar uma versão quando algo quebra.

**O que muda em relação a "aprender a usar IA":** o aluno não sai só pedindo coisas. Ele lê o que a IA fez, confere, testa, encontra o erro e decide. Toda aula tem uma parte em que ele mexe no código com a mão antes de pedir de novo.

### Objetivos por etapa

| Etapa | Semanas | Ao terminar, o aluno |
|---|---|---|
| Começar e publicar | 1 a 3 | Faz um pedido claro, salva versões no GitHub, publica uma página com endereço próprio, lê uma mensagem de erro e conserta |
| Criar aplicativos | 4 a 6 | Monta telas com estado, liga login e banco no Supabase e protege os dados com regras testadas contra ataque |
| Criar jogos | 7 a 9 | Programa o laço de um jogo 2D, monta um mundo 3D leve e termina um jogo com começo, meio, fim e placar sem trapaça fácil |
| Servidor e publicação | 10 a 12 | Escreve uma API com testes, roda no Docker, coloca em uma VPS protegida com HTTPS e publica com `git push` |

## 3. Como cada aula funciona

**Regra fixa:** teoria curta e prática em toda aula. Nada de aula só de explicação.

**Presencial (3 h):**

1. Revisão (10 a 15 min): cada aluno mostra a entrega da semana anterior.
2. Teoria 1 com um objeto físico ou uma encenação (20 a 25 min): blocos, cartões, balcão, linha de montagem.
3. Prática 1 (30 a 40 min).
4. Teoria 2 no telão, quase sempre mostrando um erro de verdade (15 a 20 min).
5. Intervalo (15 min).
6. Prática 2 e 3 (60 a 75 min).
7. Fechamento ou verificação cruzada (10 a 15 min): um testa o trabalho do outro.

Toda aula traz **Leve pronto** (o que preparar antes), **Se a turma travar** (plano B) e **Só avance quando** (o critério para seguir). Não pule o "só avance quando": a semana seguinte depende dele.

**Online (6 vídeos por semana):**

| Vídeo | Formato | Duração | Para que serve |
|---|---|---|---|
| A | Você na câmera | 1 a 2 min | Por que esta semana importa, com uma história real |
| M1, M2, M3 | Motion, sem gravar (voz + animação) | 60 a 90 s cada | Uma ideia por vídeo, com imagem |
| T1, T2 | Gravação da tela do Codey | até 7 min cada | Fazer o projeto do zero, narrando as decisões |

Todo vídeo termina com um **Faça agora** com tempo marcado. O aluno online faz a mesma prática da semana que o presencial e entrega pela plataforma.

**Os roteiros** de cada vídeo estão nos arquivos das semanas, em tabelas: no motion, cena por cena com **Fala** e **Na tela**; na tela do Codey, passo a passo com **Mostre** e **Diga**. As regras de gravação ficam em [ROTEIROS.md](ROTEIROS.md).

## 4. Carga horária

| | Presencial | Só online |
|---|---|---|
| Aula | 12 × 3 h = 36 h | Cerca de 4 h de vídeo no total (cerca de 20 min por semana) |
| Prática guiada | Dentro da aula | 16 h 26 min somando os "Faça agora" |
| Prática da semana em casa | 2 a 3 h por semana | 2 a 3 h por semana |
| **Total estimado** | **cerca de 60 a 72 h** | **cerca de 44 a 56 h** |

| Semana | Etapa | Tema | Prática guiada nos vídeos |
|---|---|---|---:|
| 1 | Começar e publicar | Seu primeiro projeto salvo | 58 min |
| 2 | Começar e publicar | Do seu PC para a internet | 47 min |
| 3 | Começar e publicar | Pensar em passos e achar o erro | 70 min |
| 4 | Criar aplicativos | Telas que respondem | 75 min |
| 5 | Criar aplicativos | Apps que lembram | 80 min |
| 6 | Criar aplicativos | Dados protegidos | 70 min |
| 7 | Criar jogos | Primeiro jogo em 2D | 91 min |
| 8 | Criar jogos | Um mundo em 3D | 99 min |
| 9 | Criar jogos | Jogo completo | 94 min |
| 10 | Servidor e publicação | Seu próprio servidor, por dentro | 84 min |
| 11 | Servidor e publicação | Sua VPS | 99 min |
| 12 | Servidor e publicação | Deploy automático e apresentação | 119 min |

## 5. Ementa semana a semana

### Semana 1: Seu primeiro projeto salvo

**Projeto:** página sobre algo de que o aluno gosta  
**Entrega:** página funcionando no PC, com três versões salvas no GitHub  
**Roteiro completo:** [conteudo/semanas/01.md](../conteudo/semanas/01.md)

O aluno sai fazendo:

- Escreve um pedido com objetivo, público e critério de pronto.
- Lê o plano da IA antes de autorizar e recusa o que não pediu.
- Reconhece HTML, CSS e JavaScript em um projeto.
- Salva versões no GitHub e volta para uma delas.

### Semana 2: Do seu PC para a internet

**Projeto:** a mesma página, agora com endereço público  
**Entrega:** link aberto no celular de outra pessoa e uma segunda versão publicada  
**Roteiro completo:** [conteudo/semanas/02.md](../conteudo/semanas/02.md)

O aluno sai fazendo:

- Explica o que acontece entre digitar um endereço e ver a página.
- Separa o que roda no navegador do que roda no servidor.
- Publica, confere no celular e atualiza.
- Encontra o motivo de uma página que funciona no PC e falha no ar.

### Semana 3: Pensar em passos e achar o erro

**Projeto:** quiz com perguntas, pontos e resultado  
**Entrega:** quiz publicado, com cinco perguntas e três erros consertados pelo aluno  
**Roteiro completo:** [conteudo/semanas/03.md](../conteudo/semanas/03.md)

O aluno sai fazendo:

- Descreve um programa em passos antes de pedir.
- Lê condições, repetições, listas e funções.
- Usa a mensagem de erro para chegar ao arquivo e à linha.
- Conserta com método, sem pedir "conserta aí".

### Semana 4: Telas que respondem

**Projeto:** aplicativo de tarefas  
**Entrega:** app publicado, que cria, marca, filtra e apaga, com boa leitura no celular  
**Roteiro completo:** [conteudo/semanas/04.md](../conteudo/semanas/04.md)

O aluno sai fazendo:

- Desenha as telas antes de pedir código.
- Divide a tela em componentes.
- Entende o que é estado e por que a tela muda sozinha.
- Trata tela vazia, erro e texto longo.
- Ajusta o mesmo app para celular e computador.

### Semana 5: Apps que lembram

**Projeto:** o app de tarefas, agora com login e banco de dados  
**Entrega:** a mesma lista aberta no PC e no celular, com a conta do aluno  
**Roteiro completo:** [conteudo/semanas/05.md](../conteudo/semanas/05.md)

O aluno sai fazendo:

- Modela uma tabela com colunas, tipos e regras.
- Faz as quatro operações: criar, ler, mudar e apagar.
- Liga login por e-mail ao aplicativo.
- Segue um dado do botão até o banco e de volta.

### Semana 6: Dados protegidos

**Projeto:** o app de tarefas aprovado em um teste de ataque  
**Entrega:** relatório com cinco tentativas de invasão ao próprio app, todas barradas  
**Roteiro completo:** [conteudo/semanas/06.md](../conteudo/semanas/06.md)

O aluno sai fazendo:

- Escreve regras separadas para ler, criar, mudar e apagar.
- Testa o próprio app com duas contas, tentando burlar.
- Sabe qual chave pode aparecer e o que fazer se vazar.
- Faz uma cópia de segurança e restaura.

### Semana 7: Primeiro jogo em 2D

**Projeto:** nave que desvia de asteroides  
**Entrega:** jogo publicado, com pontos, dificuldade crescente e controle por toque  
**Roteiro completo:** [conteudo/semanas/07.md](../conteudo/semanas/07.md)

O aluno sai fazendo:

- Monta o laço do jogo: ler, mover, desenhar.
- Usa o tempo para a velocidade ser igual em qualquer computador.
- Detecta batida pela distância.
- Ajusta a dificuldade com números e teste.

### Semana 8: Um mundo em 3D

**Projeto:** ilha que dá para explorar  
**Entrega:** mundo publicado, com personagem, objetos, um portal e 30 quadros por segundo em um computador comum  
**Roteiro completo:** [conteudo/semanas/08.md](../conteudo/semanas/08.md)

O aluno sai fazendo:

- Posiciona objetos usando x, y e z.
- Monta cena, câmera, luz e malhas com Three.js.
- Move um personagem e limita onde ele pode andar.
- Mede o desempenho e corta o que pesa.

### Semana 9: Jogo completo

**Projeto:** o jogo da semana 7 ou o mundo da semana 8, agora inteiro  
**Entrega:** jogo publicado, com tela inicial, partida, fim, placar no Supabase e três pessoas de fora que jogaram e deram retorno  
**Roteiro completo:** [conteudo/semanas/09.md](../conteudo/semanas/09.md)

O aluno sai fazendo:

- Organiza o jogo em estados: menu, jogando, pausado e fim.
- Guarda o placar no Supabase sem deixar qualquer um escrever qualquer número.
- Faz um teste com quem nunca jogou, anota o que viu e conserta o que mais atrapalha.
- Publica uma versão que outra pessoa entende sem explicação.

### Semana 10: Seu próprio servidor, por dentro

**Projeto:** API de tarefas com banco PostgreSQL, rodando no seu PC dentro do Docker  
**Entrega:** `docker compose up` sobe a API e o banco; quatro testes automáticos passando; repositório sem nenhuma senha  
**Roteiro completo:** [conteudo/semanas/10.md](../conteudo/semanas/10.md)

O aluno sai fazendo:

- Explica o que é uma API e lê um pedido e uma resposta HTTP.
- Cria rotas que leem e gravam no PostgreSQL sem abrir brecha para injeção de SQL.
- Sobe API e banco com Docker Compose, com a senha fora do código.
- Escreve testes automáticos e roda com um comando.

### Semana 11: Sua VPS

**Projeto:** a API da semana 10 no ar, em um servidor seu, com domínio e cadeado  
**Entrega:** `https://seudominio` abre a API; entrar no servidor só por chave; firewall com três portas abertas; cópia do banco feita e restaurada  
**Roteiro completo:** [conteudo/semanas/11.md](../conteudo/semanas/11.md)

O aluno sai fazendo:

- Escolhe e contrata uma VPS do tamanho certo.
- Entra no servidor por chave SSH e desliga a entrada por senha sem se trancar para fora.
- Fecha as portas que não usa e entende por que o Docker pode furar o firewall.
- Aponta o domínio, coloca HTTPS automático e confere de fora.
- Faz cópia do banco todos os dias e testa a volta.

### Semana 12: Deploy automático e apresentação

**Projeto:** publicar com um `git push`, parar se o teste falhar, voltar versão em minutos, e mostrar tudo para a turma  
**Entrega:** workflow do GitHub Actions funcionando; um deploy quebrado de propósito que não foi ao ar; uma volta de versão feita; apresentação de 5 minutos com o projeto no domínio próprio  
**Roteiro completo:** [conteudo/semanas/12.md](../conteudo/semanas/12.md)

O aluno sai fazendo:

- Explica o caminho do `git push` até o sistema no ar.
- Monta um workflow que testa, constrói a imagem e publica na VPS.
- Faz o deploy parar sozinho quando um teste falha ou quando a nova versão não responde.
- Volta para a versão anterior em minutos, de dois jeitos.
- Apresenta o próprio projeto em público, com demonstração ao vivo.


## 6. Avaliação e certificado

**Entregas semanais (60%).** Cada semana tem uma lista de "pronto quando". A entrega vale de 0 a 5: 1 ponto por item cumprido, até 5. O aluno online envia o link e um vídeo curto ou prints pela plataforma; o presencial mostra na revisão da aula seguinte.

**Projeto final e apresentação (40%).** Na semana 12, cada aluno apresenta 5 minutos, ao vivo (presencial) ou gravado (online), seguindo o roteiro da semana 12. A ficha tem cinco itens, de 0 a 2 cada:

1. Está no ar, no domínio próprio.
2. Funciona na demonstração.
3. Dados protegidos: cada usuário vê só o que é seu.
4. Deploy automático, que para quando um teste falha.
5. O aluno explica com as próprias palavras o que fez.

**Projeto final:** um app ou jogo do aluno, que pode ser a evolução de qualquer projeto do curso, publicado no domínio próprio. Não precisa ser grande. Precisa funcionar, estar protegido e o aluno saber explicar.

**Certificado:**

- pelo menos 9 das 12 entregas semanais com nota 3 ou mais;
- projeto final no ar no domínio próprio, com ao menos uma volta de versão demonstrada;
- apresentação feita;
- presencial: 75% de presença (9 encontros). Quem faltar assiste aos vídeos da semana e entrega a prática.

## 7. Pré-requisitos e materiais

**Do aluno:**

- Saber usar computador, navegador e e-mail. Não precisa saber programar.
- Computador com Windows 10 ou 11, 8 GB de memória (o Docker da semana 10 pede isso) e internet. No presencial, o laboratório da faculdade cobre quem não tem.
- Celular para testar as páginas e os jogos.
- Conta de IA própria, compatível com o Codey (ver [PLANO.md](PLANO.md)).
- Contas grátis: GitHub e Supabase.

**Custos que o aluno pode ter fora da mensalidade** (avisar na matrícula):

| Item | A partir de | Quando | Obrigatório? |
|---|---|---|---|
| Domínio `.com.br` | cerca de R$ 40 por ano | Semana 11 | Para o certificado; no presencial pode usar o subdomínio da turma durante o curso |
| VPS | algo entre R$ 30 e R$ 60 por mês (conferir o preço do dia) | Semanas 11 e 12 | No presencial, a VPS de laboratório por dupla cobre a aula; para manter o projeto depois, cada um contrata a sua |
| Conta de IA | conforme o plano escolhido | Desde a semana 1 | Sim |

**Do instrutor (presencial):** telão, laboratório com o Codey instalado, Docker Desktop instalado e testado antes da semana 10, uma VPS de laboratório por dupla e subdomínios da turma antes da semana 11, convidados para os testes da semana 9 e para a apresentação da semana 12. O que levar em cada aula está no **Leve pronto** do arquivo da semana.

## 8. Calendário de preparação do instrutor

| Antes da | Prepare |
|---|---|
| Semana 1 | Codey instalado e testado no laboratório; turma criada na plataforma |
| Semana 5 | Projeto Supabase de exemplo |
| Semana 8 | Lista dos computadores mais fracos; modelos 3D leves com licença conferida |
| Semana 9 | Três pessoas de fora da turma para testar os jogos |
| Semana 10 | Docker Desktop com virtualização ligada em todos os computadores; imagens já baixadas |
| Semana 11 | VPS de laboratório por dupla, chaves dos alunos cadastradas, subdomínios apontados com um dia de antecedência |
| Semana 12 | Convidados, ficha de avaliação impressa e certificados |

## 9. Quadro dos 72 vídeos

12 aberturas com você na câmera, 36 motions e 24 gravações de tela. O roteiro de cada um está no arquivo da semana.

| Semana | Abertura (câmera) | Motion 1 | Motion 2 | Motion 3 | Tela 1 | Tela 2 |
|---|---|---|---|---|---|---|
| [1](../conteudo/semanas/01.md) | **S01-A** O que você vai construir em 12 semanas | **S01-M1** O que a IA faz e o que ela não faz | **S01-M2** Repositório: o ponto de salvamento | **S01-M3** Um pedido claro tem três partes | **S01-T1** Criar a conta no GitHub e conectar a IA no Codey | **S01-T2** Pedir a primeira página e salvar |
| [2](../conteudo/semanas/02.md) | **S02-A** Por que publicar cedo | **S02-M1** O que acontece quando alguém abre seu link | **S02-M2** Front-end e back-end em um restaurante | **S02-M3** Publicar de novo sem quebrar o que está no ar | **S02-T1** Apertar Publicar e abrir no celular | **S02-T2** Mudar a página e publicar a nova versão |
| [3](../conteudo/semanas/03.md) | **S03-A** O erro é uma pista, não uma bronca | **S03-M1** Se isso, faça aquilo | **S03-M2** Repetir sem copiar e colar | **S03-M3** Como ler uma mensagem de erro | **S03-T1** Montar um quiz com a IA, passo a passo | **S03-T2** Consertar três erros e voltar uma versão |
| [4](../conteudo/semanas/04.md) | **S04-A** Do desenho ao botão que funciona | **S04-M1** Componente: a peça que se repete | **S04-M2** Estado: o que a tela lembra agora | **S04-M3** A mesma tela no celular e no computador | **S04-T1** Criar o aplicativo de tarefas | **S04-T2** Ajustar a tela para o celular |
| [5](../conteudo/semanas/05.md) | **S05-A** Por que os dados somem quando a página fecha | **S05-M1** Tabela, linha e coluna | **S05-M2** Login: provar quem é você | **S05-M3** O caminho do botão até o banco | **S05-T1** Criar o projeto no Supabase e a primeira tabela | **S05-T2** Ligar login e dados ao aplicativo |
| [6](../conteudo/semanas/06.md) | **S06-A** O erro que expõe todo mundo | **S06-M1** Cada um só vê o que é seu | **S06-M2** Chave pública e chave secreta | **S06-M3** Cópia de segurança só vale testada | **S06-T1** Criar as regras de acesso e tentar burlar | **S06-T2** Passar o app pela lista de segurança |
| [7](../conteudo/semanas/07.md) | **S07-A** Um jogo é um laço que nunca para | **S07-M1** O laço do jogo: ler, mover, desenhar | **S07-M2** Colisão é medir distância | **S07-M3** Dificuldade que cresce aos poucos | **S07-T1** Criar a nave, os asteroides e a batida | **S07-T2** Colocar pontos, fases e som |
| [8](../conteudo/semanas/08.md) | **S08-A** Três eixos e uma câmera | **S08-M1** X, Y e Z sem susto | **S08-M2** Luz, sombra e material | **S08-M3** Por que o 3D pesa | **S08-T1** Criar a ilha e andar por ela | **S08-T2** Colocar personagem, portal e limites |
| [9](../conteudo/semanas/09.md) | **S09-A** O que separa um teste de um jogo | **S09-M1** Começo, meio e fim de uma partida | **S09-M2** Placar no banco, sem trapaça fácil | **S09-M3** Testar com quem nunca jogou | **S09-T1** Ligar o placar ao Supabase | **S09-T2** Corrigir o que os testes mostraram e publicar |
| [10](../conteudo/semanas/10.md) | **S10-A** Quando o plano grátis fica pequeno | **S10-M1** API: o balcão de pedidos do sistema | **S10-M2** Docker: a caixa que roda igual em todo lugar | **S10-M3** Teste automático: o fiscal que não dorme | **S10-T1** Subir API e PostgreSQL no seu PC | **S10-T2** Escrever os primeiros testes com a IA |
| [11](../conteudo/semanas/11.md) | **S11-A** Alugar um computador que fica ligado | **S11-M1** O que é uma VPS e quanto escolher | **S11-M2** DNS: do nome ao endereço | **S11-M3** HTTPS: o cadeado do navegador | **S11-T1** Contratar, entrar por chave e fechar portas | **S11-T2** Colocar o sistema no ar com domínio e HTTPS |
| [12](../conteudo/semanas/12.md) | **S12-A** Do seu teclado para o ar, sem medo | **S12-M1** O caminho do push até o ar | **S12-M2** Testou, falhou, parou | **S12-M3** Voltar à versão anterior em minutos | **S12-T1** Montar o GitHub Actions e fazer um deploy | **S12-T2** Quebrar de propósito, voltar e preparar a apresentação |

## 10. Depois do curso

- **Plataforma:** 1 ano de acesso aos vídeos e aos exercícios.
- **Módulos extras (pagos à parte):** aplicativo nativo para Android e iPhone, e IA dentro do aplicativo.
- **Próximo passo sugerido:** evoluir o projeto final com um usuário real (um comércio da cidade, um grupo, a própria faculdade).
