"use client";

export default function Erro({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div role="alert" className="painel flex max-w-md flex-col items-center gap-4 p-8 text-center">
        <img src="/arte/codey-pensativo.webp" alt="" className="h-40 w-auto" />
        <h1 className="text-2xl font-extrabold">Não deu para abrir esta página</h1>
        <p className="text-suave">Pode ser uma falha de conexão ou do servidor. O que você já salvou continua salvo.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className="btn-primario">Tentar de novo</button>
          <a href="/entrar/destino" className="btn-secundario">Ir para o início</a>
        </div>
      </div>
    </main>
  );
}
