// Chaves de configuração lidas a cada pedido. Fora daqui, nada decide se o cadastro ou o e-mail estão ligados.

/** Cadastro pela própria pessoa. Fechado até alguém escrever exatamente "sim". O admin cria contas sempre. */
export const cadastroAberto = (): boolean => process.env.CADASTRO_ABERTO === "sim";

/** A mesma condição de `enviarEmail`: sem isto nada sai, e a tela não pode prometer e-mail. */
export const emailLigado = (): boolean => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
