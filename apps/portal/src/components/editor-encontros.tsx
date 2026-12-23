"use client";

import { startTransition, useActionState, useState } from "react";
import type { ResultadoTurma } from "@/server/tipos";
import { dataLonga, faixaHoraria, paraInputDate } from "@/lib/datas";
import { hoje, plural } from "@/lib/texto";
import { BlocoData } from "./pecas";
import { Confirmar } from "./dialogo";
import { useEnvio } from "./envio";

type AcaoEstado = (
  anterior: ResultadoTurma | null,
  dados: FormData,
) => Promise<ResultadoTurma>;
type AcaoSimples = (dados: FormData) => Promise<void>;

export type EncontroItem = {
  id: string;
  ordem: number;
  titulo: string | null;
  pauta: string | null;
  data: Date;
  horaInicio: string | null;
  horaFim: string | null;
  modalidade: string;
  local: string | null;
  endereco: string | null;
  sala: string | null;
  linkOnline: string | null;
  canceladoEm: Date | null;
  motivoCancelamento: string | null;
  presencasRegistradas: number;
};

function Aviso({ estado }: { estado: ResultadoTurma | null }) {
  if (!estado) return null;
  return (
    <p
      role="status"
      className={`mt-3 rounded-xl border px-4 py-2 text-sm ${
        estado.ok
          ? "border-lima bg-alto text-texto"
          : "border-perigo bg-alto text-texto"
      }`}
    >
      {estado.mensagem}
    </p>
  );
}

/**
 * Encontros da turma.
 *
 * Dois caminhos: o gerador em série, para o caso comum de encontros
 * semanais, e a edição encontro a encontro, para quando a realidade muda —
 * remarcar o terceiro, trocar a sala do último, cancelar por chuva.
 */
