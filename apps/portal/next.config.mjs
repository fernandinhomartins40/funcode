import path from "node:path";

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
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      // O endereço leva o token: não pode sair em cabeçalho de referência.
      { source: "/redefinir-senha/:token", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
