"use client";

import { useActionState, useState } from "react";
import { Check, CreditCard, Laptop, MapPin, QrCode } from "lucide-react";
import { reais } from "@/lib/dinheiro";
import { inscrever } from "@/server/acoes-pagamento";
import { Aviso } from "./aviso";
import { Dialogo } from "./dialogo";
import { useEnvio } from "./envio";

type Opcao = { id: string; nome: string; online: boolean; detalhe: string; vaga: string };
type Tipo = "turma" | "online";

const CARTAO = "relative flex cursor-pointer gap-3 rounded-xl bg-chao p-4 shadow-[inset_0_0_0_1.5px_#3b3366] transition-shadow hover:shadow-[inset_0_0_0_1.5px_#766bb0] has-[:checked]:bg-alto has-[:checked]:shadow-[inset_0_0_0_2px_#c9fa45] has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-lima";
const RADIO = "mt-0.5 h-5 w-5 shrink-0 cursor-pointer appearance-none rounded-full border-[1.5px] border-contorno bg-chao outline-none checked:border-[6px] checked:border-lima";

function Passo({ numero, titulo, children }: { numero: number; titulo: string; children: React.ReactNode }) {
  return (
    <fieldset className="painel">
      <legend className="float-left mb-4 flex w-full items-center gap-3 font-titulo text-lg font-bold">
        <span aria-hidden="true" className="porta grid h-9 w-8 shrink-0 place-items-center bg-roxo text-base text-white">{numero}</span>
        {titulo}
      </legend>
      <div className="clear-both">{children}</div>
    </fieldset>
  );
}

const mascara = (v: string) =>
  v.replace(/\D/g, "").slice(0, 11).replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3}\.\d{3})(\d)/, "$1.$2").replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, "$1-$2");

