// Contrato do portão (src/orquestra/portao.ts).
import type { ResultadoPortao } from "../tipos.js";
export type { EtapaPortao, ResultadoPortao } from "../tipos.js";

export type ModoPortao = "rapido" | "completo";

/** Um comando do portão, descoberto no projeto (package.json, etc.). */
export interface ComandoPortao {
  nome: string; // "lint", "tipos", "testes", "build"
  comando: string; // linha de comando, rodada na pasta
  modo: ModoPortao; // "rapido" roda nos dois modos; "completo" só no completo
}

/** Por que existe: o próprio app confere lint, tipos, testes e build; não confia só no relato da IA. */
export interface Portao {
  /** pastaDoMapa: pasta principal do projeto, de onde vêm os Comandos do .codey/mapa.md quando o portão roda numa cópia. */
  comandos(pasta: string, pastaDoMapa?: string): Promise<ComandoPortao[]>;
  /** Roda os comandos do modo, cada um com limite de tempo. Etapas vazias: projeto sem testes. */
  rodar(pasta: string, modo: ModoPortao, limiteMs: number, pastaDoMapa?: string): Promise<ResultadoPortao>;
}
