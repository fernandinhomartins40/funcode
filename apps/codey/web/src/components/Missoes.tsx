import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, FolderOpen, FolderPlus, Lock, Play, RotateCcw } from "lucide-react";
import apontando from "@/img/apontando.webp";
import type { PerfilResumo, ProjetoResumo, Provedor } from "../../../src/tipos";
import type { MissaoDaTrilha, MissaoNoProjeto, Missoes as Dados } from "@/lib/ensino";
import { NOME_PROVEDOR, PROVEDORES } from "@/lib/projetos";
import { Gaveta, PontoIa } from "./Gaveta";

const Barra = ({ feitos, total }: { feitos: number; total: number }) => (
  <span className="barra-missao" role="img" aria-label={`${feitos} de ${total} passos feitos`}>
    {Array.from({ length: total }, (_, i) => (
      <i key={i} className={i < feitos ? "feito" : undefined} />
    ))}
  </span>
);

/** A trilha das 12 semanas: o que dá para continuar, o que dá para começar e o que ainda vai chegar. */
export function Missoes({ dados: d, projetos, onComecar, onAbrir }: { dados: Dados; projetos: ProjetoResumo[]; onComecar: (missao: string) => void; onAbrir: (m: MissaoNoProjeto) => void }) {
  const nome = (id: string) => projetos.find((p) => p.id === id)?.nome ?? "projeto";
  const abertas = d.semanas.filter((s) => s.missoes.length);
  const depois = d.semanas.filter((s) => !s.missoes.length);
  const proxima = d.proxima();
  if (!d.carregou) return <main className="flex flex-1 items-center justify-center text-[13px] text-fg-3">Carregando as missões.</main>;
  return (
    <main className="missoes">
      <div className="missoes-dentro">
        <header className="missoes-topo">
          <div>
            <h1>Missões</h1>
            <p>Cada missão vira um projeto seu, no seu computador. Faça os passos e o Codey confere.</p>
          </div>
          <img src={apontando} alt="" />
        </header>

        {d.emAndamento.length > 0 && (
          <section aria-labelledby="continuar-titulo">
            <h2 id="continuar-titulo">Em andamento</h2>
            <ul className="em-andamento">
              {d.emAndamento.map((m) => (
                <li key={`${m.projetoId}-${m.missao.id}`}>
                  <button type="button" onClick={() => onAbrir(m)}>
                    <span className="min-w-0 flex-1">
                      <b>{m.missao.titulo}</b>
                      <small>
                        Em {nome(m.projetoId)}. Falta: {m.missao.passos[m.atual].titulo}
                      </small>
                      <Barra feitos={m.feitos.length} total={m.missao.passos.length} />
                    </span>
                    <span className="continuar">
                      Continuar <ArrowRight size={16} aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {abertas.map((s) => {
          const prontas = s.missoes.filter((m) => d.terminada(m.id)).length;
          return (
            <section key={s.numero} className="semana" aria-labelledby={`semana-${s.numero}`}>
              <header>
                <span className="semana-numero" aria-hidden="true">
                  {s.numero}
                </span>
                <div>
                  <h2 id={`semana-${s.numero}`}>
                    <span className="sr-only">Semana {s.numero}: </span>
                    {s.titulo}
                  </h2>
                  <p>Projeto da semana: {s.projeto}.</p>
                </div>
                <span className="semana-conta">
                  {prontas} de {s.missoes.length} {s.missoes.length === 1 ? "completa" : "completas"}
                </span>
              </header>
              <ol>
                {s.missoes.map((m, i) => (
                  <Uma key={m.id} m={m} numero={i + 1} vezes={d.andamentos.filter((a) => a.missao.id === m.id)} daVez={m.id === proxima?.id} nome={nome} onComecar={() => onComecar(m.id)} onAbrir={onAbrir} />
                ))}
              </ol>
            </section>
          );
        })}

        {depois.length > 0 && (
          <section aria-labelledby="depois-titulo">
            <h2 id="depois-titulo">Ainda não disponíveis</h2>
            <p className="nota-missoes">As missões destas semanas chegam nas próximas versões do Codey.</p>
            <ol className="semanas-depois">
              {depois.map((s) => (
                <li key={s.numero}>
                  <span className="semana-numero" aria-hidden="true">
                    {s.numero}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="sr-only">Semana {s.numero}: </span>
                    {s.titulo}
                  </span>
                  <Lock size={15} aria-hidden="true" />
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </main>
  );
}

function Uma({ m, numero, vezes, daVez, nome, onComecar, onAbrir }: { m: MissaoDaTrilha; numero: number; vezes: MissaoNoProjeto[]; daVez: boolean; nome: (id: string) => string; onComecar: () => void; onAbrir: (m: MissaoNoProjeto) => void }) {
  const terminou = vezes.some((v) => v.terminou);
  return (
    <li className={`missao${terminou ? " completa" : ""}${daVez ? " da-vez" : ""}`}>
      <span className={`num${terminou ? " feito" : ""}`} aria-hidden="true">
        {terminou ? <Check size={14} strokeWidth={3} /> : numero}
      </span>
      <div className="missao-corpo">
        <h3>{m.titulo}</h3>
        <p>
          {terminou ? "Completa. " : ""}
          {m.passos.length} passos: {m.passos.map((p) => p.titulo.charAt(0).toLowerCase() + p.titulo.slice(1)).join(", ")}.
        </p>
        {vezes.length > 0 && (
          <ul className="missao-projetos" aria-label="Projetos desta missão">
            {vezes.map((v) => (
              <li key={v.projetoId}>
                <button type="button" onClick={() => onAbrir(v)} aria-label={`Abrir ${nome(v.projetoId)}`}>
                  <FolderOpen size={14} aria-hidden="true" /> {nome(v.projetoId)}
                  <small>{v.terminou ? "completa" : `${v.feitos.length} de ${m.passos.length}`}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {!m.disponivel ? (
        <span className="missao-depois">Ainda não disponível</span>
      ) : vezes.length ? (
        <button type="button" className="botao" aria-label={`Começar de novo: ${m.titulo}`} onClick={onComecar}>
          <RotateCcw size={15} aria-hidden="true" /> Começar de novo
        </button>
      ) : (
        <button type="button" className={`botao${daVez ? " claro" : ""}`} aria-label={`Começar: ${m.titulo}`} onClick={onComecar}>
          <Play size={15} aria-hidden="true" /> Começar
        </button>
      )}
    </li>
  );
}

/** Nome que o projeto novo ganha se o aluno não mudar. O da semana 1 é o que a missão pede. */
const NOME_DO_PROJETO: Partial<Record<MissaoDaTrilha["modelo"], string>> = { pagina: "minha-pagina" };

/** Onde a missão vai acontecer: num projeto novo ou num que já existe. Nada é criado antes do Começar. */
export function ComecarMissao({
  missao,
  dados: d,
  projetos,
  perfis,
  onFechar,
  onComecou,
  onContas,
}: {
  missao?: MissaoDaTrilha;
  dados: Dados;
  projetos: ProjetoResumo[];
  perfis: PerfilResumo[];
  onFechar: () => void;
  onComecou: (projetoId: string) => void;
  onContas: () => void;
}) {
  return (
    <Gaveta aberta={missao?.id} titulo={missao?.titulo ?? ""} onFechar={onFechar}>
      {missao && <Escolhas key={missao.id} missao={missao} dados={d} projetos={projetos} perfis={perfis} onComecou={onComecou} onContas={onContas} />}
    </Gaveta>
  );
}

function Escolhas({ missao: m, dados: d, projetos, perfis, onComecou, onContas }: { missao: MissaoDaTrilha; dados: Dados; projetos: ProjetoResumo[]; perfis: PerfilResumo[]; onComecou: (projetoId: string) => void; onContas: () => void }) {
  const ias = PROVEDORES.filter((x) => perfis.some((p) => p.provedor === x && p.logado !== false));
  // Onde ela já foi começada se continua, não se começa: recomeçar é sempre num projeto novo, e o antigo fica inteiro.
  const livres = projetos.filter((p) => !d.andamentos.some((a) => a.projetoId === p.id && a.missao.id === m.id));
  const anterior = livres.find((p) => p.id === d.projetoAnterior(m.id));
  const [onde, setOnde] = useState<string>(anterior?.id ?? "novo");
  const [nome, setNome] = useState(NOME_DO_PROJETO[m.modelo] ?? m.titulo);
  const [ia, setIa] = useState<Provedor | undefined>(ias[0]);
  const [indo, setIndo] = useState(false);
  const vivo = useRef(true);
  useEffect(() => ((vivo.current = true), () => void (vivo.current = false)), []);
  const novo = onde === "novo";
  const escolhido = ia && ias.includes(ia) ? ia : ias[0];
  const pronto = !indo && (!novo || (!!nome.trim() && !!escolhido));
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!pronto) return;
    setIndo(true);
    const id = await d.comecar(novo ? { missao: m.id, nome: nome.trim(), provedor: escolhido } : { missao: m.id, projetoId: onde });
    if (vivo.current) setIndo(false);
    if (id) onComecou(id);
  };
  const outros = livres.filter((p) => p !== anterior);
  return (
    <form className="comecar" onSubmit={(e) => void enviar(e)}>
      <fieldset>
        <legend>Onde fazer</legend>
        {anterior && (
          <label className={onde === anterior.id ? "marcada" : undefined}>
            <input type="radio" name="onde" checked={onde === anterior.id} onChange={() => setOnde(anterior.id)} />
            <span>
              <b>No projeto {anterior.nome}</b>
              <small>Esta missão continua o que você já fez nele.</small>
            </span>
          </label>
        )}
        <label className={novo ? "marcada" : undefined}>
          <input type="radio" name="onde" checked={novo} onChange={() => setOnde("novo")} />
          <span>
            <b>Em um projeto novo</b>
            <small>O Codey cria uma pasta só para ele.</small>
          </span>
        </label>
        {outros.length > 0 && (
          <label className={!novo && onde !== anterior?.id ? "marcada" : undefined}>
            <input type="radio" name="onde" checked={!novo && onde !== anterior?.id} onChange={() => setOnde(outros[0].id)} />
            <span>
              <b>Em outro projeto seu</b>
              <small>Seus arquivos ficam como estão.</small>
            </span>
          </label>
        )}
      </fieldset>

      {!novo && onde !== anterior?.id && (
        <label className="comecar-campo">
          Projeto
          <select className="campo" value={onde} onChange={(e) => setOnde(e.target.value)}>
            {outros.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
      )}
      {novo && (
        <label className="comecar-campo">
          Nome do projeto
          <input className="campo" value={nome} maxLength={60} autoComplete="off" spellCheck={false} onChange={(e) => setNome(e.target.value)} />
        </label>
      )}
      {novo &&
        (ias.length ? (
          <fieldset className="comecar-ias">
            <legend>Quem vai criar com você</legend>
            {ias.map((x) => (
              <label key={x} className={x === escolhido ? "marcada" : undefined}>
                <input type="radio" name="ia" checked={x === escolhido} onChange={() => setIa(x)} />
                <PontoIa ia={x} />
                <b>{NOME_PROVEDOR[x]}</b>
              </label>
            ))}
          </fieldset>
        ) : (
          <div className="comecar-sem-ia">
            <p>Falta conectar uma IA. Quem cria com você é a sua conta do Claude ou do ChatGPT.</p>
            <button type="button" className="botao claro" onClick={onContas}>
              Conectar a IA
            </button>
          </div>
        ))}
      <button type="submit" className="botao claro comecar-ir" disabled={!pronto}>
        {novo ? <FolderPlus size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />} {indo ? "Preparando" : novo ? "Criar e começar" : "Começar"}
      </button>
    </form>
  );
}
