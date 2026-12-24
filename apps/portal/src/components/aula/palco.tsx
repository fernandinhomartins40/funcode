import "./palco.css";
import { Check, Smartphone } from "lucide-react";
import { altura, quebrar, type SlidePublico, type Trecho } from "@funcode/db/roteiro";
import { Rico } from "../rico";
import { Linhas, nomeDaLinguagem } from "./codigo";
import type { VotacaoNaTela } from "./tipos";

export type Entrada = { endereco: string; qr: string };
export const LETRAS = "ABCD";
const u = (n: number) => `calc(var(--u) * ${n})`;

/** Letra do código: a maior que ainda deixa todas as linhas e a mais comprida dentro da área. */
function letra(codigo: string, colunas: number, alturaLivre: number, maximo: number) {
  const linhas = quebrar(codigo, colunas);
  const larga = Math.max(30, ...linhas.map((l) => l.texto.length));
  return Math.floor(Math.min(maximo, 1090 / (larga * 0.6), alturaLivre / (linhas.length * 1.42)) * 10) / 10;
}

function Codigo({ codigo, linguagem, alturaLivre, colunas = 72, maximo = 30 }: { codigo: string; linguagem: string; alturaLivre: number; colunas?: number; maximo?: number }) {
  return (
    <div className="q-painel">
      {linguagem && <span className="q-lingua">{nomeDaLinguagem(linguagem)}</span>}
      <pre className="q-codigo" style={{ fontSize: u(letra(codigo, colunas, alturaLivre, maximo)) }}>
        <Linhas codigo={codigo} linguagem={linguagem} colunas={colunas} />
      </pre>
    </div>
  );
}

function Bloco({ b, alturaDoCodigo }: { b: Trecho; alturaDoCodigo: number }) {
  switch (b.tipo) {
    case "texto":
      return <p><Rico>{b.texto}</Rico></p>;
    case "lista": {
      const Lista = b.numerada ? "ol" : "ul";
      return (
        <Lista className="q-lista">
          {b.itens.map((item, i) => (
            <li key={i}>
              {b.numerada ? <span aria-hidden="true" className="q-numero">{(b.inicio ?? 1) + i}</span> : <span aria-hidden="true" className={b.marcar ? "q-caixa" : "q-marca"} />}
              <span><Rico>{item}</Rico></span>
            </li>
          ))}
        </Lista>
      );
    }
    case "tabela":
      return (
        <table className="q-tabela">
          <thead>
            <tr>{b.cabeca.map((c, i) => <th key={i} scope="col"><Rico>{c}</Rico></th>)}</tr>
          </thead>
          <tbody>
            {b.linhas.map((l, i) => (
              <tr key={i}>{l.map((c, j) => <td key={j}><Rico>{c}</Rico></td>)}</tr>
            ))}
          </tbody>
        </table>
      );
    case "codigo":
      return <Codigo codigo={b.codigo} linguagem={b.linguagem} alturaLivre={alturaDoCodigo} />;
    case "pedido":
      return (
        <figure className="q-pedido">
          <b>{b.titulo}</b>
          {b.texto}
        </figure>
      );
  }
}

/** A pergunta com as opções; depois de encerrada, as barras, a certa e o porquê. */
function VotacaoNoTelao({ slide, votacao }: { slide: SlidePublico; votacao: VotacaoNaTela | null }) {
  const v = slide.votacao!;
  const fechada = votacao?.situacao === "encerrada";
  const total = votacao?.totais?.reduce((a, b) => a + b, 0) ?? 0;
  return (
    <div className="q-miolo" style={{ gap: u(18) }}>
      <p className="font-titulo font-bold" style={{ fontSize: u(36), lineHeight: 1.25 }}>{v.pergunta}</p>
      {v.codigo && !fechada && <Codigo codigo={v.codigo} linguagem="" alturaLivre={v.opcoes.length > 3 ? 160 : 215} colunas={64} maximo={24} />}
      <ol className="q-opcoes">
        {v.opcoes.map((o, i) => {
          const pct = total ? Math.round(((votacao?.totais?.[i] ?? 0) / total) * 100) : 0;
          const certa = fechada && votacao.correta === i;
          return (
            <li key={i} className={`q-opcao ${certa ? "q-certa" : ""}`}>
              {fechada && <span aria-hidden="true" className="q-barra" style={{ width: `${pct}%` }} />}
              <span aria-hidden="true" className="q-letra">{LETRAS[i]}</span>
              <span>{o}</span>
              {certa && (
                <>
                  <Check aria-hidden="true" className="shrink-0 text-lima" style={{ width: u(34), height: u(34) }} strokeWidth={3.5} />
                  <span className="sr-only">resposta certa</span>
                </>
              )}
              {fechada && <span className="q-pct">{pct}%</span>}
            </li>
          );
        })}
      </ol>
      {fechada && votacao.explicacao && <p className="text-suave" style={{ fontSize: u(24) }}>{votacao.explicacao}</p>}
    </div>
  );
}

