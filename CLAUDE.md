# Fun Code

Curso para maiores de 18 anos criarem aplicativos e jogos com IA. Escreva em português.

## Antes de começar

- [docs/AGENTES.md](docs/AGENTES.md): fila de tarefas, o que cada agente pode mexer e a situação.
- [docs/PLANO.md](docs/PLANO.md): o que construir. Uma tarefa só termina pela seção 13.
- [docs/CONTEXTO.md](docs/CONTEXTO.md): pedidos, decisões e cuidados. Atualize ao descobrir algo que valha guardar.

## Regras que não mudam (PLANO, seção 2)

1. Aluno adulto: a compra pede confirmação de 18 anos.
2. IA só pelo CLI, com a conta do aluno, sem chave de API obrigatória. O Codey nunca lê, copia ou registra credenciais e nunca troca de conta sozinho.
3. O projeto do aluno fica no PC e no GitHub dele. A nuvem recebe nome do projeto, missão, passo, situação e o texto da tela remota. Nunca arquivos.
4. O servidor do Codey só escuta em `127.0.0.1`.
5. A esfera fica: com guia e sem guia usam a mesma tela.
6. Fuseco e Codey são produtos separados. Correção passa de um para o outro só quando o dono pedir.
7. Aprender IA é esqueleto: aproveitar código, nunca textos, cursos, marca ou visual.
8. A VPS não compila: o GitHub monta, a VPS baixa.
9. Imagens: kit da marca primeiro; o que faltar, Codex, em PNG sem fundo. Nada de ilustração em SVG.

## Repositório

- pnpm: `apps/portal`, `apps/ponte` e `packages/*`. `apps/codey` usa npm e fica fora do workspace. `apps/site` é a landing estática, no ar.
- Antes do push: `pnpm install` e `pnpm check`.
- O repositório é público: nenhum segredo no Git.
