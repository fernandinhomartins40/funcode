// Lista FECHADA de mensagens entre o Codey e a nuvem (PLANO, seção 6).
// Mensagem nova aqui muda a segurança de todos os alunos: só entra com decisão registrada no plano.
// Nenhuma mensagem diz quem é o aluno ou o aparelho: isso vem da conexão autenticada.
import { z } from "zod";
import { contador, idMissao, linha, MAXIMO_PASSOS, semIgnoraveis, semInvisiveis, texto, versao } from "./comum.js";

export const VERSAO_PONTE = 1;
/** Tamanho do texto bruto, em bytes, conferido antes do JSON.parse. Vale nos dois sentidos. */
export const MAXIMO_BYTES_MENSAGEM = 16 * 1024;
export const MAXIMO_FALA = 2000;
export const MAXIMO_RESUMO_PEDIDO = 300;

const cabecalho = { versao: z.literal(VERSAO_PONTE) };

// --- O que não pode subir para a nuvem -------------------------------------------------------------
// Rede de proteção, não prova: bloco de código e caminho absoluto dão para reconhecer; código solto no
// meio da frase, não. Quem monta a mensagem continua obrigado a mandar só o texto da conversa.
const TEM_BLOCO = /```|~~~/;
// Aberto em uma linha, o bloco só fecha no começo de outra, como no Markdown. Sem fim, vai até o final do texto.
// O teto de 20 marcas evita lentidão com uma sequência enorme delas.
const BLOCOS = /(`{3,20}|~{3,20})(?:[^\n]*?\1[`~]*|[\s\S]*?(?:\n[ \t>]*\1[`~]*|$))/g;

const UNIDADE = "(?<![A-Za-z])[A-Za-z]:[\\\\/]";
const INICIO_DE_CAMINHO = [
  UNIDADE,
  "(?<!\\\\)\\\\{2,}(?=[^\\\\\\s])", // \\servidor
  "\\\\Users\\\\",
  "%\\w+%[\\\\/]",
  "\\$(?:HOME|\\{HOME\\}|env:\\w+)[\\\\/]",
  "file:\\/\\/",
  "(?<![\\p{L}\\p{N}_.~/])(?:~[\\\\/]|\\/(?:home|users|mnt|root|tmp|var|etc|opt|[a-z])\\/)",
].join("|");
// O endereço da internet entra no grupo 1 para ser pulado: "/home/" dentro dele não é pasta do PC.
// O caminho vai até a aspa ou o fim da linha: nome de pasta do Windows tem espaço e apóstrofo (D'Ávila).
const ENDERECO_OU_CAMINHO = new RegExp(
  `(https?:\\/\\/(?:(?!${UNIDADE})[^\\s\\\\"'\`<>|])*)|(?:${INICIO_DE_CAMINHO})(?:[^\\r\\n"'\`<>|]|'(?=\\p{L}))*`,
  "giu",
);

const semCodigoNemCaminho = (t: string): string =>
  t
    .replace(BLOCOS, "[código no PC]")
    .replace(ENDERECO_OU_CAMINHO, (_, endereco?: string) => endereco ?? "[caminho no PC]");
const proibidoNaNuvem = (t: string): boolean =>
  [t, semIgnoraveis(t)].some((v) => TEM_BLOCO.test(v) || semCodigoNemCaminho(v) !== v);

const textoParaCima = (maximo: number) =>
  texto(maximo).refine((t) => !proibidoNaNuvem(t), "Bloco de código ou caminho do computador não sai do PC");

/** Prepara um texto da conversa para `fala` ou `pedido`. Pode voltar vazio: aí não há o que mandar. */
export function limparParaNuvem(original: string, maximo: number = MAXIMO_FALA): string {
  let limpo = semCodigoNemCaminho(semInvisiveis(original));
  if (proibidoNaNuvem(limpo)) limpo = semCodigoNemCaminho(semIgnoraveis(limpo));
  limpo = limpo
    .slice(0, maximo)
    .replace(/[\uD800-\uDBFF]$/, "")
    .trim();
  return semIgnoraveis(limpo).trim() ? limpo : "";
}

