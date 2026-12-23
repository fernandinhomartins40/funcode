import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fun Code",
    short_name: "Fun Code",
    start_url: "/entrar/destino",
    display: "standalone",
    lang: "pt-BR",
    background_color: "#161329",
    theme_color: "#161329",
    icons: [{ src: "/marca/icone.png", sizes: "180x180", type: "image/png" }],
  };
}
