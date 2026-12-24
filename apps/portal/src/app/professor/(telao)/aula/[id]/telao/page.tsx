import { notFound } from "next/navigation";
import { semSegredo } from "@funcode/db/roteiro";
import { Telao } from "@/components/aula/telao";
import { encontroDaEquipe, estadoDoTelao, sessaoDe, slidesDe } from "@/server/aula";
import { entradaDaTurma } from "@/server/aula-entrada";
import { exigirInstrutor } from "@/server/guardas";

export const metadata = { title: "Telão" };

export default async function TelaoDaAula({ params }: { params: Promise<{ id: string }> }) {
  const eu = await exigirInstrutor();
  const encontro = await encontroDaEquipe(eu, (await params).id);
  if (!encontro) notFound();
  const sessao = await sessaoDe(encontro.id);
  // Sem anotação e sem resposta certa: o que não vai para a tela não sai do servidor.
  const slides = sessao ? (await slidesDe(sessao.scriptId)).map(semSegredo) : [];
  return <Telao encontroId={encontro.id} sessao={sessao?.id ?? null} slides={slides} inicial={await estadoDoTelao(encontro.id)} entrada={await entradaDaTurma()} />;
}
