// O que a ponte pede ao banco do portal. O usuário dela só alcança isto (infra/vps/ponte-banco.sql).
import { createHash, timingSafeEqual } from "node:crypto";
import type { MensagemDoCodey } from "@funcode/contratos";
import pg from "pg";

export type Aviso = { tipo: "aparelho"; id: string; aluno: string } | { tipo: "conta" | "sessao"; id: string };
export type LinhaAparelho = { id: string; nome: string; ultimoContato: string | null };
type PassoFeito = Extract<MensagemDoCodey, { tipo: "passo-feito" }>;

const resumo = (segredo: string): string => createHash("sha256").update(segredo).digest("hex");
const iguais = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const AGORA = `(now() AT TIME ZONE 'UTC')`;

export function abrirBanco(url: string, ouvir: { aoAvisar: (a: Aviso) => void; aoVoltar: () => void; aoFalhar: (motivo: string) => void }) {
  const opcoes = { connectionString: url, connectionTimeoutMillis: 5000, query_timeout: 6000, application_name: "ponte" };
  const pool = new pg.Pool({ ...opcoes, max: 4, idleTimeoutMillis: 60_000 });
  // Conexão parada que cai (o banco reiniciou): o pool abre outra na próxima consulta.
  pool.on("error", (e) => ouvir.aoFalhar(codigo(e)));

  // Os avisos chegam por uma conexão só para isso. Perdida, tenta de novo para sempre e confere tudo ao voltar.
  let encerrado = false;
  let ouvinte: pg.Client | undefined;
  let derrubar: ((motivo: string) => void) | undefined;
  let relogio: NodeJS.Timeout | undefined;
  async function escutar(): Promise<void> {
    const c = new pg.Client({ ...opcoes, keepAlive: true });
    let caiu = false;
    const cair = (motivo: string) => {
      if (caiu) return;
      caiu = true;
      if (ouvinte === c) ouvinte = undefined;
      c.end().catch(() => {});
      if (encerrado) return;
      ouvir.aoFalhar(motivo);
      relogio = setTimeout(() => void escutar(), 1000);
    };
    c.on("error", (e) => cair(codigo(e)));
    c.on("end", () => cair("fim"));
    c.on("notification", ({ payload }) => {
      const a = JSON.parse(payload ?? "{}") as Aviso;
      if (!caiu) ouvir.aoAvisar(a);
    });
    try {
      await c.connect();
      await c.query("LISTEN ponte");
      if (encerrado) return void c.end().catch(() => {});
      ouvinte = c;
      derrubar = cair;
      ouvir.aoVoltar();
    } catch (e) {
      cair(codigo(e));
    }
  }
  void escutar();

  /** A escuta pode morrer calada (rede cortada). Sem resposta, abre outra. Uma pergunta por vez. */
  let sonda: Promise<boolean> | undefined;
  function sondarEscuta(): Promise<boolean> {
    if (!ouvinte) return Promise.resolve(false);
    return (sonda ??= ouvinte
      .query("SELECT 1")
      .then(() => true, () => (derrubar?.("escuta-muda"), false))
      .finally(() => (sonda = undefined)));
  }

  return {
    /** Banco respondendo, migração aplicada e avisos chegando. */
    async saudavel(): Promise<boolean> {
      const banco = pool.query(`SELECT 1 FROM "ponte_bilhetes" LIMIT 1`).then(() => true, () => false);
      return (await sondarEscuta()) && (await banco);
    },

    sondarEscuta,

    /** Quem é o dono desta chave. */
    async aparelhoDaChave(chave: string): Promise<{ id: string; userId: string; suspenso: boolean } | null> {
      const hash = resumo(chave);
      const { rows } = await pool.query(
        `SELECT d."id", d."userId", d."chaveHash", u."situacao" = 'SUSPENSO' AS suspenso
           FROM "dispositivos" d JOIN "users" u ON u."id" = d."userId" WHERE d."chaveHash" = $1 AND d."revogadoEm" IS NULL`,
        [hash],
      );
      const d = rows[0];
      return d && iguais(d.chaveHash, hash) ? { id: d.id, userId: d.userId, suspenso: d.suspenso } : null;
    },

    /** Gasta o bilhete. Duas conexões com o mesmo: só a primeira recebe algo. */
    async usarBilhete(token: string): Promise<{ sessaoId: string; userId: string } | null> {
      const { rows } = await pool.query(
        `DELETE FROM "ponte_bilhetes" b USING "sessions" s, "users" u
          WHERE b."tokenHash" = $1 AND s."id" = b."sessaoId" AND u."id" = s."userId"
          RETURNING b."sessaoId", s."userId", b."expiraEm" > ${AGORA} AND s."expiraEm" > ${AGORA} AND u."situacao" = 'ATIVO' AS vale`,
        [resumo(token)],
      );
      return rows[0]?.vale ? { sessaoId: rows[0].sessaoId, userId: rows[0].userId } : null;
    },

    /** Grava o contato e devolve só os que ainda podem estar conectados. */
    async marcarContato(ids: string[]): Promise<Set<string>> {
      if (!ids.length) return new Set();
      const { rows } = await pool.query(
        `UPDATE "dispositivos" d SET "ultimoContatoEm" = ${AGORA} FROM "users" u
          WHERE d."id" = ANY($1) AND d."revogadoEm" IS NULL AND u."id" = d."userId" AND u."situacao" = 'ATIVO' RETURNING d."id"`,
        [ids],
      );
      return new Set(rows.map((r) => r.id));
    },

    async marcarDesligado(ids: string[]): Promise<void> {
      if (ids.length) await pool.query(`UPDATE "dispositivos" SET "desligadoEm" = ${AGORA} WHERE "id" = ANY($1)`, [ids]);
    },

    async sessoesQueValem(ids: string[]): Promise<Set<string>> {
      if (!ids.length) return new Set();
      const { rows } = await pool.query(
        `SELECT s."id" FROM "sessions" s JOIN "users" u ON u."id" = s."userId"
          WHERE s."id" = ANY($1) AND s."expiraEm" > ${AGORA} AND u."situacao" = 'ATIVO'`,
        [ids],
      );
      return new Set(rows.map((r) => r.id));
    },

    async aparelhosDe(userId: string): Promise<LinhaAparelho[]> {
      const { rows } = await pool.query(
        `SELECT "id", "nomePc" AS nome, to_char("ultimoContatoEm", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "ultimoContato"
           FROM "dispositivos" WHERE "userId" = $1 AND "revogadoEm" IS NULL ORDER BY "criadoEm"`,
        [userId],
      );
      return rows;
    },

    async registrar(userId: string, dispositivoId: string, acao: "conectar" | "comando", tipo: string | null = null): Promise<void> {
      await pool.query(`INSERT INTO "ponte_registros" ("userId", "dispositivoId", "acao", "tipo", "criadoEm") VALUES ($1, $2, $3, $4, ${AGORA})`, [userId, dispositivoId, acao, tipo]);
    },

    async registrarPasso(userId: string, m: PassoFeito): Promise<string> {
      const { rows } = await pool.query(`SELECT "ponte_registrar_passo"($1, $2, $3, $4, $5, $6, $7) AS r`, [
        userId, m.projeto, m.missao.id, m.missao.versao, m.missao.passo, m.comGuia, m.feitoEm,
      ]);
      return rows[0].r;
    },

    /** Deixa na fila do portal o aviso "há um pedido esperando". As regras (dono, repetição, limite) são da função. */
    async avisarPedido(userId: string, dispositivoId: string, pedido: string): Promise<string> {
      const { rows } = await pool.query(`SELECT "ponte_avisar_pedido"($1, $2, $3) AS r`, [userId, dispositivoId, pedido]);
      return rows[0].r;
    },

    async fechar(): Promise<void> {
      encerrado = true;
      clearTimeout(relogio);
      await Promise.allSettled([ouvinte?.end(), pool.end()]);
    },
  };
}
export type Banco = ReturnType<typeof abrirBanco>;

/** Só o código do erro: a mensagem do banco pode trazer valores da consulta. */
export const codigo = (e: unknown): string => {
  const c = (e as { code?: unknown } | null)?.code;
  return typeof c === "string" ? c : "erro";
};
