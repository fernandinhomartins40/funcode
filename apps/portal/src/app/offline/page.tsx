import { Moldura } from "@/components/moldura";

export const metadata = { title: "Sem internet" };

export default function Offline() {
  return (
    <Moldura titulo="Você está sem internet">
      <p>Confira a conexão e abra a página de novo.</p>
    </Moldura>
  );
}
