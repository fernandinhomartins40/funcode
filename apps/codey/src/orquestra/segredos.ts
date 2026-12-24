// A barreira de segredos do portão: procura chave, senha e arquivo de credencial no que vai para uma versão ou para o
// GitHub. Recebe bytes, não caminhos do disco: quem chama confere exatamente o conteúdo que o Git vai levar.
//
// Limites conhecidos: segredo escrito em pedaços, em outra codificação, dentro de imagem ou de arquivo compactado, e senha
// comum sem nada em volta que diga que é senha não são reconhecidos.
import type { Achado } from "../versoes/tipos.js";

const EXEMPLO_DE_ENV = /^\.env\.(example|exemplo|sample)$/i;
const ARQUIVO_DE_SEGREDO =
  /^(\.env.*|.*\.env|\.dev\.vars.*|\.npmrc|[._]netrc|\.pgpass|\.git-credentials|\.htpasswd|id_(rsa|dsa|ecdsa|ed25519)(_sk)?|.*\.(pem|key|pfx|p12|ppk|jks|keystore|kdbx)|client_secret.*\.json|service[-_]?account.*\.json|credentials(\.json)?|(secrets?|segredos?|senhas?)\.(json|txt|md|csv|ya?ml|toml))$/i;
const PASTA_DE_SEGREDO = /^(\.ssh|\.aws|\.gnupg|\.azure)$/i;

/** Nome de arquivo (ou pasta no caminho) que guarda credencial: nunca entra numa versão. */
export function nomeDeSegredo(caminho: string): boolean {
  const partes = caminho.split("/");
  const nome = partes.pop()!;
  return partes.some((p) => PASTA_DE_SEGREDO.test(p)) || (ARQUIVO_DE_SEGREDO.test(nome) && !EXEMPLO_DE_ENV.test(nome));
}

