// Mudar itens de lugar no exercício "ordene". Puro, para a tela usar sem levar os contratos junto.

/** Leva o item da posição `de` para a posição `para`; fora da lista, nada muda. */
export function levar<T>(lista: T[], de: number, para: number): T[] {
  if (de === para || de < 0 || para < 0 || de >= lista.length || para >= lista.length) return lista;
  const nova = [...lista];
  nova.splice(para, 0, ...nova.splice(de, 1));
  return nova;
}
