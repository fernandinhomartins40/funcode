import Link from "next/link";

export const metadata = { title: "Não encontrada" };

export default function NaoEncontrada() {
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="painel flex max-w-md flex-col items-center gap-4 p-8 text-center">
        <img src="/arte/codey-pensativo.webp" alt="" className="h-40 w-auto" />
        <h1 className="text-2xl font-extrabold">Página não encontrada</h1>
        <p className="text-suave">Ela não existe ou a sua conta não tem acesso a ela.</p>
        <Link href="/entrar/destino" className="btn-primario">Ir para o início</Link>
      </div>
    </main>
  );
}
