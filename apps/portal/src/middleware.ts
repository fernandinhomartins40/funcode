import { NextResponse, type NextRequest } from "next/server";

// Só anota o caminho pedido, para a guarda poder voltar a ele depois do login.
// Quem desvia é a guarda (server/guardas), com endereço relativo: aqui ele sairia com o nome interno do servidor.
export function middleware(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-caminho", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/app/:path*", "/professor/:path*", "/admin/:path*", "/trocar-senha"] };