interface Regra {
  tipo: string;
  re: RegExp;
  /** O grupo com o segredo; sem ele, o achado inteiro. */
  grupo?: number;
  vale?: (valor: string, achado: RegExpExecArray) => boolean;
  /** Reconhecido pelo jeito, não pelo formato: o aluno pode dizer na própria linha que não é segredo. */
  palpite?: true;
}
const temNumero = (v: string) => /\d/.test(v);
/** Chave aleatória mistura números e maiúsculas; nome de classe CSS como "sk-folding-cube" não. */
const aleatorio = (v: string) => temNumero(v) && /[A-Z]|\d.*\d/.test(v);
const DE_EXEMPLO = /^(.)\1*$|^<.*>$|^\$|^%.*%$|^\{\{|process\.env|import\.meta|\.\.\.|\*\*\*|x{4,}|exempl|example|placeholder|troque|changeme|your[-_]|^sua?[-_]|^minha?[-_]?(senha|chave)|^(password|senha|passwd|secret|token|undefined|null|true|false|required|current-password|new-password)$|coloque|digite|aqui/i;

/** Papel "anon" do Supabase é público de propósito: vai na página. Qualquer outro passe assinado é segredo. */
function passeSecreto(valor: string): boolean {
  try {
    return JSON.parse(Buffer.from(valor.split(".")[1]!, "base64url").toString("utf8")).role !== "anon";
  } catch {
    return false;
  }
}

const REGRAS: Regra[] = [
  { tipo: "chave privada", re: /-----BEGIN (?:[A-Z0-9]+ ){0,3}PRIVATE KEY(?: BLOCK)?-----/g },
  { tipo: "chave da Anthropic", re: /\bsk-ant-[A-Za-z0-9_-]{16,}/g },
  { tipo: "chave da OpenAI", re: /\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{24,}/g, vale: aleatorio },
  { tipo: "chave do Google", re: /\bAIza[A-Za-z0-9_-]{35}/g },
  { tipo: "senha de app do Google", re: /\bGOCSPX-[A-Za-z0-9_-]{20,}/g },
  { tipo: "passe do Google", re: /\bya29\.[A-Za-z0-9_-]{20,}/g },
  { tipo: "passe do GitHub", re: /\b(?:gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{30,})/g },
  { tipo: "passe do GitLab", re: /\bglpat-[A-Za-z0-9_-]{20,}/g },
  { tipo: "passe da Cloudflare", re: /\bcf(?:ut|at|k|oat)_[A-Za-z0-9_-]{30,}/g },
  { tipo: "passe do npm", re: /\bnpm_[A-Za-z0-9]{36}/g },
  { tipo: "chave secreta do Supabase", re: /\b(?:sbp_[a-f0-9]{40}|sb_secret_[A-Za-z0-9_-]{16,})/g },
  { tipo: "chave de pagamento", re: /\b(?:[sr]k_(?:live|test)_|whsec_)[A-Za-z0-9]{16,}|\$aact_[A-Za-z0-9_:+/=-]{20,}|\bAPP_USR-[A-Za-z0-9-]{30,}/g },
  { tipo: "passe do Slack", re: /\bxox[abeprs]-[A-Za-z0-9-]{16,}/g },
  { tipo: "chave da Amazon", re: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g },
  { tipo: "chave do SendGrid", re: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/g },
  { tipo: "passe do Hugging Face", re: /\bhf_[A-Za-z0-9]{30,}/g },
  { tipo: "chave de robô do Telegram", re: /\b\d{8,10}:AA[A-Za-z0-9_-]{32,}/g },
  { tipo: "chave do Codey", re: /\bfcd_[A-Za-z0-9_-]{30,}/g },
  { tipo: "passe assinado", re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, vale: passeSecreto },
  { tipo: "endereço com senha", re: /\b[a-z][a-z0-9+.-]{1,15}:\/\/[^\s/:@"'`<>]{0,80}:([^\s/@"'`<>]{3,200})@[A-Za-z0-9]/gi, grupo: 1, vale: (v) => !DE_EXEMPLO.test(v) && !/^\[/.test(v), palpite: true },
  {
    // apiKey: "...", const token = '...', "client_secret": "..."
    tipo: "chave ou passe",
    re: /(?:api[_-]?key|secret|token|private[_-]?key|access[_-]?key|chave[_-]?(?:secreta|privada|api|da[_-]?api))[\w-]{0,30}["'`]?\s{0,5}[:=]\s{0,5}["'`]([^\s"'`]{16,300})["'`]/gi,
    grupo: 1, vale: (v) => aleatorio(v) && !DE_EXEMPLO.test(v) && !/^(https?:|\/|\.|#)/.test(v), palpite: true,
  },
  {
    // senha: "gato123", password = "..."
    tipo: "senha",
    re: /(?:senha|password|passwd|\bpwd|\bpass)[\w-]{0,30}["'`]?\s{0,5}[:=]\s{0,5}["'`]([^\s"'`]{6,200})["'`]/gi,
    grupo: 1, vale: (v) => /[\d!@#$%&*?+]/.test(v) && !DE_EXEMPLO.test(v) && !/^(https?:|\/|\.|#[\w-]+$)/.test(v), palpite: true,
  },
  // const senha = "abobora": só letras, mas é uma variável com esse nome.
  { tipo: "senha", re: /\b(?:const|let|var)\s+(?:senha|password|minhaSenha|senhaDoBanco|dbPassword)\s*=\s*["'`]([^\s"'`]{6,200})["'`]/gi, grupo: 1, vale: (v) => !DE_EXEMPLO.test(v), palpite: true },
  {
    // SENHA_DO_BANCO=abc123, num arquivo de configuração ou num script
    tipo: "chave ou senha",
    re: /^[ \t]*(?:export[ \t]+|set[ \t]+|\$env:)?[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASS|SENHA|CHAVE)[A-Z0-9_]*[ \t]*=[ \t]*["']?([^\s"'#(){}]{8,300})["']?[ \t]*$/gm,
    grupo: 1, vale: (v) => temNumero(v) && !DE_EXEMPLO.test(v) && !/^(https?:|\/|\.)/.test(v), palpite: true,
  },
];

/** Escrito na mesma linha, libera só o que foi achado pelo jeito. Chave de formato conhecido nunca passa. */
export const LIBERA_LINHA = "codey: nao e segredo";
const liberada = (linha: string) => linha.toLowerCase().includes(LIBERA_LINHA);

/** O começo do segredo, o bastante para reconhecer e pouco para usar. */
export function mascarar(valor: string): string {
  const mostra = valor.startsWith("-----BEGIN") ? 0 : valor.length >= 20 ? 4 : valor.length >= 10 ? 2 : 0;
  return mostra ? `${valor.slice(0, mostra)}••••••` : "••••••";
}

const JANELA = 1024 * 1024;
/** Cabe a maior linha com segredo que se procura: o que fica na emenda de duas janelas aparece inteiro em uma delas. */
const EMENDA = 8 * 1024;
const MAXIMO_POR_ARQUIVO = 20;

/** O PowerShell grava em UTF-16, com um byte zero entre as letras; tirá-los deixa o texto legível para as regras. */
function legivel(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.toString("utf16le");
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return Buffer.from(bytes.subarray(0, bytes.length & ~1)).swap16().toString("utf16le");
  if (!bytes.includes(0)) return bytes.toString("utf8");
  return bytes.toString("latin1").replaceAll("\0", "");
}

/** Procura em um texto. Arquivo grande é lido aos pedaços, soltando a vez para o resto do Codey entre eles. */
export async function procurarSegredos(arquivo: string, bytes: Buffer): Promise<Achado[]> {
  const texto = legivel(bytes);
  // Imagem, som e fonte: só o que tem formato próprio. Os palpites por jeito não fazem sentido em bytes soltos.
  const binario = bytes.includes(0) && !(bytes[0] === 0xff && bytes[1] === 0xfe) && !(bytes[0] === 0xfe && bytes[1] === 0xff) && !/^[\x09-\x7e\x80-\xff]*$/.test(texto.slice(0, 4000));
  const achados = new Map<string, Achado>();
  let linhasAntes = 0;
  for (let i = 0; i < texto.length || i === 0; i += JANELA) {
    const pedaco = texto.slice(i, i + JANELA + EMENDA);
    for (const r of REGRAS) {
      if (binario && r.palpite) continue;
      r.re.lastIndex = 0;
      for (let m = r.re.exec(pedaco); m; m = r.re.exec(pedaco)) {
        const valor = r.grupo ? m[r.grupo]! : m[0];
        if (r.vale && !r.vale(valor, m)) continue;
        const onde = m.index + m[0].length - m[0].trimStart().length;
        const inicio = pedaco.lastIndexOf("\n", onde) + 1;
        const fim = pedaco.indexOf("\n", onde);
        if (r.palpite && liberada(pedaco.slice(inicio, fim < 0 ? undefined : fim))) continue;
        const linha = linhasAntes + pedaco.slice(0, onde).split("\n").length;
        const chave = `${linha}`;
        if (!achados.has(chave)) achados.set(chave, { arquivo, linha, tipo: r.tipo, amostra: mascarar(valor) });
        if (achados.size >= MAXIMO_POR_ARQUIVO) return [...achados.values()].sort((a, b) => a.linha - b.linha);
      }
    }
    if (texto.length <= JANELA) break;
    linhasAntes += texto.slice(i, i + JANELA).split("\n").length - 1;
    await new Promise((r) => setImmediate(r));
  }
  return [...achados.values()].sort((a, b) => a.linha - b.linha);
}
