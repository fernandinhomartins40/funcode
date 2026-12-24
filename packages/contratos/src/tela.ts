// Entre a tela do aluno (navegador) e o servidor da ponte. Não muda a lista fechada do Codey: a tela só embrulha
// uma mensagem dela, dizendo para qual dos aparelhos do próprio aluno vai.
import { z } from "zod";
import { ler, mensagemDaNuvem, mensagemDoCodey, VERSAO_PONTE, type Leitura } from "./ponte.js";

const cabecalho = { versao: z.literal(VERSAO_PONTE) };
const idAparelho = z.string().regex(/^[a-z0-9-]{8,40}$/);
/** Número que a tela escolhe para reconhecer a resposta do próprio envio. */
const envio = z.int().min(0).max(Number.MAX_SAFE_INTEGER);

/** Nome do subprotocolo do WebSocket da tela. O bilhete vai em um segundo item, `bilhete.<valor>`. */
export const PROTOCOLO_TELA = "funcode.v1";

// --- Tela → ponte ----------------------------------------------------------------------------------
export const mensagemDaTela = z.strictObject({
  ...cabecalho,
  tipo: z.literal("comando"),
  envio,
  /** Escolhe entre os aparelhos do aluno desta conexão. De outro aluno, é como se não existisse. */
  aparelho: idAparelho,
  mensagem: mensagemDaNuvem,
});

// --- Ponte → tela ----------------------------------------------------------------------------------
const aparelho = z.strictObject({
  id: idAparelho,
  nome: z.string(),
  ligado: z.boolean(),
  ultimoContato: z.iso.datetime().nullable(),
  /** A última que chegou. Com o aparelho desligado ainda aparece por alguns minutos, e depois some. */
  situacao: mensagemDoCodey.options[0].nullable(),
  /** Pedido de permissão ainda sem resposta. */
  pedido: mensagemDoCodey.options[2].nullable(),
});
export const mensagemParaTela = z.discriminatedUnion("tipo", [
  /** Chega ao conectar e a cada mudança. Vem sempre a lista inteira. */
  z.strictObject({ ...cabecalho, tipo: z.literal("aparelhos"), aparelhos: z.array(aparelho) }),
  z.strictObject({ ...cabecalho, tipo: z.literal("do-aparelho"), aparelho: idAparelho, mensagem: mensagemDoCodey }),
  /** Saiu para o computador. Não quer dizer que o Codey já obedeceu. */
  z.strictObject({ ...cabecalho, tipo: z.literal("enviado"), envio }),
  z.strictObject({
    ...cabecalho,
    tipo: z.literal("recusado"),
    /** Nulo quando a mensagem nem deu para ler. */
    envio: envio.nullable(),
    motivo: z.enum(["mensagem-invalida", "aparelho-desligado", "devagar", "tente-de-novo"]),
  }),
]);

export type MensagemDaTela = z.infer<typeof mensagemDaTela>;
export type MensagemParaTela = z.infer<typeof mensagemParaTela>;

/** Uso no servidor da ponte: lê o que a tela mandou. */
export const lerDaTela = (bruto: string | Uint8Array): Leitura<MensagemDaTela> => ler(mensagemDaTela, bruto);
