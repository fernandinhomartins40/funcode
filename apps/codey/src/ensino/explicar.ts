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
/** A partir deste tamanho o texto do pedido pode ter sido cortado (ver resumirEntrada). */
export const PEDIDO_CORTADO = 4000;

const PESO: Record<Risco, number> = { baixo: 0, atencao: 1, alto: 2 };
type Parte = { oQue: string; risco: Risco; conferir?: string };
const parte = (oQue: string, risco: Risco, conferir?: string): Parte => ({ oQue, risco, conferir });

const SEGREDO = /(^|[\\/\s"'=])(\.env(?!\.(example|exemplo))[^\\/\s"']*|\.ssh|\.aws|\.npmrc|\.netrc|\.git-credentials|\.credentials\.json|auth\.json|id_(rsa|ed25519)|[^\\/\s"']+\.(pem|key|pfx|p12))([\\/\s"']|$)/i;
const MUDA_PERMISSAO = /(^|[\\/])(\.git|\.claude|\.codex|\.codey)([\\/]|$)|(^|[\\/])(CLAUDE|AGENTS)\.md$/i;

/** O caminho sai da pasta do projeto? Sem saber a pasta, qualquer caminho absoluto conta como fora. */
export function foraDoProjeto(caminho: string, pasta?: string): boolean {
  const c = caminho.replace(/^["']|["']$/g, "").replace(/\\/g, "/");
  if (/(^|\/)\.\.(\/|$)/.test(c)) return true;
  if (/^(~|\$HOME|\$env:|%[A-Z_]+%)/i.test(c)) return true;
  if (!/^([A-Za-z]:|\/)/.test(c)) return false;
  const base = pasta?.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  return !base || !(c.toLowerCase() === base || c.toLowerCase().startsWith(`${base}/`));
}

/** Separa o comando nos pontos em que o terminal começa outro, sem cortar dentro de aspas. */
export function partirComando(comando: string): { partes: string[]; opaco: boolean; grava: boolean; encadeia: string[] } {
  const partes: string[] = [];
  const encadeia: string[] = [];
  let atual = "";
  let aspas = "";
  let opaco = false;
  let grava = false;
  for (let i = 0; i < comando.length; i++) {
    const c = comando[i];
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
    if (c === "\n" || c === ";" || c === "|" || c === "&") {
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

const palavras = (s: string) => (s.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((p) => p.replace(/^["']|["']$/g, ""));
const tem = (args: string[], re: RegExp) => args.some((a) => re.test(a));

function git(args: string[]): Parte {
  // "git -c chave=valor" e "git -C pasta" mudam como ou onde o git roda.
  if (args[0]?.startsWith("-")) return parte("Roda o Git com opções que mudam como ele se comporta", "atencao", "Pergunte à IA para que servem essas opções.");
  const [sub = "", ...resto] = args;
  const s = sub.toLowerCase();
  const forca = tem(resto, /^(--force.*|-f|--mirror|--delete|-d|-D)$/);
  if (tem(resto, /^--(output|upload-pack|receive-pack|exec|ext-diff)/)) return parte(`Roda o git ${s} com uma opção que grava arquivo ou roda outro programa`, "atencao");
  if (["status", "diff", "log", "show", "rev-parse"].includes(s)) return parte("Mostra o que mudou e o histórico do projeto. Só lê", "baixo");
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
    const perde = s === "clean" || s === "restore" || (s === "reset" && tem(resto, /^--hard$/)) || (s === "checkout" && (forca || tem(resto, /^(--|\.)$/))) || (s === "stash" && /^(drop|clear)$/.test(resto[0] ?? "")) || (s === "switch" && forca);
    return perde
      ? parte("Volta ou apaga mudanças que ainda não foram salvas", "alto", "O que não estava salvo em uma versão se perde. Na dúvida, negue.")
      : parte(`Muda o estado do histórico (git ${s})`, "atencao", "Salve uma versão antes, se houver trabalho que importa.");
  }
  return parte(`Roda o git ${s || "sem comando"}`, "atencao", "Pergunte à IA o que ele muda.");
}

const INSTALA = "Instala pacotes: código de outras pessoas, que pode rodar no seu computador já na instalação";
const CONFERE_PACOTE = "Confira o nome de cada pacote, letra por letra. Nome parecido com o certo é golpe comum.";

function pacotes(programa: string, args: string[]): Parte {
  const sub = (args.find((a) => !a.startsWith("-")) ?? "").toLowerCase();
  const nomes = args.filter((a) => !a.startsWith("-")).slice(1);
  if (["install", "i", "add", "ci", ""].includes(sub) && !(sub === "" && args.length && programa === "npm")) {
    if (tem(args, /^(-g|--global)$/) || sub === "global") return parte(`Instala no computador inteiro, fora do projeto${nomes.length ? `: ${nomes.join(", ")}` : ""}`, "alto", CONFERE_PACOTE);
    return parte(nomes.length ? `${INSTALA}: ${nomes.join(", ")}` : `${INSTALA}. São os que estão no package.json`, "atencao", CONFERE_PACOTE);
  }
  if (["test", "t"].includes(sub)) return parte("Roda os testes do projeto", "atencao", "Testes são código e rodam no seu computador. Costuma ser seguro se você sabe o que a IA escreveu.");
  if (sub === "run" || programa !== "npm") {
    const script = (sub === "run" ? nomes[0] : sub) ?? "";
    if (/(publish|deploy|release|publicar)/i.test(script)) return parte(`Roda o script "${script}", que pela palavra publica o projeto`, "alto", "Publicar coloca o trabalho na internet.");
    if (/^(test|check|lint|build|typecheck)/i.test(script)) return parte(`Roda a conferência "${script}" do projeto`, "atencao", "Roda o código do projeto no seu computador. Costuma ser seguro.");
    if (script) return parte(`Roda o script "${script}" definido no package.json`, "atencao", "Abra o package.json para ver o que ele chama.");
  }
  if (sub === "publish") return parte("Publica o pacote na internet, para qualquer pessoa", "alto", "Na dúvida, negue.");
  if (sub === "uninstall" || sub === "remove" || sub === "rm") return parte("Tira pacotes do projeto", "atencao");
  if (["ls", "list", "view", "info", "outdated"].includes(sub)) return parte("Consulta os pacotes. Só lê", "baixo");
  if (sub === "exec" || sub === "dlx") return parte("Baixa e roda um programa na hora", "atencao", CONFERE_PACOTE);
  return parte(`Roda o ${programa} ${sub}`.trim(), "atencao", "Pergunte à IA o que esse comando muda.");
}

function segmento(texto: string, pasta?: string): Parte & { desconhecido?: boolean } {
  const ps = palavras(texto);
  while (ps.length && /^[A-Za-z_]\w*=/.test(ps[0])) ps.shift(); // VAR=valor antes do comando
  const nome = (ps[0] ?? "").toLowerCase().replace(/\.(exe|cmd|bat|ps1)$/, "");
  const args = ps.slice(1);
  const alvo = args.filter((a) => !a.startsWith("-") && !/^\/[a-z]$/i.test(a));

  if (/^(rm|del|erase|rmdir|rd|remove-item|ri|unlink|shred)$/.test(nome))
    return parte(`Apaga ${alvo.join(", ") || "arquivos ou pastas"}`, "alto", "Apagado assim não vai para a Lixeira. Confira cada nome.");
  if (/^(sudo|runas|gsudo)$/.test(nome)) return parte("Roda um comando como administrador do computador", "alto", "Projeto de curso não precisa disso. Negue.");
  if (/^(reg|setx|schtasks|netsh|sc|format|diskpart|shutdown|set-executionpolicy|bcdedit|takeown|icacls|chmod|chown|stop-computer|restart-computer)$/.test(nome))
    return parte("Muda configurações do computador, fora do projeto", "alto", "Projeto de curso quase nunca precisa disso. Na dúvida, negue.");
  if (/^(taskkill|kill|pkill|stop-process)$/.test(nome)) return parte("Encerra programas abertos", "atencao", "Trabalho não salvo do programa encerrado se perde.");
  if (nome === "git") return git(args);
  if (/^(npm|pnpm|yarn|bun)$/.test(nome)) return pacotes(nome, args);
  if (/^(npx|pnpx|bunx|uvx)$/.test(nome)) return parte(`Baixa e roda o programa ${alvo[0] ?? ""} na hora`.replace("  ", " "), "atencao", CONFERE_PACOTE);
  if (/^pip3?$/.test(nome)) return args[0] === "install" ? parte(`${INSTALA}: ${alvo.slice(1).join(", ")}`, "atencao", CONFERE_PACOTE) : parte("Consulta ou muda os pacotes do Python", "atencao");
  if (/^(winget|choco|scoop|msiexec)$/.test(nome)) return parte("Instala ou tira programas do computador", "alto", "Confira o nome do programa e por que a IA precisa dele.");
  if (/^(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)$/.test(nome)) return parte("Acessa um endereço na internet", "atencao", "Confira o endereço. O que vier de lá não é confiável só por ter vindo.");
  if (/^(sh|bash|zsh|cmd|powershell|pwsh|iex|invoke-expression|eval|source|\.|start|start-process)$/.test(nome))
    return parte("Roda outros comandos por dentro deste", "alto", "Não dá para saber aqui o que vai rodar. Peça à IA os comandos um por um.");
  if (/^(node|python|python3|py|deno|tsx|ts-node)$/.test(nome)) {
    if (tem(args, /^(-e|-c|-p|--eval|--print|eval)$/)) return parte("Roda um código escrito no próprio comando", "atencao", "Leia o código. Ele pode fazer qualquer coisa que o seu usuário faz.");
    if (tem(args, /^(--version|-v|-V)$/)) return parte("Mostra a versão do programa", "baixo");
    if (tem(args, /^--test$/)) return parte("Roda os testes do projeto", "atencao", "Testes são código e rodam no seu computador.");
    return parte(`Roda o programa ${alvo[0] ?? ""}`.trim(), "atencao", "O programa roda com os mesmos poderes que você tem neste computador.");
  }
  const fora = args.some((a) => !/^\/[a-z]$/i.test(a) && foraDoProjeto(a, pasta));
  if (/^(mkdir|md)$/.test(nome) || (nome === "new-item" && tem(args, /^directory$/i))) return parte(`Cria a pasta ${alvo.filter((a) => !/^directory$/i.test(a)).join(", ")}`, "baixo");
  if (nome === "touch") return parte(`Cria o arquivo vazio ${alvo.join(", ")}`, "baixo");
  if (/^(new-item|set-content|add-content|out-file|tee|tee-object)$/.test(nome)) return parte("Cria ou grava um arquivo", "atencao", "Se o arquivo já existe, o conteúdo pode ser trocado.");
  if (/^(mv|move|move-item|cp|copy|copy-item|xcopy|robocopy|ren|rename|rename-item)$/.test(nome))
    return parte(/^(cp|copy|copy-item|xcopy|robocopy)$/.test(nome) ? "Copia arquivos" : "Move ou renomeia arquivos", "atencao", "Um arquivo com o mesmo nome no destino pode ser substituído.");
  if (/^(ls|dir|cat|type|pwd|echo|head|tail|grep|rg|findstr|wc|tree|cd|get-content|get-childitem|get-location|set-location|select-string|write-output|write-host)$/.test(nome))
    return fora
      ? parte("Lê ou mostra algo fora da pasta do projeto", "atencao", "Confira por que a IA precisa olhar fora do projeto.")
      : parte(nome === "echo" || nome.startsWith("write-") ? "Escreve um texto no terminal" : nome === "cd" || nome === "set-location" ? "Muda de pasta no terminal" : "Lê arquivos ou lista a pasta", "baixo");
  return { oQue: `Roda o programa ${ps[0] ?? "(vazio)"}, que o Codey não conhece`, risco: "atencao", conferir: "Peça à IA, na conversa, para explicar o que ele faz. Na dúvida, negue.", desconhecido: true };
}

function explicarComando(comando: string, pasta?: string): Parte[] {
  const { partes, opaco, grava, encadeia } = partirComando(comando);
  const lista: Parte[] = partes.map((p) => segmento(p, pasta));
  // "baixa e já roda": o que vem da internet passa direto para um interpretador.
  partes.forEach((p, i) => {
    if (encadeia[i] === "|" && /^(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b/i.test(p) && /^(sh|bash|zsh|iex|invoke-expression|powershell|pwsh|node|python)\b/i.test(partes[i + 1] ?? ""))
      lista.push(parte("Baixa um programa da internet e roda na hora", "alto", "É a forma mais comum de instalar coisa maliciosa. Negue e pergunte à IA outro caminho."));
  });
  if (opaco) lista.push(parte("Tem um trecho que só se descobre rodando", "alto", "Peça à IA o comando sem $( ) nem crase."));
  if (grava) lista.push(parte("Grava a saída em um arquivo, trocando ou completando o que há nele", "atencao"));
  if (SEGREDO.test(comando)) lista.push(parte("Mexe em arquivo que costuma guardar senha ou chave", "alto", "A IA não precisa das suas senhas. Na dúvida, negue."));
  if (partes.some((p) => palavras(p).slice(1).some((a) => !/^\/[a-z]$/i.test(a) && !/^https?:/i.test(a) && foraDoProjeto(a, pasta))))
    lista.push(parte("Alcança um lugar fora da pasta do projeto", "atencao", "Confira o caminho inteiro."));
  return lista.length ? lista : [parte("Comando vazio", "atencao")];
}

function explicarArquivos(caminhos: string[], pasta?: string): Parte[] {
  return caminhos.slice(0, 8).map((c) => {
    const nome = c.split(/[\\/]/).pop() || c;
    if (foraDoProjeto(c, pasta)) return parte(`Cria ou altera ${c}, fora da pasta do projeto`, "alto", "Um projeto só precisa mexer na própria pasta.");
    if (SEGREDO.test(c)) return parte(`Cria ou altera ${nome}, que costuma guardar senha ou chave`, "alto", "Não deixe a IA escrever senha em arquivo que vai para o GitHub.");
    if (MUDA_PERMISSAO.test(c.replace(/\\/g, "/"))) return parte(`Altera ${nome}, que muda as regras da IA ou do histórico`, "alto", "Confira com calma o que muda.");
    if (nome.toLowerCase() === "package.json") return parte("Altera o package.json, que lista os pacotes e os comandos do projeto", "atencao", "Veja se entraram pacotes ou scripts que você não pediu.");
    return parte(`Cria ou altera o arquivo ${nome}, dentro do projeto`, "baixo", "Depois, veja o que mudou nos passos da conversa.");
  });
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

  if (resumo.length >= PEDIDO_CORTADO || (resumo.length >= 200 && resumo.endsWith("...")))
    partes.push(parte("O pedido é grande e foi cortado: há uma parte que não aparece aqui", "alto", "Negue e peça passos menores."));

  const risco = partes.reduce<Risco>((r, p) => (PESO[p.risco] > PESO[r] ? p.risco : r), "baixo");
  const unicos = (l: (string | undefined)[]) => [...new Set(l.filter((x): x is string => !!x))];
  return { oQue: unicos(partes.map((p) => p.oQue)), risco, conferir: unicos(partes.map((p) => p.conferir)) };
}
