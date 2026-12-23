import bcrypt from "bcryptjs";

export const SENHA_MINIMA = 8;

export const gerarHashSenha = (senha: string): Promise<string> => bcrypt.hash(senha, 12);
export const conferirSenha = (senha: string, hash: string): Promise<boolean> => bcrypt.compare(senha, hash);
