import { generateKeyPairSync } from "node:crypto";
import { expect, test } from "vitest";
import { chaveDoPasse } from "@/server/passe";

const base64 = (tipo: "ed25519" | "x25519") => (generateKeyPairSync(tipo as "ed25519").privateKey.export({ type: "pkcs8", format: "der" }) as Buffer).toString("base64");

test("sem chave, com chave errada ou de outro tipo, o portal só deixa de emitir passe", () => {
  for (const ruim of ["", "x", "AAAA", base64("x25519"), "-----BEGIN PRIVATE KEY-----"]) expect(chaveDoPasse(ruim)).toBeNull();
  expect(chaveDoPasse(base64("ed25519"))).not.toBeNull();
});
