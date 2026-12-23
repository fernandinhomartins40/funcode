/** Telas sem login: a porta da marca de um lado, o formulário do outro. */
export function Moldura({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <aside className="relative isolate flex h-52 overflow-hidden sm:h-64 lg:sticky lg:top-0 lg:h-screen lg:flex-col">
        <img src="/arte/portal.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-[72%_50%]" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-noite/90 via-noite/40 to-transparent lg:bg-gradient-to-b lg:from-noite lg:from-25% lg:via-noite/85 lg:via-40% lg:to-transparent lg:to-65%" />
        <div className="flex flex-col justify-center p-5 sm:p-8 lg:justify-start lg:p-12">
          <img src="/marca/logo.webp" alt="Fun Code" width={420} height={190} className="h-16 w-auto self-start lg:h-20" />
          <p className="mt-10 hidden max-w-md text-balance font-titulo text-[40px] font-extrabold leading-[1.08] tracking-tight lg:block">
            Crie aplicativos e jogos com IA
          </p>
          <p className="mt-3 hidden max-w-sm text-balance text-lg text-suave lg:block">12 semanas, do primeiro passo ao projeto no ar.</p>
        </div>
        <img src="/arte/dupla.webp" alt="" width={760} height={614} className="absolute bottom-0 right-0 -z-[5] h-[92%] w-auto max-w-none lg:left-1/2 lg:right-auto lg:h-auto lg:max-h-[62%] lg:w-[min(88%,620px)] lg:-translate-x-1/2 lg:object-contain lg:object-bottom" />
      </aside>
      <main className="flex items-start justify-center px-4 py-8 lg:items-center lg:px-10">
        <div className="w-full max-w-[420px]">
          <h1 className="text-3xl font-extrabold">{titulo}</h1>
          {subtitulo && <p className="mt-2 text-suave">{subtitulo}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
