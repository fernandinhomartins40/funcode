import { CircleAlert, CircleCheck } from "lucide-react";

export function Aviso({ ok, children }: { ok?: boolean; children: React.ReactNode }) {
  if (!children) return null;
  const Icone = ok ? CircleCheck : CircleAlert;
  return (
    <p role={ok ? "status" : "alert"} className={`flex items-start gap-3 rounded-xl border bg-alto px-4 py-3 text-texto ${ok ? "border-lima" : "border-perigo"}`}>
      <Icone aria-hidden="true" className={`mt-0.5 h-5 w-5 shrink-0 ${ok ? "text-lima" : "text-perigo"}`} />
      <span className="break-words">{children}</span>
    </p>
  );
}