function Abertura({ slide, entrada }: { slide: SlidePublico; entrada: Entrada }) {
  const a = slide.abertura!;
  return (
    <div className="flex flex-1 items-center" style={{ gap: u(48), minHeight: 0 }}>
      <div className="flex-1">
        <p className="font-titulo font-bold text-lima" style={{ fontSize: u(26) }}>Semana {a.semana} · {a.etapa}</p>
        <h1 className="font-extrabold" style={{ fontSize: u(68), lineHeight: 1.08, margin: `${u(14)} 0 ${u(30)}` }}>{slide.titulo}</h1>
        <dl className="grid" style={{ gap: u(18), fontSize: u(28), lineHeight: 1.35 }}>
          <div>
            <dt className="font-bold text-lilas" style={{ fontSize: u(20) }}>Projeto</dt>
            <dd><Rico>{a.projeto}</Rico></dd>
          </div>
          <div>
            <dt className="font-bold text-lilas" style={{ fontSize: u(20) }}>No fim da semana</dt>
            <dd><Rico>{a.entrega}</Rico></dd>
          </div>
        </dl>
      </div>
      <Convite entrada={entrada} />
    </div>
  );
}

/** Como entrar pelo celular: o código para a câmera e o endereço escrito. */
export function Convite({ entrada }: { entrada: Entrada }) {
  return (
    <figure className="shrink-0 bg-roxo text-center text-white" style={{ width: u(360), padding: u(30), borderRadius: u(28) }}>
      <img src={entrada.qr} alt={`Código QR para ${entrada.endereco}`} className="mx-auto block bg-white" style={{ width: u(268), height: u(268), borderRadius: u(14), padding: u(8) }} />
      <figcaption>
        <span className="block font-titulo font-extrabold" style={{ fontSize: u(30), marginTop: u(16) }}>Entre pelo celular</span>
        <span className="block font-semibold text-lima" style={{ fontSize: u(21) }}>{entrada.endereco}</span>
      </figcaption>
    </figure>
  );
}

const FIGURA: Record<string, { arte: string; largura: number }> = {
  Intervalo: { arte: "programando", largura: 330 },
  "Para a turma responder": { arte: "pensativo", largura: 300 },
  fechamento: { arte: "comemorando", largura: 280 },
};

export function Palco({
  slide,
  votacao = null,
  numero,
  total,
  entrada,
  miniatura = false,
}: {
  slide: SlidePublico;
  votacao?: VotacaoNaTela | null;
  numero: number;
  total: number;
  entrada: Entrada;
  miniatura?: boolean;
}) {
  const figura = FIGURA[slide.tipo] ?? FIGURA[slide.titulo];
  const texto = slide.blocos.reduce((s, b) => s + (b.tipo === "codigo" ? 0 : altura(b)), 0);
  const codigos = slide.blocos.filter((b) => b.tipo === "codigo").length;
  // Pouco texto ganha letra maior: sobra espaço e o fundo da sala agradece.
  const tamanho = slide.tipo === "codigo" ? 28 : texto <= 4.2 ? 40 : texto <= 6.5 ? 35 : 31;
  return (
    <div className="palco" inert={miniatura || undefined}>
      <div className="quadro">
        {slide.tipo === "abertura" ? (
          <Abertura slide={slide} entrada={entrada} />
        ) : (
          <>
            <h1 className="q-titulo">
              {slide.titulo}
              {slide.tipo === "votacao" ? (
                <span className="q-parte flex items-center" style={{ gap: u(10), fontSize: u(24), color: votacao?.situacao === "aberta" ? "#c9fa45" : undefined }}>
                  {votacao?.situacao === "aberta" && <Smartphone aria-hidden="true" style={{ width: u(28), height: u(28) }} />}
                  {votacao?.situacao === "aberta" ? `Vote pelo celular · ${votacao.votos} ${votacao.votos === 1 ? "voto" : "votos"}` : votacao?.situacao === "encerrada" ? `Resultado · ${votacao.votos} ${votacao.votos === 1 ? "voto" : "votos"}` : "Leia antes de votar"}
                </span>
              ) : (
                slide.parte && <span className="q-parte">{slide.parte}</span>
              )}
            </h1>
            {slide.votacao ? (
              <VotacaoNoTelao slide={slide} votacao={votacao} />
            ) : (
              <div className="q-miolo" style={{ fontSize: u(tamanho), paddingRight: figura ? u(figura.largura + 24) : undefined }}>
                {slide.blocos.map((b, i) => (
                  <Bloco key={i} b={b} alturaDoCodigo={(500 - texto * 40) / Math.max(1, codigos) - 70} />
                ))}
              </div>
            )}
            {figura && <img src={`/arte/codey-${figura.arte}.webp`} alt="" className="q-figura" style={{ height: u(figura.largura + 20), maxWidth: u(figura.largura), objectFit: "contain", objectPosition: "bottom" }} />}
          </>
        )}
        <footer className="q-rodape">
          <span>{slide.momento}</span>
          <span>
            {slide.tipo !== "abertura" && <>Pelo celular: <strong>{entrada.endereco}</strong><span style={{ margin: `0 ${u(14)}` }}>·</span></>}
            {numero} de {total}
          </span>
        </footer>
        <span aria-hidden="true" className="q-andamento" style={{ width: `${(numero / total) * 100}%` }} />
      </div>
    </div>
  );
}
