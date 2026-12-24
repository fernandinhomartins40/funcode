import path from "node:path";

// O Next põe scripts e estilos dentro da página: por isso 'unsafe-inline'. Trocar por um código a cada pedido (nonce)
// tiraria do ar as telas prontas de antemão. O que mais importa já fica fechado: origem, moldura, formulário e base.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  // A tela de acompanhar (L3) fala com a ponte.
  "connect-src 'self' wss://ponte.funcode.com.br",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Monorepo: o Next precisa enxergar os pacotes do workspace.
  outputFileTracingRoot: path.join(import.meta.dirname, "../../"),
  transpilePackages: ["@funcode/auth", "@funcode/db"],
  serverExternalPackages: ["web-push", "nodemailer", "@prisma/client"],
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: CSP },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      // O endereço leva o token: não pode sair em cabeçalho de referência.
      { source: "/redefinir-senha/:token", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
