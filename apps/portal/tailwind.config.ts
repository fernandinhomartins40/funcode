import type { Config } from "tailwindcss";

// Fun Code: mesma família da landing, da proposta e do Codey. Escuro arroxeado, roxo e lima.
// Os contrastes (WCAG AA) são conferidos em testes/contraste.test.ts, que lê as cores daqui.
export const cores = {
  noite: "#161329", // fundo da página
  chao: "#0f0c1f", // campos e trilhos de barra
  painel: "#201b3b", // superfície
  alto: "#2c2552", // superfície elevada, item sob o cursor
  linha: "#3b3366", // divisórias
  contorno: "#766bb0", // borda de campo e de botão secundário (3:1)
  roxo: "#6339F5",
  "roxo-fundo": "#4a22d6",
  lilas: "#b8a6ff", // links e ícones sobre o escuro
  lima: "#C9FA45",
  "lima-claro": "#dcff78",
  texto: "#F5F3FC",
  suave: "#cbc5ea",
  fraco: "#a59ecb",
  perigo: "#ff9c9c",
  alerta: "#ffc46b",
};

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: cores,
      fontFamily: { titulo: ["Sora", "system-ui", "sans-serif"], corpo: ["Inter", "system-ui", "sans-serif"] },
      // O computador ganha a barra lateral a partir daqui.
      screens: { lg: "1040px" },
    },
  },
} satisfies Config;
