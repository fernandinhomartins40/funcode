/** Tela de entrada: logo sobre o fundo escuro e um cartão. */
export function Moldura({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-tinta px-4 py-10">
      <div className="w-full max-w-md">
        <img src="/marca/logo.webp" alt="Fun Code" className="mx-auto mb-6 h-16 w-auto" />
        <div className="card p-6">
          <h1 className="text-2xl font-extrabold">{titulo}</h1>
          {subtitulo && <p className="mt-1 text-tinta-clara">{subtitulo}</p>}
          <div className="mt-5">{children}</div>
        </div>
      </div>
    </main>
  );
}
