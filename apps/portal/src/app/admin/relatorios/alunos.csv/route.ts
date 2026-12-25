import { exigirAdmin } from "@/server/guardas";
import { planilhaDeAlunos } from "@/server/relatorios";

export async function GET() {
  await exigirAdmin();
  return planilhaDeAlunos();
}
