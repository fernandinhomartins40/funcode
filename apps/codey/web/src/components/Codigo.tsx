import { useEffect, useState } from "react";
import { FileCode2, Pencil, TriangleAlert } from "lucide-react";
import { api } from "@/lib/socket";
import type { Oficina } from "@/lib/oficina";
import { useAcesas } from "./Painel";

/** O que uma linha do ajustes.js faz, quando nenhum controle fala dela. */
function sobreALinha(linha: string): string | undefined {
  const t = linha.trim();
  if (!t) return undefined;
  if (t.startsWith("//")) return undefined;
  const m = /^(?:export\s+)?(?:const|let|var)\s+([\p{L}\p{N}_$]+)\s*=/u.exec(t);
  return m ? `Guarda um valor com o nome ${m[1]}. Nenhum controle do Painel muda esta linha.` : undefined;
}

export function Codigo({ oficina, projetoId }: { oficina: Oficina; projetoId: string }) {
  const { versao, painel } = oficina.dados!;
  const [arquivos, setArquivos] = useState<string[]>();
  const [escolhido, setEscolhido] = useState<string>();
  const [lido, setLido] = useState<{ arquivo: string; texto: string; marca: string }>();
  const [erro, setErro] = useState("");
  const [edicao, setEdicao] = useState<{ texto: string; marca: string }>();
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const acesas = useAcesas(painel.controles);

  useEffect(() => {
    void api<{ arquivos: string[] }>("GET", `/projetos/${projetoId}/arquivos`).then((r) => r.ok && setArquivos(r.dados.arquivos));
  }, [projetoId, versao]);
  const arquivo = escolhido && arquivos?.includes(escolhido) ? escolhido : arquivos?.find((a) => a === "ajustes.js") ?? arquivos?.find((a) => a === "index.html") ?? arquivos?.[0];
  useEffect(() => {
    if (!arquivo) return setLido(undefined);
    let vivo = true;
    void api<{ texto: string; marca: string }>("GET", `/projetos/${projetoId}/arquivo?caminho=${encodeURIComponent(arquivo)}`).then((r) => {
      if (!vivo) return;
      if (r.ok) setLido({ arquivo, ...r.dados }), setErro("");
      else setErro(r.erro);
    });
    return () => void (vivo = false);
  }, [projetoId, arquivo, versao]);

  if (!arquivos) return <p className="codigo-nota">Abrindo os arquivos.</p>;
  if (!arquivos.length)
    return (
      <div className="painel-vazio">
        <h2>A pasta ainda está vazia</h2>
        <p>Os arquivos do projeto aparecem aqui assim que a IA ou você criar o primeiro.</p>
      </div>
    );
  const atual = lido && lido.arquivo === arquivo ? lido : undefined;
  const linhas = atual?.texto.split(/\r\n|\r|\n/) ?? [];
  if (linhas.length > 1 && !linhas.at(-1)) linhas.pop();
  const ajustes = arquivo === "ajustes.js";
  const mudouPorFora = !!edicao && !!atual && atual.marca !== edicao.marca;

  async function salvar() {
    if (!edicao) return;
    setSalvando(true);
    const r = await api<{ mudouAntes: boolean; erroNaLinha?: number }>("POST", `/projetos/${projetoId}/ajustes`, edicao);
    setSalvando(false);
    if (!r.ok) return setAviso(r.erro);
    if (r.dados.mudouAntes) return setAviso("O arquivo mudou enquanto você escrevia. Nada foi gravado, e o seu texto continua aqui: copie o que precisar, cancele e edite a versão nova.");
    setEdicao(undefined);
    setAviso(r.dados.erroNaLinha ? `Salvo. Há um erro de escrita perto da linha ${r.dados.erroNaLinha}: os controles voltam quando ele for consertado.` : "Salvo.");
    await oficina.atualizar();
  }

  return (
    <div className="codigo">
      <div className="codigo-arquivos" role="group" aria-label="Arquivos do projeto">
        {arquivos.map((a) => (
          <button key={a} type="button" aria-pressed={a === arquivo} disabled={!!edicao && a !== arquivo} onClick={() => (setEscolhido(a), setAviso(""))}>
            <FileCode2 size={14} aria-hidden="true" /> {a}
          </button>
        ))}
      </div>
      <div className="codigo-topo">
        <p>{ajustes ? "As linhas marcadas são as que o Painel muda." : "Só leitura. Para mudar, peça na conversa ou abra o arquivo na pasta do projeto."}</p>
        {ajustes && atual && !edicao && (
          <button type="button" className="botao" onClick={() => (setEdicao({ texto: atual.texto.replace(/\r\n/g, "\n"), marca: atual.marca }), setAviso(""))}>
            <Pencil size={14} aria-hidden="true" /> Editar
          </button>
        )}
      </div>
      {(aviso || mudouPorFora) && (
        <p className="painel-alerta" role="status">
          <TriangleAlert size={16} aria-hidden="true" /> {aviso || "O arquivo mudou enquanto você escrevia. O seu texto continua aqui, mas não dá para salvar por cima."}
        </p>
      )}
      {erro ? (
        <p className="codigo-nota">{erro}</p>
      ) : edicao && ajustes ? (
        <form
          className="codigo-editor"
          onSubmit={(e) => {
            e.preventDefault();
            void salvar();
          }}
        >
          <textarea
            aria-label="Texto do ajustes.js"
            value={edicao.texto}
            spellCheck={false}
            autoFocus
            rows={Math.min(24, edicao.texto.split("\n").length + 1)}
            onChange={(e) => setEdicao({ ...edicao, texto: e.target.value })}
            onKeyDown={(e) => {
              if (e.ctrlKey && e.key.toLowerCase() === "s") e.preventDefault(), void salvar();
              else if (e.key === "Escape") e.stopPropagation();
            }}
          />
          <div className="codigo-acoes">
            <button type="submit" className="botao claro" disabled={salvando || mudouPorFora}>
              Salvar
            </button>
            <button type="button" className="botao" onClick={() => (setEdicao(undefined), setAviso(""))}>
              Cancelar
            </button>
          </div>
        </form>
      ) : atual ? (
        <pre className="codigo-texto" tabIndex={0} aria-label={`Conteúdo de ${arquivo}`}>
          {linhas.map((linha, i) => {
            const c = ajustes ? painel.controles.find((x) => x.linha === i + 1) : undefined;
            const sobre = c ? `${c.rotulo}: ${c.explicacao}` : ajustes ? sobreALinha(linha) : undefined;
            return (
              <span key={i} className={`linha${c ? " ligada" : ""}${c && acesas.has(c.chave) ? " acesa" : ""}`}>
                <i aria-hidden="true">{i + 1}</i>
                <code>{linha || " "}</code>
                {sobre && <small>{sobre}</small>}
              </span>
            );
          })}
        </pre>
      ) : (
        <p className="codigo-nota">Abrindo {arquivo}.</p>
      )}
    </div>
  );
}
