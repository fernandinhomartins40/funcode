import { FlaskConical } from "lucide-react";

/** Aparece em todas as telas quando o pagamento é de mentira. */
export function FaixaDeTeste() {
  return (
    <p role="note" className="flex items-center justify-center gap-2 bg-alerta px-4 py-2 text-center text-sm font-bold text-noite">
      <FlaskConical aria-hidden="true" className="h-4 w-4 shrink-0" />
      Ambiente de teste. Nada é cobrado.
    </p>
  );
}
