import type { Config } from "tailwindcss";

// Cores e fontes da landing (apps/site). O visual definitivo é da tarefa P2.
// Os nomes (indigo, tinta, cinza...) são os que os componentes copiados já usam.
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        indigo: { DEFAULT: "#6339F5", dark: "#4a22d6", soft: "#E4DDFB", line: "#d9d2f5" },
        verde: { DEFAULT: "#15803d", soft: "#dcfce7", dark: "#14532d" },
        vermelho: { DEFAULT: "#b91c1c", soft: "#fee2e2", dark: "#7f1d1d" },
        amarelo: { DEFAULT: "#a16207", soft: "#fef9c3", dark: "#713f12" },
        lima: "#C9FA45",
        lavanda: "#F5F3FC",
        tinta: { DEFAULT: "#161329", clara: "#4d4769" },
        cinza: "#5f5980",
        borda: "#d9d2f5",
      },
      fontFamily: { titulo: ["Sora", "system-ui", "sans-serif"], corpo: ["Inter", "system-ui", "sans-serif"] },
    },
  },
} satisfies Config;
