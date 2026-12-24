export function respostaCerta(e) {
    if (e.tipo === "caca-ao-erro")
        return e.linhaErrada;
    return e.tipo === "ordene" ? [...e.itens] : e.correta;
}
/** A resposta conferida, ou nulo quando o que chegou não tem a forma deste exercício. */
export function conferirResposta(e, r) {
    if (e.tipo === "caca-ao-erro") {
        const linhas = e.codigo.split("\n").length;
        return typeof r === "number" && Number.isInteger(r) && r >= 1 && r <= linhas ? { resposta: r, correta: r === e.linhaErrada } : null;
    }
    if (e.tipo === "ordene") {
        const vale = Array.isArray(r) && r.length === e.itens.length && e.itens.every((item) => r.includes(item));
        return vale ? { resposta: r, correta: e.itens.every((item, i) => r[i] === item) } : null;
    }
    return typeof r === "string" && e.opcoes.includes(r) ? { resposta: r, correta: r === e.correta } : null;
}
