import type { Metadata, Viewport } from "next";
import { RegistrarSW } from "@/components/registrar-sw";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Fun Code", template: "%s · Fun Code" },
  description: "Portal do curso Fun Code.",
  icons: { icon: "/marca/icone.png", apple: "/marca/icone.png" },
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#161329", width: "device-width", initialScale: 1 };

export default function Raiz({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        <RegistrarSW />
      </body>
    </html>
  );
}
