/** Confere os dígitos do CPF. Devolve só os números, ou nulo. O CPF nunca é gravado nem registrado. */
export function lerCpf(texto: string): string | null {
  const n = texto.replace(/[.\-\s]/g, "");
  if (!/^\d{11}$/.test(n) || /^(\d)\1+$/.test(n)) return null;
  const digito = (ate: number) => {
    let soma = 0;
    for (let i = 0; i < ate; i++) soma += Number(n[i]) * (ate + 1 - i);
    return ((soma * 10) % 11) % 10;
  };
  return digito(9) === Number(n[9]) && digito(10) === Number(n[10]) ? n : null;
}