export function FormularioInscricao({ turmas, escolhida, precos, termo, versao, minutos, teste }: {
  turmas: Opcao[];
  escolhida: string | null;
  /** Só para mostrar. O servidor lê o preço do banco. */
  precos: Record<Tipo, number>;
  termo: readonly (readonly [string, string])[];
  versao: string;
  minutos: number;
  teste: boolean;
}) {
  const [estado, enviar, pendente] = useActionState(inscrever, null);
  const envio = useEnvio(enviar, estado);
  const presenciais = turmas.filter((t) => !t.online);
  const onlines = turmas.filter((t) => t.online);
  const inicial = turmas.find((t) => t.id === escolhida);
  const [tipo, setTipo] = useState<Tipo>(inicial ? (inicial.online ? "online" : "turma") : presenciais.length ? "turma" : "online");
  const [turma, setTurma] = useState(inicial?.id ?? "");
  const [forma, setForma] = useState<"PIX" | "CREDIT_CARD">("PIX");
  const [cpf, setCpf] = useState("");
  const lista = tipo === "turma" ? presenciais : onlines;
  const atual = turmas.find((t) => t.id === turma);

  const modos = [
    { id: "turma" as const, titulo: "Presencial e online", Icone: MapPin, texto: "12 encontros com professor e turma, mais tudo do portal." },
    { id: "online" as const, titulo: "Só online", Icone: Laptop, texto: "As mesmas lições e missões, no seu ritmo, de onde estiver." },
  ];

  return (
    <form action={enviar} {...envio} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <input type="hidden" name="versao" value={versao} />
      <div className="space-y-5">
        <Passo numero={1} titulo="Como você quer estudar?">
          <div className="grid gap-3 sm:grid-cols-2">
            {modos.map(({ id, titulo, Icone, texto }) => (
              <label key={id} className={CARTAO}>
                <input type="radio" name="modalidade" value={id} checked={tipo === id} onChange={() => { setTipo(id); setTurma(""); }} className={RADIO} />
                <span className="flex-1">
                  <span className="flex items-center justify-between gap-2 font-titulo font-bold">{titulo}<Icone aria-hidden="true" className="h-5 w-5 text-lilas" /></span>
                  <span className="mt-1 block text-sm text-suave">{texto}</span>
                  <span className="mt-3 block font-titulo text-2xl font-extrabold">{reais(precos[id])}</span>
                </span>
              </label>
            ))}
          </div>
        </Passo>

        <Passo numero={2} titulo={tipo === "turma" ? "Escolha a turma" : "Com turma ou no seu ritmo?"}>
          {tipo === "turma" && lista.length === 0 ? (
            <p className="text-suave">Nenhuma turma presencial com vaga agora. Entre em uma lista de espera, no fim da página, ou escolha só online.</p>
          ) : (
            <div className="grid gap-2.5">
              {tipo === "online" && (
                <label className={`${CARTAO} !py-3`}>
                  <input type="radio" name="cohortId" value="" checked={turma === ""} onChange={() => setTurma("")} className={RADIO} />
                  <span><span className="block font-semibold">No meu ritmo, sem turma</span><span className="text-sm text-suave">Comece quando quiser, sem horário marcado.</span></span>
                </label>
              )}
              {lista.map((t) => (
                <label key={t.id} className={`${CARTAO} !py-3`}>
                  <input type="radio" name="cohortId" value={t.id} required checked={turma === t.id} onChange={() => setTurma(t.id)} className={RADIO} />
                  <span className="flex flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span><span className="block font-semibold">{t.nome}</span><span className="text-sm text-suave">{t.detalhe}</span></span>
                    <span className={t.vaga === "Última vaga" ? "selo-alerta" : "selo"}>{t.vaga}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </Passo>

        <Passo numero={3} titulo="Como você vai pagar?">
          <div className="grid gap-3 sm:grid-cols-2">
            {([["PIX", "Pix", "QR Code e código aqui mesmo. A confirmação leva segundos.", QrCode], ["CREDIT_CARD", "Cartão de crédito", "Você digita o cartão na página da empresa de pagamento.", CreditCard]] as const).map(([id, titulo, texto, Icone]) => (
              <label key={id} className={CARTAO}>
                <input type="radio" name="forma" value={id} checked={forma === id} onChange={() => setForma(id)} className={RADIO} />
                <span className="flex-1">
                  <span className="flex items-center justify-between gap-2 font-semibold">{titulo}<Icone aria-hidden="true" className="h-5 w-5 text-lilas" /></span>
                  <span className="mt-0.5 block text-sm text-suave">{texto}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="mt-4 sm:max-w-[340px]">
            <label htmlFor="cpf" className="rotulo">CPF de quem paga</label>
            <input id="cpf" name="cpf" required inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" maxLength={14} value={cpf} onChange={(e) => setCpf(mascara(e.target.value))} aria-describedby="dica-cpf" className="campo tabular-nums" />
          </div>
          <p id="dica-cpf" className="dica">
            {teste ? "Ambiente de teste: use o CPF de exemplo 529.982.247-25, nunca um verdadeiro." : "Vai direto para a empresa de pagamento. O portal não guarda o CPF."}
          </p>
        </Passo>
      </div>

      <section aria-labelledby="resumo" className="painel space-y-4 lg:sticky lg:top-8">
        <h2 id="resumo" className="titulo-painel">Resumo</h2>
        <div className="rounded-xl bg-roxo p-4 text-white">
          <p className="font-semibold">{modos.find((m) => m.id === tipo)!.titulo}</p>
          <p className="text-sm text-[#efeaff]">{atual ? atual.nome : tipo === "online" ? "No seu ritmo, sem turma" : "Turma ainda não escolhida"}</p>
          <p className="mt-3 font-titulo text-[34px] font-extrabold leading-none">{reais(precos[tipo])}</p>
          <p className="mt-1.5 text-sm text-[#efeaff]">Valor total, à vista. Não é mensalidade.</p>
        </div>
        <ul className="grid gap-2 text-sm text-suave">
          {["12 semanas de curso", "1 ano de plataforma, a partir do pagamento", tipo === "turma" || atual ? `Vaga guardada por ${minutos} minutos` : "Acesso liberado na confirmação"].map((i) => (
            <li key={i} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-lima" />{i}</li>
          ))}
        </ul>
        <div className="border-t border-linha pt-3">
          <label className="marcar"><input type="checkbox" name="maior" required /> Tenho 18 anos ou mais</label>
          <label className="marcar"><input type="checkbox" name="aceite" required /> Li e aceito as condições da inscrição</label>
          <Dialogo rotulo="Ler as condições" titulo="Condições da inscrição" classeBotao="link text-sm">
            <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-2 text-sm">
              {termo.map(([titulo, texto]) => (
                <div key={titulo}><h3 className="font-bold text-texto">{titulo}</h3><p>{texto}</p></div>
              ))}
              <p className="text-fraco">Versão {versao}. Texto provisório.</p>
            </div>
          </Dialogo>
        </div>
        <button type="submit" disabled={pendente} className="btn-primario min-h-[52px] w-full text-base">{pendente ? "Aguarde…" : forma === "PIX" ? "Gerar o Pix" : "Ir para o cartão"}</button>
        {estado && !estado.ok && <Aviso>{estado.mensagem}</Aviso>}
      </section>
    </form>
  );
}
