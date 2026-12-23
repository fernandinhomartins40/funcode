/** Tab numa janela modal: na ponta, para onde o foco volta; undefined quando o navegador já faz o certo. -1: foco fora dela. */
export function voltaDoFoco(total: number, atual: number, paraTras: boolean): number | undefined {
  if (total < 1) return undefined;
  if (atual < 0) return paraTras ? total - 1 : 0;
  if (paraTras && atual === 0) return total - 1;
  if (!paraTras && atual === total - 1) return 0;
  return undefined;
}
