"use client";

import { useRouter } from "next/navigation";
import { FormularioTurma } from "@/components/formulario-turma";
import { salvarTurma } from "@/server/acoes-turmas";

export function NovaTurma(props: { cursos: { id: string; titulo: string }[]; instrutores: { id: string; nome: string; papel: string }[] }) {
  const router = useRouter();
  return (
    <FormularioTurma
      {...props}
      acao={async (anterior, dados) => {
        const r = await salvarTurma(anterior, dados);
        if (r.ok && r.cohortId) router.push(`/admin/turmas/${r.cohortId}`);
        return r;
      }}
    />
  );
}
