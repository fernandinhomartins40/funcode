import QRCode from "qrcode";
import type { Entrada } from "@/components/aula/palco";

/** Como o celular chega à aula: o endereço escrito e o mesmo endereço no código para a câmera. */
export async function entradaDaTurma(): Promise<Entrada> {
  const url = `${(process.env.PUBLIC_APP_URL ?? "").replace(/\/+$/, "")}/app/aula`;
  return { endereco: url.replace(/^https?:\/\//, ""), qr: await QRCode.toDataURL(url, { margin: 1, width: 536, color: { dark: "#161329", light: "#ffffff" } }) };
}
