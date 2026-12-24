import { useOficina } from "@/lib/oficina";
import { Codigo } from "./Codigo";
import { Painel } from "./Painel";
import { Previa } from "./Previa";

/** Prévia, Painel e Código de um projeto de verdade. O Painel fica ao lado da prévia: mexer e ver na mesma tela. */
export function OficinaDoProjeto({ vista, projetoId, nome, onPedir }: { vista: "previa" | "painel" | "codigo"; projetoId: string; nome: string; onPedir: (texto: string) => void }) {
  const oficina = useOficina(projetoId);
  const { dados } = oficina;
  if (!dados) return <p className="codigo-nota">Abrindo o projeto.</p>;
  if (vista === "codigo") return <Codigo oficina={oficina} projetoId={projetoId} />;
  return (
    <div className={`oficina-grade com-${vista}`}>
      <Previa dados={dados} projeto={nome} onPedir={onPedir} />
      {vista === "painel" && (
        <div className="oficina-lado">
          <Painel oficina={oficina} onPedir={onPedir} />
        </div>
      )}
    </div>
  );
}
