// Pasta de dados do app: %APPDATA%\codey, ou a indicada em CODEY_DADOS.
import { join } from "node:path";

export const pastaDeDados = (appData: string, definida = process.env.CODEY_DADOS) => definida || join(appData, "codey");
