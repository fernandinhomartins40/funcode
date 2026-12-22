// Encerrar um programa que o Codey abriu, com os filhos, e saber se deu certo.
import { spawn } from "node:child_process";

export interface SaidaMatar {
  codigo: number | null; // null: o próprio taskkill não rodou ou passou do limite
  erro: string; // o que foi para o stderr
}

export interface DepsMatar {
  taskkill?(pid: number): Promise<SaidaMatar>;
  vivo?(pid: number): boolean;
  tentativas?: number;
}

// Com o PC carregado o taskkill /t já levou mais de um minuto: o limite é só para não esperar para sempre.
const LIMITE_TASKKILL_MS = 60_000;

function rodarTaskkill(pid: number): Promise<SaidaMatar> {
  return new Promise((ok) => {
    let erro = "";
    const k = spawn("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"], timeout: LIMITE_TASKKILL_MS });
    k.stderr.on("data", (d) => (erro += d));
    k.on("error", (e) => ok({ codigo: null, erro: e.message }));
    k.on("close", (codigo) => ok({ codigo, erro }));
  });
}

export const vivo = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
};

/** PIDs que o taskkill disse não ter encerrado: o primeiro "PID n" de cada linha do stderr, em qualquer idioma. */
const citados = (erro: string) => erro.split(/\r?\n/).flatMap((l) => (/PID\s+(\d+)/.exec(l) ? [Number(/PID\s+(\d+)/.exec(l)![1])] : []));

/**
 * Encerra o processo e todos os filhos. Devolve undefined quando acabou, ou a frase que diz o que ficou.
 * O taskkill sai com erro quando um processo da árvore some enquanto ele ainda encerra os outros: por isso o código de
 * saída só vale junto com a conferência de quem continua vivo, e quem ficou é tentado de novo, um número limitado de vezes.
 * Outros sistemas: o grupo inteiro (quem chama abre com detached).
 */
export async function matarArvore(pid: number, d: DepsMatar = {}): Promise<string | undefined> {
  if (process.platform !== "win32" && !d.taskkill) {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {}
    return undefined;
  }
  const taskkill = d.taskkill ?? rodarTaskkill;
  const estaVivo = d.vivo ?? vivo;
  let alvos = [pid];
  for (let n = 0; n < (d.tentativas ?? 3) && alvos.length; n++) {
    const sobrou = new Set<number>();
    for (const alvo of alvos) {
      const r = await taskkill(alvo);
      if (r.codigo === 0) continue;
      // 128: não achou o processo. Outro código: confere o alvo e os que ele citou.
      for (const p of [alvo, ...citados(r.erro)]) if (estaVivo(p)) sobrou.add(p);
    }
    alvos = [...sobrou];
  }
  return alvos.length ? `Não deu para encerrar o programa (PID ${alvos.join(", ")}). Feche pelo Gerenciador de Tarefas.` : undefined;
}
