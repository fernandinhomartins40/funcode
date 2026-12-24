import { useEffect, useRef, useState, type FormEvent } from "react";
import { FolderOpen, FolderPlus, ListChecks } from "lucide-react";
import jogo from "@/img/modelo-jogo.webp";
import pagina from "@/img/modelo-pagina.webp";
import quiz from "@/img/modelo-quiz.webp";
import { NOME_PROVEDOR, PROVEDORES } from "@/lib/projetos";
import { api, mostrarErro } from "@/lib/socket";
import type { PerfilResumo, Provedor } from "../../../src/tipos";
import { Esfera } from "./Esfera";
import { Gaveta, PontoIa } from "./Gaveta";

const MODELOS = [
  { id: "pagina", nome: "Página", texto: "Uma página de apresentação, com cores, textos e um botão.", imagem: pagina, projeto: "minha-pagina" },
  { id: "quiz", nome: "Quiz", texto: "Perguntas, pontos, tempo e resultado. Troque as perguntas pelas suas.", imagem: quiz, projeto: "meu-quiz" },
  { id: "jogo-nave", nome: "Jogo da nave", texto: "Desvie dos asteroides, no teclado ou no toque.", imagem: jogo, projeto: "minha-nave" },
] as const;
type Modelo = (typeof MODELOS)[number];

/** A Oficina sem projeto aberto: leva às Missões e aos Projetos, ou começa um projeto a partir de um modelo. */
export function OficinaSemProjeto({ perfis, temProjetos, onMissoes, onProjetos, onContas, onCriado }: { perfis: PerfilResumo[]; temProjetos: boolean; onMissoes: () => void; onProjetos: () => void; onContas: () => void; onCriado: (projetoId: string) => void }) {
  const [modelo, setModelo] = useState<Modelo>();
  return (
    <main className="oficina-vazia">
      <div className="oficina-vazia-dentro">
        <header>
          <Esfera rotulo="Codey" />
          <h1>Abra um projeto na Oficina</h1>
          <p>Aqui o seu projeto roda, o Painel muda os valores dele e o Código mostra cada linha.</p>
          <div className="acoes-vazio">
            <button type="button" className="botao claro" onClick={onMissoes}>
              <ListChecks size={16} aria-hidden="true" /> Ver as missões
            </button>
            <button type="button" className="botao" onClick={onProjetos}>
              <FolderOpen size={16} aria-hidden="true" /> {temProjetos ? "Meus projetos" : "Projetos"}
            </button>
          </div>
        </header>
        <section aria-labelledby="titulo-modelos">
          <h2 id="titulo-modelos">Ou comece de um modelo</h2>
          <ul>
            {MODELOS.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => setModelo(m)}>
                  <img src={m.imagem} alt="" />
                  <b>{m.nome}</b>
                  <span>{m.texto}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Gaveta aberta={modelo?.id} titulo={modelo ? `Novo: ${modelo.nome}` : ""} onFechar={() => setModelo(undefined)}>
        {modelo && <Criar key={modelo.id} modelo={modelo} perfis={perfis} onContas={onContas} onCriado={onCriado} />}
      </Gaveta>
    </main>
  );
}

function Criar({ modelo, perfis, onContas, onCriado }: { modelo: Modelo; perfis: PerfilResumo[]; onContas: () => void; onCriado: (projetoId: string) => void }) {
  const ias = PROVEDORES.filter((x) => perfis.some((p) => p.provedor === x && p.logado !== false));
  const [nome, setNome] = useState<string>(modelo.projeto);
  const [ia, setIa] = useState<Provedor>();
  const [indo, setIndo] = useState(false);
  const vivo = useRef(true);
  useEffect(() => ((vivo.current = true), () => void (vivo.current = false)), []);
  const escolhido = ia && ias.includes(ia) ? ia : ias[0];
  const criar = async (e: FormEvent) => {
    e.preventDefault();
    if (indo || !nome.trim() || !escolhido) return;
    setIndo(true);
    const r = await api<{ projetoId: string }>("POST", "/modelos/comecar", { modelo: modelo.id, nome: nome.trim(), provedor: escolhido });
    if (vivo.current) setIndo(false);
    if (r.ok) onCriado(r.dados.projetoId);
    else mostrarErro(r.erro);
  };
  return (
    <form className="comecar" onSubmit={(e) => void criar(e)}>
      <label className="comecar-campo">
        Nome do projeto
        <input className="campo" value={nome} maxLength={60} autoComplete="off" spellCheck={false} onChange={(e) => setNome(e.target.value)} />
      </label>
      {ias.length ? (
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
      )}
      <button type="submit" className="botao claro comecar-ir" disabled={indo || !nome.trim() || !escolhido}>
        <FolderPlus size={17} aria-hidden="true" /> {indo ? "Preparando" : "Criar o projeto"}
      </button>
    </form>
  );
}
