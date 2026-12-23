export function Aviso({ ok, children }: { ok?: boolean; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p
      role={ok ? "status" : "alert"}
      className={`rounded-md border-l-4 px-4 py-3 ${ok ? "border-verde bg-verde-soft text-verde-dark" : "border-vermelho bg-vermelho-soft text-vermelho-dark"}`}
    >
      {children}
    </p>
  );
}