export function EditorEncontros({
  cohortId,
  encontros,
  modalidadeTurma,
  acaoGerar,
  acaoAdicionar,
  acaoEditar,
  acaoCancelar,
  acaoReativar,
  acaoRemover,
}: {
  cohortId: string;
  encontros: EncontroItem[];
  modalidadeTurma: string;
  acaoGerar: AcaoEstado;
  acaoAdicionar: AcaoEstado;
  acaoEditar: AcaoEstado;
  acaoCancelar: AcaoSimples;
  acaoReativar: AcaoSimples;
  acaoRemover: AcaoSimples;
}) {
  const [estadoGerar, gerar, gerando] = useActionState(acaoGerar, null);
  const [estadoAdd, adicionar, adicionando] = useActionState(acaoAdicionar, null);
  const [estadoEditar, editar, editandoAcao] = useActionState(acaoEditar, null);

  const envioGerar = useEnvio(gerar, estadoGerar);
  const envioAdd = useEnvio(adicionar, estadoAdd);
  const [mostrarGerador, setMostrarGerador] = useState(encontros.length === 0);
  const [mostrarAvulso, setMostrarAvulso] = useState(false);
  const [emEdicao, setEmEdicao] = useState<string | null>(null);

  const ativos = encontros.filter((e) => !e.canceladoEm).length;
  const proximoId = encontros.filter((e) => !e.canceladoEm && e.data >= hoje()).sort((a, b) => a.data.getTime() - b.data.getTime())[0]?.id;

  return (
    <section className="painel">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="titulo-painel">Encontros</h2>
          <p className="mt-1 text-suave">
            {encontros.length === 0
              ? "Nenhum encontro marcado ainda."
              : `${plural(ativos, "encontro ativo", "encontros ativos")}${
                  encontros.length - ativos > 0 ? `, ${plural(encontros.length - ativos, "cancelado", "cancelados")}` : ""
                }`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 nao-imprimir">
          <button
            onClick={() => {
              setMostrarGerador((v) => !v);
              setMostrarAvulso(false);
            }}
            className="btn-secundario text-sm"
          >
            Gerar em série
          </button>
          <button
            onClick={() => {
              setMostrarAvulso((v) => !v);
              setMostrarGerador(false);
            }}
            className="btn-secundario text-sm"
          >
            Um encontro
          </button>
        </div>
      </div>

      {/* ---------- Gerador de recorrência ---------- */}
      {mostrarGerador && (
        <form
          action={gerar}
          {...envioGerar}
          className="mb-5 rounded-xl border-2 border-linha bg-alto p-4"
        >
          <input type="hidden" name="cohortId" value={cohortId} />
          <p className="mb-3 font-titulo text-sm font-bold text-texto">
            Encontros semanais
          </p>
          <p className="mb-3 text-sm text-texto">
            O dia da semana vem da primeira data. Depois de gerar, cada encontro
            pode ser ajustado individualmente.
          </p>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="primeiraData"
                className="rotulo"
              >
                Primeiro encontro
              </label>
              <input
                id="primeiraData"
                name="primeiraData"
                type="date"
                required
                className="campo"
              />
            </div>
            <div>
              <label
                htmlFor="quantidade"
                className="rotulo"
              >
                Quantos
              </label>
              <input
                id="quantidade"
                name="quantidade"
                type="number"
                min={1}
                max={60}
                defaultValue={4}
                required
                className="campo"
              />
            </div>
            <div>
              <label
                htmlFor="intervaloSemanas"
                className="rotulo"
              >
                A cada
              </label>
              <select
                id="intervaloSemanas"
                name="intervaloSemanas"
                defaultValue="1"
                className="campo"
              >
                <option value="1">1 semana</option>
                <option value="2">2 semanas</option>
                <option value="3">3 semanas</option>
                <option value="4">4 semanas</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="horaInicioSerie"
                className="rotulo"
              >
                Início
              </label>
              <input
                id="horaInicioSerie"
                name="horaInicio"
                placeholder="19:00"
                className="campo"
              />
            </div>
            <div>
              <label
                htmlFor="horaFimSerie"
                className="rotulo"
              >
                Fim
              </label>
              <input
                id="horaFimSerie"
                name="horaFim"
                placeholder="22:00"
                className="campo"
              />
            </div>
          </div>

          <button type="submit" disabled={gerando} className="btn-primario mt-3">
            {gerando ? "Gerando…" : "Gerar encontros"}
          </button>
          <Aviso estado={estadoGerar} />
        </form>
      )}

      {/* ---------- Encontro avulso ---------- */}
      {mostrarAvulso && (
        <form action={adicionar} {...envioAdd} className="mb-5 rounded-xl border-2 border-linha p-4">
          <input type="hidden" name="cohortId" value={cohortId} />
          <CamposEncontro modalidadeTurma={modalidadeTurma} />
          <button type="submit" disabled={adicionando} className="btn-primario mt-3">
            {adicionando ? "Adicionando…" : "Adicionar encontro"}
          </button>
          <Aviso estado={estadoAdd} />
        </form>
      )}

      {/* ---------- Lista ---------- */}
      {encontros.length === 0 ? (
        <p className="py-6 text-center text-fraco">
          Use “Gerar em série” para criar os encontros de uma vez.
        </p>
      ) : (
        <ol className="lista">
          {encontros.map((e) => {
            const cancelado = Boolean(e.canceladoEm);
            const editando = emEdicao === e.id;
            const nome = e.titulo || `Encontro ${e.ordem}`;
            const onde = e.modalidade === "REMOTO" ? "Remoto" : [e.local, e.sala].filter(Boolean).join(", ") || "Presencial";

            return (
              <li key={e.id}>
                <div className="flex items-start gap-3">
                  <BlocoData data={e.data} apagado={cancelado || e.data < hoje()} destaque={e.id === proximoId} />
                  <div className="min-w-0 flex-1">
                    <p className={`font-semibold ${cancelado ? "text-fraco line-through" : ""}`}>{nome}</p>
                    <p className="text-[13px] text-fraco">{[dataLonga(e.data), faixaHoraria(e.horaInicio, e.horaFim), onde].filter(Boolean).join(", ")}</p>
                    <p className="mt-1 flex flex-wrap gap-1.5 empty:hidden">
                      {cancelado && <span className="selo-perigo">Cancelado</span>}
                      {e.presencasRegistradas > 0 && <span className="selo">Chamada feita ({e.presencasRegistradas})</span>}
                    </p>
                    {cancelado && e.motivoCancelamento && <p className="text-sm text-suave">Motivo: {e.motivoCancelamento}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEmEdicao(editando ? null : e.id)}
                    aria-expanded={editando}
                    aria-label={`${editando ? "Fechar" : "Editar"} ${nome}`}
                    className="btn-fantasma nao-imprimir shrink-0 text-sm"
                  >
                    {editando ? "Fechar" : "Editar"}
                  </button>
                </div>

                {editando && (
                  <div className="nao-imprimir mt-3 rounded-xl bg-chao/60 p-4">
                    <form
                      action={editar}
                      onSubmit={(ev) => {
                        ev.preventDefault();
                        const dados = new FormData(ev.currentTarget);
                        startTransition(() => editar(dados));
                      }}
                    >
                      <input type="hidden" name="id" value={e.id} />
                      <input type="hidden" name="cohortId" value={cohortId} />
                      <CamposEncontro modalidadeTurma={modalidadeTurma} encontro={e} />
                      <button type="submit" disabled={editandoAcao} className="btn-primario mt-3">
                        {editandoAcao ? "Salvando…" : "Salvar encontro"}
                      </button>
                      <Aviso estado={estadoEditar} />
                    </form>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-linha pt-4">
                      {cancelado ? (
                        <form action={acaoReativar}>
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="cohortId" value={cohortId} />
                          <button type="submit" className="btn-secundario">Reativar encontro</button>
                        </form>
                      ) : (
                        <Confirmar acao={acaoCancelar} campos={{ id: e.id, cohortId }} rotulo="Cancelar encontro" titulo={`Cancelar ${nome}?`} confirmar="Cancelar o encontro">
                          <p>O aluno vê o encontro riscado, com o motivo. A chamada deste dia deixa de contar, e dá para reativar depois.</p>
                          <label className="block">
                            <span className="rotulo">Motivo (o aluno vê)</span>
                            <input name="motivo" className="campo" />
                          </label>
                        </Confirmar>
                      )}
                      {/* Só some de vez o que ainda não tem chamada registrada. */}
                      {e.presencasRegistradas === 0 && (
                        <Confirmar acao={acaoRemover} campos={{ id: e.id, cohortId }} rotulo="Excluir" nomeAcessivel={`Excluir ${nome}`} titulo={`Excluir ${nome}?`} confirmar="Excluir o encontro">
                          <p>O encontro some da turma e da tela do aluno. Não dá para desfazer. Para avisar que não vai ter aula, prefira cancelar.</p>
                        </Confirmar>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** Campos compartilhados entre adicionar e editar um encontro. */
function CamposEncontro({
  modalidadeTurma,
  encontro,
}: {
  modalidadeTurma: string;
  encontro?: EncontroItem;
}) {
  const [modalidade, setModalidade] = useState(
    encontro?.modalidade ?? (modalidadeTurma === "ONLINE" ? "REMOTO" : "PRESENCIAL"),
  );

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="rotulo">Data</label>
          <input
            name="data"
            type="date"
            required
            defaultValue={encontro ? paraInputDate(encontro.data) : ""}
            className="campo"
          />
        </div>
        <div>
          <label className="rotulo">Início</label>
          <input
            name="horaInicio"
            placeholder="19:00"
            defaultValue={encontro?.horaInicio ?? ""}
            className="campo"
          />
        </div>
        <div>
          <label className="rotulo">Fim</label>
          <input
            name="horaFim"
            placeholder="22:00"
            defaultValue={encontro?.horaFim ?? ""}
            className="campo"
          />
        </div>
        <div>
          <label className="rotulo">Modalidade</label>
          <select
            name="modalidade"
            value={modalidade}
            onChange={(ev) => setModalidade(ev.target.value)}
            className="campo"
          >
            <option value="PRESENCIAL">Presencial</option>
            <option value="REMOTO">Remoto</option>
          </select>
        </div>
      </div>

      <div>
        <label className="rotulo">
          Tema <span className="font-normal text-fraco">(opcional)</span>
        </label>
        <input
          name="titulo"
          placeholder="Ex: O que é IA"
          defaultValue={encontro?.titulo ?? ""}
          className="campo"
        />
      </div>

      {modalidade === "REMOTO" ? (
        <div>
          <label className="rotulo">
            Link da sala
          </label>
          <input
            name="linkOnline"
            placeholder="https://meet.google.com/..."
            defaultValue={encontro?.linkOnline ?? ""}
            className="campo"
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="rotulo">
              Local <span className="font-normal text-fraco">(se diferente)</span>
            </label>
            <input
              name="local"
              defaultValue={encontro?.local ?? ""}
              className="campo"
            />
          </div>
          <div>
            <label className="rotulo">Sala</label>
            <input name="sala" defaultValue={encontro?.sala ?? ""} className="campo" />
          </div>
          <div>
            <label className="rotulo">Endereço</label>
            <input
              name="endereco"
              defaultValue={encontro?.endereco ?? ""}
              className="campo"
            />
          </div>
        </div>
      )}

      <div>
        <label className="rotulo">
          Pauta <span className="font-normal text-fraco">(o aluno vê)</span>
        </label>
        <textarea
          name="pauta"
          rows={2}
          defaultValue={encontro?.pauta ?? ""}
          placeholder="O que será tratado neste encontro"
          className="campo"
        />
      </div>
    </div>
  );
}
