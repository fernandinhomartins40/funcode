/** Esqueleto enquanto a página busca os dados. */
export function Carregando() {
  return (
    <div role="status" className="space-y-5">
      <span className="sr-only">Carregando</span>
      <div className="esqueleto h-10 w-48" />
      <div className="esqueleto h-56" />
      <div className="grid gap-5 md:grid-cols-2">
        <div className="esqueleto h-40" />
        <div className="esqueleto h-40" />
      </div>
    </div>
  );
}
