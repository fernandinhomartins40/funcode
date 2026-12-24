// "Próximo passo", dito ou escrito de várias formas. O campo do projeto e a conversa com o Codey usam a mesma regra: quem
// responde é o app, com o que ele sabe da missão, sem gastar IA.
export const PROXIMO_PASSO = /^(?:(?:e )?(?:agora )?(?:qual|quais|me (?:diz|fala|mostra)(?: qual)?) (?:e |eh |sao )?(?:o |os |a )?(?:meu |minha )?(?:proxim[oa]s? (?:passos?|missao|etapa|tarefa))|(?:o |a )?(?:meu |minha )?proxim[oa] (?:passo|missao|etapa|tarefa)|(?:e )?(?:o )?que (?:(?:e que )?eu )?(?:faco|devo fazer|tenho (?:que|de) fazer|preciso fazer) agora|(?:e )?agora(?: o que (?:eu )?faco)?)$/;

export const pedeProximoPasso = (texto: string): boolean =>
  PROXIMO_PASSO.test(
    texto
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/^\s*codey\b/, "")
      .replace(/[.,!?;:…"“”]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/ por favor$/, ""),
  );
