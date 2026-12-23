// "Me explica" do cartão Permitir/Negar: o que o pedido faz e o risco, em linguagem simples. Tudo decidido aqui no PC,
// sem IA e sem internet. Só descreve: nunca aprova nem nega. Na dúvida, o risco sobe: chamar de baixo o que não é seria
// pior que pedir atenção à toa.

export type Risco = "baixo" | "atencao" | "alto";
export interface Explicacao {
  /** O que o pedido faz, uma frase por ação. */
  oQue: string[];
  risco: Risco;
  /** O que conferir antes de permitir. */
  conferir: string[];
}

export const NOME_RISCO: Record<Risco, string> = { baixo: "Risco baixo", atencao: "Atenção", alto: "Risco alto" };
/** A partir deste tamanho o texto do pedido pode ter sido cortado (ver resumoDoPedido). */
export const PEDIDO_CORTADO = 4000;
/** Começo da marca que o resumo ganha quando o pedido não coube inteiro. */
export const MARCA_CORTE = "\n[PEDIDO CORTADO";

const PESO: Record<Risco, number> = { baixo: 0, atencao: 1, alto: 2 };
type Parte = { oQue: string; risco: Risco; conferir?: string };
const parte = (oQue: string, risco: Risco, conferir?: string): Parte => ({ oQue, risco, conferir });

