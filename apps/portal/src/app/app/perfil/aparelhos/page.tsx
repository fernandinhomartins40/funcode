import Link from "next/link";
import { Cable, CircleOff, Laptop, MessageSquareText, Plug, type LucideIcon } from "lucide-react";
import { AtualizarSozinho } from "@/components/atualizar-sozinho";
import { ConectarComputador } from "@/components/conectar-computador";
import { Confirmar } from "@/components/dialogo";
import { Cabecalho, Vazio } from "@/components/pecas";
import { faz, plural } from "@/lib/texto";
import { atividadeDe, computadoresDe, MAXIMO_DE_COMPUTADORES } from "@/server/aparelhos";
import { desconectarComputador } from "@/server/acoes-aparelhos";
import { enderecoDaPonte } from "@/server/configuracao";
import { exigirSessao } from "@/server/guardas";

export const metadata = { title: "Computadores" };

const quando = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const COMANDO: Record<string, string> = {
  "mandar-mensagem": "Mensagem enviada para",
  "responder-pedido": "Pedido respondido em",
  parar: "Pedido para parar em",
  "abrir-missao": "Missão enviada para",
};
const REVOGADO: Record<string, string> = { senha: "Senha trocada: desconectado", pc: "Desconectado no próprio PC:" };
function acontecimento({ acao, tipo, nomePc }: { acao: string; tipo: string | null; nomePc: string }): [LucideIcon, string] {
  if (acao === "parear") return [Plug, `Computador novo: ${nomePc}`];
  if (acao === "conectar") return [Cable, `Codey ligado em ${nomePc}`];
  if (acao === "revogar") return [CircleOff, `${REVOGADO[tipo ?? ""] ?? "Desconectado por você:"} ${nomePc}`];
  return [MessageSquareText, `${COMANDO[tipo ?? ""] ?? "Comando para"} ${nomePc}`];
}

export default async function Aparelhos() {
  const eu = await exigirSessao();
  const voltar = { href: "/app/perfil", rotulo: "Perfil" };
  if (!enderecoDaPonte()) {
    return (
      <div className="space-y-5">
        <Cabecalho titulo="Computadores" voltar={voltar} />
        <Vazio titulo="Ainda não está disponível" imagem="programando">
          <p>Em breve você vai poder conectar o Codey do seu computador e acompanhar os projetos por aqui.</p>
        </Vazio>
      </div>
    );
  }
  const [pcs, atividade] = await Promise.all([computadoresDe(eu.id), atividadeDe(eu.id)]);
  const suspenso = eu.situacao === "SUSPENSO";
  const ligados = pcs.filter((p) => p.ligado).length;
  return (
    <div className="space-y-5">
      <AtualizarSozinho />
      <Cabecalho
        titulo="Computadores"
        voltar={voltar}
        apoio={pcs.length ? `${plural(pcs.length, "computador conectado", "computadores conectados")} à sua conta, ${ligados ? plural(ligados, "ligado agora", "ligados agora") : "nenhum ligado agora"}.` : "Conecte o Codey do seu PC à sua conta."}
      >
        {pcs.length > 0 && !suspenso && <Link href="/app/acompanhar" className="btn-primario">Acompanhar</Link>}
      </Cabecalho>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr]">
        <div>
          {pcs.length ? (
            <ul className="space-y-3">
              {pcs.map((pc) => (
                <li key={pc.id} className="painel flex flex-wrap items-center gap-x-4 gap-y-3">
                  <span className={`porta grid h-16 w-14 shrink-0 place-items-center ${pc.ligado ? "bg-lima text-noite" : "bg-alto text-fraco"}`}>
                    <Laptop aria-hidden="true" className="h-7 w-7" />
                  </span>
                  <div className="flex-1 basis-40">
                    <h2 className="break-words text-lg font-bold">{pc.nomePc}</h2>
                    <p className="flex items-start gap-2 text-sm text-suave">
                      <span aria-hidden="true" className={`mt-[5px] h-2.5 w-2.5 shrink-0 rounded-full ${pc.ligado ? "bg-lima" : "border-2 border-contorno"}`} />
                      {pc.ligado ? "Ligado agora" : pc.ultimoContatoEm ? `Desligado desde ${quando.format(pc.ultimoContatoEm)}` : "Desligado. O Codey ainda não entrou."}
                    </p>
                    <p className="text-[13px] text-fraco">Conectado à conta: {faz(pc.criadoEm).toLowerCase()}</p>
                  </div>
                  <Confirmar
                    acao={desconectarComputador}
                    campos={{ id: pc.id }}
                    rotulo="Desconectar"
                    nomeAcessivel={`Desconectar ${pc.nomePc}`}
                    titulo={`Desconectar ${pc.nomePc}?`}
                    confirmar="Desconectar"
                    classeBotao="btn-perigo -mb-2 -mr-2 ml-auto text-sm sm:m-0"
                  >
                    <p>O acesso dele à sua conta acaba na hora. Os projetos continuam no computador, e dá para conectar de novo com outro código.</p>
                  </Confirmar>
                </li>
              ))}
            </ul>
          ) : (
            <Vazio titulo="Nenhum computador conectado" imagem="apontando">
              <p>Com o Codey conectado, os passos das missões ficam guardados na sua conta.</p>
            </Vazio>
          )}
        </div>
        <section aria-labelledby="conectar" className="painel lg:row-span-2">
          <h2 id="conectar" className="titulo-painel">Conectar um computador</h2>
          {suspenso ? (
            <p className="mt-2 text-suave">Seu acesso está suspenso. Fale com a equipe para voltar a conectar computadores.</p>
          ) : pcs.length >= MAXIMO_DE_COMPUTADORES ? (
            <p className="mt-2 text-suave">Você já tem {MAXIMO_DE_COMPUTADORES} computadores, o máximo por conta. Desconecte um que não usa mais.</p>
          ) : (
            <>
              <ol className="my-4 space-y-3 text-sm text-suave">
                {["Abra o Codey no computador.", "Escolha Conectar ao portal. Ele mostra um código.", "Digite o código aqui embaixo."].map((passo, i) => (
                  <li key={passo} className="flex items-center gap-3">
                    <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-alto font-titulo text-[13px] font-bold text-lima">{i + 1}</span>
                    {passo}
                  </li>
                ))}
              </ol>
              <ConectarComputador />
            </>
          )}
        </section>
        {atividade.length > 0 && (
          <section aria-labelledby="atividade" className="painel">
            <h2 id="atividade" className="titulo-painel">Atividade recente</h2>
            <p className="mb-4 text-sm text-fraco">Só o que aconteceu e quando. O texto das conversas não é guardado.</p>
            <ul className="lista text-sm">
              {atividade.map((a) => {
                const [Icone, texto] = acontecimento(a);
                return (
                  <li key={a.id} className="flex items-center gap-3">
                    <Icone aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-lilas" />
                    <span className="flex-1 break-words text-suave">{texto}</span>
                    <time dateTime={a.criadoEm.toISOString()} className="shrink-0 text-[13px] text-fraco">{quando.format(a.criadoEm)}</time>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