/** Só o nome. Barra, dois-pontos e afins são recusados para uma pasta não passar por nome. */
export const nomeProjeto = linha(80).regex(/^(?!\.+$)[^\\/:*?"<>|]*$/, "Use só o nome do projeto, sem caminho");

/** Passo contado a partir de 1. */
const lugarNaMissao = z.strictObject({ id: idMissao, versao, passo: contador(MAXIMO_PASSOS) });

// --- Codey → nuvem ---------------------------------------------------------------------------------
export const mensagemDoCodey = z.discriminatedUnion("tipo", [
  z.strictObject({
    ...cabecalho,
    tipo: z.literal("situacao"),
    projeto: nomeProjeto.nullable(),
    missao: lugarNaMissao.nullable(),
    /** Lista fechada, em vez de texto livre, para não levar comando nem arquivo. */
    ia: z.enum(["pronta", "trabalhando", "esperando-permissao", "pausada", "erro"]),
  }),
  z.strictObject({
    ...cabecalho,
    tipo: z.literal("fala"),
    autor: z.enum(["aluno", "ia"]),
    texto: textoParaCima(MAXIMO_FALA),
  }),
  z.strictObject({
    ...cabecalho,
    tipo: z.literal("pedido"),
    pedido: z.uuid(),
    acao: z.enum(["mudar-arquivo", "rodar-comando", "outra"]),
    resumo: textoParaCima(MAXIMO_RESUMO_PEDIDO),
  }),
  z.strictObject({
    ...cabecalho,
    tipo: z.literal("passo-feito"),
    projeto: nomeProjeto,
    missao: lugarNaMissao,
    comGuia: z.boolean(),
    /** Hora em que foi feito, em UTC: pode chegar depois, quando a internet voltar. */
    feitoEm: z.iso.datetime().max(30),
  }),
]);

// --- Nuvem → Codey ---------------------------------------------------------------------------------
export const mensagemDaNuvem = z.discriminatedUnion("tipo", [
  z.strictObject({
    ...cabecalho,
    tipo: z.literal("responder-pedido"),
    pedido: z.uuid(),
    /** Não existe "permitir sempre" de longe. */
    resposta: z.enum(["permitir", "negar"]),
  }),
  z.strictObject({
    ...cabecalho,
    tipo: z.literal("mandar-mensagem"),
    /** O projeto que a pessoa estava vendo. O Codey recusa se não for o aberto no PC. */
    projeto: nomeProjeto,
    /** "/" e "!" no começo são comandos do CLI (trocar conta, mudar modelo, rodar no terminal). */
    texto: texto(MAXIMO_FALA).refine((t) => !/^\s*[/!]/.test(semIgnoraveis(t)), "Comando do CLI não pode vir de longe"),
  }),
  z.strictObject({ ...cabecalho, tipo: z.literal("parar"), projeto: nomeProjeto }),
  z.strictObject({
    ...cabecalho,
    tipo: z.literal("abrir-missao"),
    missao: z.strictObject({ id: idMissao, versao }),
  }),
]);

export type MensagemDoCodey = z.infer<typeof mensagemDoCodey>;
export type MensagemDaNuvem = z.infer<typeof mensagemDaNuvem>;

// --- Leitura do texto bruto ------------------------------------------------------------------------
/** O motivo nunca traz pedaço da mensagem, para poder ir ao log. */
export type MotivoRecusa = "grande-demais" | "json-invalido" | "versao-desconhecida" | "mensagem-invalida";
export type Leitura<T> = { ok: true; mensagem: T } | { ok: false; motivo: MotivoRecusa };

/** Uso interno dos contratos: quem recebe mensagem chama uma das funções `lerDo...` ou `lerDa...`. */
export function ler<T>(esquema: z.ZodType<T>, bruto: string | Uint8Array): Leitura<T> {
  // Em UTF-8 nunca há menos bytes que unidades UTF-16: um texto enorme cai aqui sem ser copiado.
  if (bruto.length > MAXIMO_BYTES_MENSAGEM) return { ok: false, motivo: "grande-demais" };
  if (typeof bruto === "string" && new TextEncoder().encode(bruto).length > MAXIMO_BYTES_MENSAGEM) {
    return { ok: false, motivo: "grande-demais" };
  }
  let dados: unknown;
  try {
    dados = JSON.parse(typeof bruto === "string" ? bruto : new TextDecoder("utf-8", { fatal: true }).decode(bruto));
  } catch {
    return { ok: false, motivo: "json-invalido" };
  }
  if (typeof dados === "object" && dados !== null && "versao" in dados && dados.versao !== VERSAO_PONTE) {
    return { ok: false, motivo: "versao-desconhecida" };
  }
  const lida = esquema.safeParse(dados);
  return lida.success ? { ok: true, mensagem: lida.data } : { ok: false, motivo: "mensagem-invalida" };
}

/** Uso no servidor da ponte: lê o que o Codey mandou. */
export const lerDoCodey = (bruto: string | Uint8Array): Leitura<MensagemDoCodey> => ler(mensagemDoCodey, bruto);

/** Uso no Codey: lê o que a nuvem mandou. */
export const lerDaNuvem = (bruto: string | Uint8Array): Leitura<MensagemDaNuvem> => ler(mensagemDaNuvem, bruto);