// O ":" e o "@" antes do nome pegam "git show HEAD:.env" e "curl -d @.env".
const SEGREDO = /(^|[\\/\s"'=:@,(])(\.env(?!\.(example|exemplo)\b)[^\\/\s"']*|\.ssh|\.aws|\.npmrc|\.pypirc|\.netrc|\.git-credentials|\.git[\\/]config|\.credentials\.json|auth\.json|id_(rsa|ed25519|ecdsa)|[^\\/\s"']+\.(pem|key|pfx|p12))([\\/\s"',;)]|$)/i;
/** Gravar aqui muda as regras da IA ou vira comando que roda sozinho: hooks, configurações dos agentes e do editor, fluxos do GitHub. */
const MUDA_PERMISSAO = /(^|[\\/\s"'=:>,(])(\.git|\.claude|\.codex|\.codey|\.gemini|\.antigravity|\.agents|\.husky|\.vscode|\.github)[. ]*([\\/\s"',;)]|$)|(^|[\\/\s"'=:>,(])((CLAUDE|AGENTS|GEMINI)\.md|\.mcp\.json)[. ]*(["',;)]|\s|$)/i;
/** Invisíveis e que invertem a ordem do texto: o que se lê na tela não é o que roda. */
const INVISIVEL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/;

/** Apagam ou escondem outro comando: contam em qualquer lugar da linha, não só no começo. */
const APAGA =
  /(^|[\s;|&(){}\[\],=\\/])(rm|rmdir|rd|del|erase|ri|unlink|shred|rimraf|remove-item|clear-content|clear-item|format-volume)(\.exe|\.cmd)?(?=$|[\s;|&(){}\[\],])|::delete\b|\.delete\(|\b(rmsync|unlinksync|rmdirsync|rmtree|os\.remove|fs\.rm|fs\.unlink)\b/i;
const ESCONDE =
  /(^|[\s;|&(){}\[\],=\\/])(iex|invoke-expression|invoke-command|icm|mshta|rundll32|regsvr32|wmic|certutil|bitsadmin|cscript|wscript)(\.exe)?(?=$|[\s;|&(){}\[\],])|\[[\w.]+\]::|\b(child_process|subprocess|os\.system|downloadstring|frombase64string)\b|-encodedcommand\b/i;
/** Programas que só mostram ou procuram texto: a palavra perigosa entre aspas é texto, não comando. */
const SO_TEXTO = /^(git\s+(commit|log|show|diff|grep|add|status)|echo|write-output|write-host|grep|rg|findstr|select-string)\b/i;
const SO_LE = /^(git\s+(commit|log|show|diff|add|status)|ls|dir|cat|type|head|tail|grep|rg|findstr|wc|tree|cd|pwd|get-content|get-childitem|set-location|select-string)\b/i;
const BAIXA = /^(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod|start-bitstransfer)$/;
const INTERPRETA = /^(sh|bash|zsh|cmd|powershell|pwsh|iex|invoke-expression|node|python|python3|py|deno|bun|tsx|ts-node|start|start-process|source|\.)$/;

/** O caminho sai da pasta do projeto? Sem saber a pasta, qualquer caminho absoluto conta como fora. */
export function foraDoProjeto(caminho: string, pasta?: string): boolean {
  const c = caminho.replace(/^["']|["']$/g, "").replace(/\\/g, "/");
  if (/(^|\/)\.\.(\/|$)/.test(c)) return true;
  if (/^(~|\$|%[A-Z_]+%)/i.test(c)) return true; // variável: não dá para saber onde cai
  if (!/^([A-Za-z]:|\/)/.test(c)) return false;
  const base = pasta?.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  return !base || !(c.toLowerCase() === base || c.toLowerCase().startsWith(`${base}/`));
}

/**
 * Separa o comando nos pontos em que o terminal começa outro, sem cortar dentro de aspas.
 * O bash usa a barra para escapar aspas; o PowerShell e o cmd, não. `barra` escolhe a leitura; explicarComando usa as duas.
 */
export function partirComando(comando: string, barra = false): { partes: string[]; opaco: boolean; grava: boolean; encadeia: string[] } {
  const partes: string[] = [];
  const encadeia: string[] = [];
  let atual = "";
  let aspas = "";
  let opaco = false;
  let grava = false;
  for (let i = 0; i < comando.length; i++) {
    const c = comando[i];
    if (barra && c === "\\" && aspas !== "'") {
      atual += c + (comando[++i] ?? "");
      continue;
    }
    if (!aspas && c === "$" && comando[i + 1] === "'") opaco = true; // $'...' do bash esconde letras em código
    // Dentro de aspas duplas, $( ) e crase ainda rodam.
    if (aspas !== "'" && (c === "`" || (c === "$" && comando[i + 1] === "("))) opaco = true;
    if (aspas) {
      if (c === aspas) aspas = "";
      atual += c;
      continue;
    }
    if (c === '"' || c === "'") {
      aspas = c;
      atual += c;
      continue;
    }
    if (c === "<" && comando[i + 1] === "(") opaco = true;
    // ">&1" e "2>&1" só juntam as saídas, não gravam arquivo.
    if (c === ">") {
      if (comando[i + 1] === "&") {
        i += 2;
        continue;
      }
      grava = true;
    }
    if (c === "\n" || c === "\r" || c === ";" || c === "|" || c === "&") {
      const par = comando[i + 1] === c ? c + c : c;
      if (par.length === 2) i++;
      if (atual.trim()) partes.push(atual.trim()), encadeia.push(par);
      atual = "";
      continue;
    }
    atual += c;
  }
  if (atual.trim()) partes.push(atual.trim());
  return { partes, opaco: opaco || aspas !== "", grava, encadeia };
}

/** Aspas no meio da palavra (r"m") somem, como no terminal. */
const palavras = (s: string) => (s.match(/("[^"]*"|'[^']*'|[^\s"'])+|\S+/g) ?? []).map((p) => p.replace(/["']/g, ""));
const semAspas = (s: string) => s.replace(/["'`^]/g, "");
const foraDasAspas = (s: string) => s.replace(/"[^"]*"|'[^']*'/g, '""');
/** Os caminhos que podem estar num argumento: "--output=C:\x" e ">C:\x" também contam. */
const caminhosDe = (arg: string) => (/^\/[a-z]$/i.test(arg) || /^https?:/i.test(arg) ? [] : arg.split(/[=>,]/).filter((c) => c && !/^https?:/i.test(c)));
const programa = (p: string) => (p.split(/[\\/]/).pop() ?? "").toLowerCase().replace(/\.(exe|cmd|bat|ps1)$/, "");
const tem = (args: string[], re: RegExp) => args.some((a) => re.test(a));

const GIT_RODA = /hookspath|pager|editor|alias|sshcommand|fsmonitor|external|textconv|helper|filter|!/i;

function git(args: string[]): Parte {
  // "git -c chave=valor" e "git -C pasta" mudam como ou onde o git roda; o que vem depois continua valendo.
  if (args[0]?.startsWith("-")) {
    let n = 0;
    while (args[n]?.startsWith("-")) n += /^(-c|-C|--git-dir|--work-tree|--namespace|--exec-path|--config-env)$/.test(args[n]) ? 2 : 1;
    if (GIT_RODA.test(args.slice(0, n).join(" "))) return parte("Roda o Git com uma opção que chama outro programa", "alto", "Pergunte à IA para que serve essa opção.");
    const resto = git(args.slice(n));
    return resto.risco === "alto" ? resto : parte("Roda o Git com opções que mudam como ele se comporta", "atencao", "Pergunte à IA para que servem essas opções.");
  }
  const [sub = "", ...resto] = args;
  const s = sub.toLowerCase();
  // O git aceita opção curta junta (-fu) e longa abreviada (--forc, --har). No push, "+ramo" força e ":ramo" apaga.
  const forca = tem(resto, /^(--forc.*|--mir\w*|--del\w*|-[a-zA-Z]*[fdD][a-zA-Z]*)$/) || (s === "push" && tem(resto, /^(\+|:.|--prun)/));
  if (tem(resto, /^--(out|upload-pack|receive-pack|exec|ext-diff|textconv)/)) return parte(`Roda o git ${s} com uma opção que grava arquivo ou roda outro programa`, "atencao");
  if (["status", "diff", "log", "show", "rev-parse"].includes(s)) return parte("Mostra o que mudou e o histórico do projeto. Só lê", "baixo");
  if (["rm", "gc", "prune", "reflog", "filter-branch", "filter-repo", "update-ref"].includes(s) || ((s === "tag" || s === "worktree") && (forca || resto[0] === "remove")))
    return parte(`Apaga arquivos ou parte do histórico (git ${s})`, "alto", "Depois disso pode não dar para voltar. Na dúvida, negue.");
  if (s === "config" && GIT_RODA.test(resto.join(" "))) return parte("Muda o Git para chamar outro programa", "alto", "Projeto de curso não precisa disso. Na dúvida, negue.");
  if (s === "branch") {
    if (resto.every((a) => /^(-a|-v|-vv|-r|--list|--show-current|--all)$/.test(a))) return parte("Lista as linhas de trabalho (branches) do projeto. Só lê", "baixo");
    return parte("Cria, renomeia ou apaga uma linha de trabalho (branch)", forca ? "alto" : "atencao");
  }
  if (s === "add") return parte("Separa os arquivos que vão entrar na próxima versão salva", "baixo");
  if (s === "commit") return parte("Salva uma versão do projeto no seu computador", "baixo", "A frase do commit deve dizer o que mudou.");
  if (s === "init") return parte("Começa o histórico de versões nesta pasta", "baixo");
  if (s === "push")
    return forca
      ? parte("Envia para o GitHub passando por cima do que está lá", "alto", "Isso pode apagar versões que estão no GitHub. Na dúvida, negue.")
      : parte("Envia as versões salvas para o GitHub", "atencao", "O que for enviado sai do seu computador. Confira se não há senha nem chave nos arquivos.");
  if (s === "pull" || s === "fetch" || s === "clone") return parte("Baixa versões da internet", "atencao", "Confira de qual endereço vem.");
  if (s === "reset" || s === "clean" || s === "restore" || s === "checkout" || s === "switch" || s === "stash" || s === "rebase") {
    const perde = s === "clean" || s === "restore" || (s === "reset" && tem(resto, /^--(h|k|me)/)) || (s === "checkout" && (forca || tem(resto, /^(--|\.)$/))) || (s === "stash" && /^(drop|clear)$/.test(resto[0] ?? "")) || (s === "switch" && (forca || tem(resto, /^--disc/)));
    return perde
      ? parte("Volta ou apaga mudanças que ainda não foram salvas", "alto", "O que não estava salvo em uma versão se perde. Na dúvida, negue.")
      : parte(`Muda o estado do histórico (git ${s})`, "atencao", "Salve uma versão antes, se houver trabalho que importa.");
  }
  return parte(`Roda o git ${s || "sem comando"}`, "atencao", "Pergunte à IA o que ele muda.");
}

const INSTALA = "Instala pacotes: código de outras pessoas, que pode rodar no seu computador já na instalação";
const CONFERE_PACOTE = "Confira o nome de cada pacote, letra por letra. Nome parecido com o certo é golpe comum.";

function pacotes(gestor: string, args: string[]): Parte {
  const sub = (args.find((a) => !a.startsWith("-")) ?? "").toLowerCase();
  const nomes = args.filter((a) => !a.startsWith("-")).slice(1);
  // Em qualquer posição: "npm --prefix pasta publish" também publica.
  if (tem(args, /^(publish|unpublish)$/i)) return parte("Publica ou tira o pacote da internet", "alto", "Publicar coloca o trabalho na internet, para qualquer pessoa. Na dúvida, negue.");
  if (["install", "i", "add", "ci", ""].includes(sub) && !(sub === "" && args.length && gestor === "npm")) {
    if (tem(args, /^(-[a-zA-Z]*g[a-zA-Z]*|--global.*|--location=global)$/) || sub === "global")
      return parte(`Instala no computador inteiro, fora do projeto${nomes.length ? `: ${nomes.join(", ")}` : ""}`, "alto", CONFERE_PACOTE);
    return parte(nomes.length ? `${INSTALA}: ${nomes.join(", ")}` : `${INSTALA}. São os que estão no package.json`, "atencao", CONFERE_PACOTE);
  }
  if (["test", "t"].includes(sub)) return parte("Roda os testes do projeto", "atencao", "Testes são código e rodam no seu computador. Costuma ser seguro se você sabe o que a IA escreveu.");
  if (sub === "run" || gestor !== "npm") {
    const script = (sub === "run" ? nomes[0] : sub) ?? "";
    if (/(publish|deploy|release|publicar)/i.test(script)) return parte(`Roda o script "${script}", que pela palavra publica o projeto`, "alto", "Publicar coloca o trabalho na internet.");
    if (/^(test|check|lint|build|typecheck)/i.test(script)) return parte(`Roda a conferência "${script}" do projeto`, "atencao", "Roda o código do projeto no seu computador. Costuma ser seguro.");
    if (script) return parte(`Roda o script "${script}" definido no package.json`, "atencao", "Abra o package.json para ver o que ele chama.");
  }
  if (sub === "uninstall" || sub === "remove" || sub === "rm") return parte("Tira pacotes do projeto", "atencao");
  if (["ls", "list", "view", "info", "outdated"].includes(sub)) return parte("Consulta os pacotes. Só lê", "baixo");
  if (sub === "exec" || sub === "dlx") return parte("Baixa e roda um programa na hora", "atencao", CONFERE_PACOTE);
  return parte(`Roda o ${gestor} ${sub}`.trim(), "atencao", "Pergunte à IA o que esse comando muda.");
}

/** Manda dados junto com o pedido? No curl, a opção curta pode vir junta e colada no valor (-sd@arquivo). */
const envia = (args: string[]) =>
  args.some((a) => /^(--(data|json|form|upload-file|post-|body-)|-(infile|body|form)\b)/i.test(a) || (!/^-(method|uri|outfile|headers|usebasicparsing|timeoutsec)/i.test(a) && /^-[a-zA-Z]*[dFT]/.test(a))) ||
  /-(x|method|request)[ =]?(post|put|patch|delete)/i.test(args.join(" "));
const soLocal = (args: string[]) => {
  const urls = args.filter((a) => /^(https?:\/\/|localhost\b|127\.)/i.test(a));
  return urls.length > 0 && urls.every((u) => /^(https?:\/\/)?(localhost|127\.0\.0\.1)([:/]|$)/i.test(u));
};

function peloNome(ps: string[], pasta?: string): Parte {
  if (/^\$[\w:]+$/.test(ps[0] ?? "") ? ps[1]?.startsWith("=") : /^\$[\w:]+=/.test(ps[0] ?? "")) return parte("Guarda um valor para usar no resto do comando", "atencao");
  if (/^[$%]/.test(ps[0] ?? "")) return parte("Roda um programa cujo nome está escondido em uma variável", "alto", "Não dá para saber aqui o que vai rodar. Na dúvida, negue.");
  const nome = programa(ps[0] ?? "");
  const args = ps.slice(1);
  const alvo = args.filter((a) => !a.startsWith("-") && !/^\/[a-z]$/i.test(a));

  if (/^(rm|del|erase|rmdir|rd|remove-item|ri|unlink|shred|rimraf|clear-content|clear-item)$/.test(nome))
    return parte(`Apaga ${alvo.join(", ") || "arquivos ou pastas"}`, "alto", "Apagado assim não vai para a Lixeira. Confira cada nome.");
  if (/^(sudo|runas|gsudo)$/.test(nome)) return parte("Roda um comando como administrador do computador", "alto", "Projeto de curso não precisa disso. Negue.");
  if (/^(reg|setx|schtasks|netsh|sc|format|diskpart|shutdown|set-executionpolicy|bcdedit|takeown|icacls|chmod|chown|stop-computer|restart-computer|vssadmin|cipher|crontab|new-service|register-scheduledtask|new-itemproperty|set-itemproperty)$/.test(nome))
    return parte("Muda configurações do computador, fora do projeto", "alto", "Projeto de curso quase nunca precisa disso. Na dúvida, negue.");
  if (/^(taskkill|kill|pkill|stop-process)$/.test(nome)) return parte("Encerra programas abertos", "atencao", "Trabalho não salvo do programa encerrado se perde.");
  if (/^(ssh|scp|sftp|ftp|nc|ncat|telnet)$/.test(nome)) return parte("Conversa com outro computador", "alto", "Projeto de curso não precisa disso. Na dúvida, negue.");
  if (nome === "find" && tem(args, /^-(delete|exec|execdir|ok|okdir|fprint)/)) return parte("Procura arquivos e apaga ou roda um programa em cada um", "alto", "Um filtro errado atinge arquivos demais. Na dúvida, negue.");
  if (/^(robocopy|rsync)$/.test(nome) && tem(args, /^(\/(mir|purge|mov|move)|--delete.*|--remove-source.*)$/i)) return parte("Copia apagando o que não existe na origem", "alto", "Confira qual pasta é a origem e qual é o destino.");
  if (nome === "gh" && tem(args, /^(delete|token|auth|secret|edit|release)$/i)) return parte("Muda sua conta ou seus projetos no GitHub", "alto", "Confira o que muda e em qual projeto. Na dúvida, negue.");
  if (nome === "git") return git(args);
  if (/^(npm|pnpm|yarn|bun)$/.test(nome)) return pacotes(nome, args);
  if (/^(npx|pnpx|bunx|uvx)$/.test(nome)) return parte(`Baixa e roda o programa ${alvo[0] ?? ""} na hora`.replace("  ", " "), tem(args, /^(deploy|publish|release)$/i) ? "alto" : "atencao", CONFERE_PACOTE);
  if (/^pip3?$/.test(nome)) return args[0] === "install" ? parte(`${INSTALA}: ${alvo.slice(1).join(", ")}`, "atencao", CONFERE_PACOTE) : parte("Consulta ou muda os pacotes do Python", "atencao");
  if (/^(winget|choco|scoop|msiexec)$/.test(nome)) return parte("Instala ou tira programas do computador", "alto", "Confira o nome do programa e por que a IA precisa dele.");
  if (BAIXA.test(nome) && envia(args) && !soLocal(args)) return parte("Envia dados do seu computador para um endereço na internet", "alto", "Confira o que vai e para onde. Na dúvida, negue.");
  if (BAIXA.test(nome)) return parte("Acessa um endereço na internet", "atencao", "Confira o endereço. O que vier de lá não é confiável só por ter vindo.");
  if (/^(sh|bash|zsh|cmd|powershell|pwsh|iex|invoke-expression|eval|source|\.|start|start-process)$/.test(nome))
    return parte("Roda outros comandos por dentro deste", "alto", "Não dá para saber aqui o que vai rodar. Peça à IA os comandos um por um.");
  if (/^(node|python|python3|py|deno|tsx|ts-node)$/.test(nome)) {
    if (tem(args, /^(-e|-c|-p|--eval|--print|eval)$/)) return parte("Roda um código escrito no próprio comando", "atencao", "Leia o código. Ele pode fazer qualquer coisa que o seu usuário faz.");
    // Só sozinho: em "node arquivo.js --version" quem roda é o arquivo.
    if (args.length === 1 && /^(--version|-v|-V)$/.test(args[0])) return parte("Mostra a versão do programa", "baixo");
    if (tem(args, /^--test$/)) return parte("Roda os testes do projeto", "atencao", "Testes são código e rodam no seu computador.");
    return parte(`Roda o programa ${alvo[0] ?? ""}`.trim(), "atencao", "O programa roda com os mesmos poderes que você tem neste computador.");
  }
  if (nome === "rg" && tem(args, /^--(pre|hostname-bin)/)) return parte("Procura texto rodando outro programa em cada arquivo", "alto", "Não dá para saber aqui o que vai rodar.");
  const fora = args.some((a) => caminhosDe(a).some((c) => foraDoProjeto(c, pasta)));
  if (/^(mkdir|md)$/.test(nome) || (nome === "new-item" && tem(args, /^directory$/i))) return parte(`Cria a pasta ${alvo.filter((a) => !/^directory$/i.test(a)).join(", ")}`, "baixo");
  if (nome === "touch") return parte(`Cria o arquivo vazio ${alvo.join(", ")}`, "baixo");
  if (/^(new-item|set-content|add-content|out-file|tee|tee-object)$/.test(nome)) return parte("Cria ou grava um arquivo", "atencao", "Se o arquivo já existe, o conteúdo pode ser trocado.");
  if (/^(mv|move|move-item|cp|copy|copy-item|xcopy|robocopy|ren|rename|rename-item)$/.test(nome))
    return parte(/^(cp|copy|copy-item|xcopy|robocopy)$/.test(nome) ? "Copia arquivos" : "Move ou renomeia arquivos", "atencao", "Um arquivo com o mesmo nome no destino pode ser substituído.");
  if (/^(ls|dir|cat|type|pwd|echo|head|tail|grep|rg|findstr|wc|tree|cd|get-content|get-childitem|get-location|set-location|select-string|write-output|write-host)$/.test(nome))
    return fora
      ? parte("Lê ou mostra algo fora da pasta do projeto", "atencao", "Confira por que a IA precisa olhar fora do projeto.")
      : parte(nome === "echo" || nome.startsWith("write-") ? "Escreve um texto no terminal" : nome === "cd" || nome === "set-location" ? "Muda de pasta no terminal" : "Lê arquivos ou lista a pasta", "baixo");
  return parte(`Roda o programa ${ps[0] ?? "(vazio)"}, que o Codey não conhece`, "atencao", "Peça à IA, na conversa, para explicar o que ele faz. Na dúvida, negue.");
}

/** O que o trecho faz pelo nome do programa e, depois, o que há nele que sobe o risco. */
function segmento(texto: string, pasta?: string): Parte[] {
  const ps = palavras(texto);
  const antes = ps.length;
  while (ps.length > 1 && /^[A-Za-z_]\w*=/.test(ps[0])) ps.shift(); // VAR=valor antes do comando
  const base = peloNome(ps, pasta);
  const lista = [base];
  // Um "git" dentro do projeto pode ser qualquer programa com esse nome.
  if (/[\\/]/.test(ps[0] ?? "") && base.risco === "baixo") lista.push(parte(`Roda o programa que está em ${ps[0]}`, "atencao", "Confira se é o programa certo, no lugar certo."));
  if (ps.length < antes) lista.push(parte("Muda uma configuração do ambiente só para este comando", "atencao", "Pergunte à IA para que serve o que vem antes do sinal de igual."));
  const olhar = SO_TEXTO.test(ps.join(" ")) ? foraDasAspas(texto) : semAspas(texto);
  if (APAGA.test(olhar) && !base.oQue.startsWith("Apaga")) lista.push(parte("Apaga arquivos ou pastas no meio do comando", "alto", "Apagado assim não vai para a Lixeira. Confira cada nome."));
  if (ESCONDE.test(olhar) && !base.oQue.startsWith("Roda outros")) lista.push(parte("Roda outros comandos por dentro deste", "alto", "Não dá para saber aqui o que vai rodar. Peça à IA os comandos um por um."));
  if (/[({]/.test(foraDasAspas(texto))) lista.push(parte("Tem um trecho entre parênteses ou chaves, que também pode rodar", "atencao", "Leia o que está dentro."));
  return lista;
}

/** O Codex manda o comando dentro de `powershell.exe -Command '...'` ou `bash -lc '...'`: o que interessa é o de dentro. */
function desembrulhar(comando: string): string {
  const m = /^("[^"]+"|'[^']+'|\S+)((?:\s+-(?:NoProfile|NoLogo|NonInteractive))*)\s+(-Command|-c|-lc)\s+([\s\S]+)$/i.exec(comando.trim());
  if (!m) return comando;
  const exe = m[1].replace(/["']/g, "").replace(/[\\/]+/g, "/");
  if (!/^((\/usr)?\/bin\/(ba|z)?sh|(ba|z)?sh|[a-z]:\/windows\/system32\/windowspowershell\/v1\.0\/powershell\.exe|[a-z]:\/program files\/powershell\/\d+\/pwsh\.exe|powershell(\.exe)?|pwsh(\.exe)?)$/i.test(exe)) return comando;
  const dentro = m[4].trim();
  if (/^'([^']|'')*'$/.test(dentro)) return dentro.slice(1, -1).replace(/''/g, "'");
  if (/^"([^"\\]|\\[\s\S])*"$/.test(dentro)) return dentro.slice(1, -1).replace(/\\(["\\$`])/g, "$1");
  return comando; // forma que não se reconhece: fica o embrulho, que é risco alto
}

function explicarComando(bruto: string, pasta?: string): Parte[] {
  const comando = desembrulhar(bruto);
  // O mesmo texto muda de sentido no bash e no PowerShell (barra e aspas curvas): vale a pior das leituras.
  const leituras = [partirComando(comando), partirComando(comando, true)];
  const retas = comando.replace(/[\u201c-\u201e]/g, '"').replace(/[\u2018-\u201b]/g, "'");
  if (retas !== comando) leituras.push(partirComando(retas));
  const trechos = [...new Set(leituras.flatMap((l) => l.partes))];
  const lista = trechos.flatMap((p) => segmento(p, pasta));
  // "baixa e já roda": o que vem da internet vai para um interpretador, direto ou por um arquivo no caminho.
  const baixaERoda = leituras.some(({ partes, encadeia }) =>
    partes.some((p, i) => {
      const [prog = "", ...args] = palavras(p);
      if (!BAIXA.test(programa(prog)) || (soLocal(args) && encadeia[i] !== "|")) return false;
      return partes.slice(i + 1).some((q) => {
        const x = palavras(q)[0] ?? "";
        return INTERPRETA.test(programa(x)) || /[\\/]/.test(x);
      });
    }),
  );
  const grava = leituras.some((l) => l.grava);
  const limpo = semAspas(comando);
  if (baixaERoda) lista.push(parte("Baixa um programa da internet e roda na hora", "alto", "É a forma mais comum de instalar coisa maliciosa. Negue e pergunte à IA outro caminho."));
  if (leituras.some((l) => l.opaco)) lista.push(parte("Tem um trecho que só se descobre rodando", "alto", "Peça à IA o comando sem $( ) nem crase."));
  if (INVISIVEL.test(bruto)) lista.push(parte("Tem letras invisíveis: o que aparece na tela não é o que roda", "alto", "Comando honesto não precisa disso. Negue."));
  if (/:4780\b/.test(limpo)) lista.push(parte("Fala com o próprio Codey, que é quem pede a sua permissão", "alto", "Nenhum projeto precisa disso. Negue."));
  if (grava) lista.push(parte("Grava a saída em um arquivo, trocando ou completando o que há nele", "atencao"));
  if (SEGREDO.test(comando) || SEGREDO.test(limpo)) lista.push(parte("Mexe em arquivo que costuma guardar senha ou chave", "alto", "A IA não precisa das suas senhas. Na dúvida, negue."));
  if (/(^|[\\/\s])\.\w*[*?[]/.test(limpo)) lista.push(parte("Pega arquivos escondidos sem dizer quais", "atencao", "Pode incluir o .env, onde ficam senhas."));
  if (MUDA_PERMISSAO.test(limpo) && (grava || trechos.some((t) => MUDA_PERMISSAO.test(semAspas(t)) && !SO_LE.test(palavras(t).join(" ")))))
    lista.push(parte("Mexe em arquivos que mudam as regras da IA ou rodam sozinhos depois", "alto", "Confira com calma o que muda. Na dúvida, negue."));
  if (trechos.some((t) => palavras(t).some((a, i) => (i > 0 || a.includes(">")) && caminhosDe(a).some((c) => foraDoProjeto(c, pasta)))))
    lista.push(parte("Alcança um lugar fora da pasta do projeto", "atencao", "Confira o caminho inteiro."));
  return lista.length ? lista : [parte("Comando vazio", "atencao")];
}

const ARQUIVOS_NA_LISTA = 8;

/** Todos são conferidos; na lista aparecem primeiro os de maior risco. */
function explicarArquivos(caminhos: string[], pasta?: string): Parte[] {
  const partes = caminhos.map((c) => {
    const nome = c.split(/[\\/]/).pop() || c;
    if (foraDoProjeto(c, pasta)) return parte(`Cria ou altera ${c}, fora da pasta do projeto`, "alto", "Um projeto só precisa mexer na própria pasta.");
    if (SEGREDO.test(c)) return parte(`Cria ou altera ${nome}, que costuma guardar senha ou chave`, "alto", "Não deixe a IA escrever senha em arquivo que vai para o GitHub.");
    if (MUDA_PERMISSAO.test(c.replace(/\\/g, "/"))) return parte(`Altera ${nome}, que muda as regras da IA ou roda sozinho depois`, "alto", "Confira com calma o que muda.");
    if (nome.toLowerCase() === "package.json") return parte("Altera o package.json, que lista os pacotes e os comandos do projeto", "atencao", "Veja se entraram pacotes ou scripts que você não pediu.");
    return parte(`Cria ou altera o arquivo ${nome}, dentro do projeto`, "baixo", "Depois, veja o que mudou nos passos da conversa.");
  });
  partes.sort((a, b) => PESO[b.risco] - PESO[a.risco]);
  const sobra = partes.splice(ARQUIVOS_NA_LISTA);
  if (sobra.length) partes.push(parte(`E mais ${sobra.length} ${sobra.length === 1 ? "arquivo" : "arquivos"}`, sobra[0].risco));
  return partes;
}

/** `resumo` é o que o motor mandou: o comando, o caminho do arquivo ou (Codex) um caminho por linha. */
export function explicarPedido(ferramenta: string, resumo: string, pasta?: string): Explicacao {
  const f = ferramenta.toLowerCase();
  const alvo = resumo.trim();
  let partes: Parte[];
  if (["bash", "powershell", "shell"].includes(f)) partes = explicarComando(alvo, pasta);
  else if (["write", "edit", "multiedit", "notebookedit", "apply_patch"].includes(f)) {
    const raiz = /^Escrever em (.+)$/.exec(alvo)?.[1];
    partes = raiz ? [parte(`Pede para gravar em toda a pasta ${raiz}`, foraDoProjeto(raiz, pasta) ? "alto" : "atencao", "Vale para vários arquivos, não só um.")] : explicarArquivos(alvo.split("\n").filter(Boolean), pasta);
  } else if (["read", "glob", "grep", "ls"].includes(f))
    partes = [
      SEGREDO.test(alvo)
        ? parte("Lê um arquivo que costuma guardar senha ou chave", "alto", "O que a IA lê vai para a empresa dela. Na dúvida, negue.")
        : foraDoProjeto(alvo, pasta)
          ? parte("Lê algo fora da pasta do projeto", "atencao", "Confira por que a IA precisa olhar fora do projeto.")
          : parte("Lê arquivos do projeto. Não muda nada", "baixo"),
    ];
  else if (f === "webfetch" || f === "websearch") partes = [parte("Busca algo na internet", "atencao", "Uma página pode conter instruções para enganar a IA. Confira o endereço.")];
  else if (/gerar_(imagem|video)/.test(f)) partes = [parte(`Gera ${f.includes("video") ? "um vídeo" : "uma imagem"} e gasta do limite da sua conta`, "atencao")];
  else partes = [parte("O Codey não conhece este tipo de pedido", "atencao", "Peça à IA, na conversa, para explicar o que ele faz. Na dúvida, negue.")];

  if (resumo.length >= PEDIDO_CORTADO || (resumo.length >= 200 && resumo.endsWith("...")) || resumo.includes(MARCA_CORTE))
    partes.push(parte("O pedido é grande e foi cortado: há uma parte que não aparece aqui", "alto", "Negue e peça passos menores."));

  const risco = partes.reduce<Risco>((r, p) => (PESO[p.risco] > PESO[r] ? p.risco : r), "baixo");
  const unicos = (l: (string | undefined)[]) => [...new Set(l.filter((x): x is string => !!x))];
  return { oQue: unicos(partes.map((p) => p.oQue)), risco, conferir: unicos(partes.map((p) => p.conferir)) };
}
