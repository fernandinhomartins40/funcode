import { z } from "zod";
import { SENHA_MINIMA } from "./senha";

export const email = z.string().trim().toLowerCase().max(200).pipe(z.email("Informe um e-mail válido."));
export const senhaNova = z
  .string()
  .min(SENHA_MINIMA, `A senha precisa de ao menos ${SENHA_MINIMA} caracteres.`)
  .max(72, "A senha pode ter no máximo 72 caracteres.");

export const cadastro = z
  .object({
    nome: z.string().trim().min(3, "Informe o seu nome.").max(120),
    email,
    telefone: z.string().trim().max(30).optional(),
    senha: senhaNova,
    confirmarSenha: z.string(),
    maior: z.literal(true, "É preciso ter 18 anos ou mais."),
  })
  .refine((d) => d.senha === d.confirmarSenha, { path: ["confirmarSenha"], message: "As senhas não são iguais." });
