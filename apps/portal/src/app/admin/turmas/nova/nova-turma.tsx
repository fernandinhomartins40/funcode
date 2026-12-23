"use client";

import { useRouter } from "next/navigation";
import { FormularioTurma, VAZIA } from "@/components/formulario-turma";
import { salvarTurma } from "@/server/acoes-turmas";

export function NovaTurma({ cidade, uf, ...props }: { cursos: { id: string; titulo: string }[]; instrutores: { id: string; nome: string; papel: string }[]; cidade: string; uf: string }) {
  const router = useRouter();
  return (
    <FormularioTurma
      {...props}
      inicial={cidade ? { ...VAZIA, modalidade: "PRESENCIAL", cidade, uf } : undefined}
      acao={async (anterior, dados) => {
        const r = await salvarTurma(anterior, dados);
        if (r.ok && r.cohortId) router.push(`/admin/turmas/${r.cohortId}`);
        return r;
      }}
    />
  );
}
