"""Gera a página do plano de aula a partir de conteudo/semanas e docs/PLANO-DE-AULA.md.

Uso, na raiz do repositório:  python docs/plano-aula/gerar.py
Saída: docs/plano-aula/publico/ (index.html, fontes e imagens), pronta para virar artefato.
Precisa de: pip install markdown
"""
import html
import re
import shutil
from pathlib import Path

import markdown

RAIZ = Path(__file__).resolve().parents[2]
SAIDA = Path(__file__).resolve().parent / "publico"
REPO = "https://github.com/fernandinhomartins40/funcode/blob/main/"

ABAS = [
    ("teoria", "Teoria", ["O que o aluno sai fazendo", "Teoria, direto ao ponto"]),
    ("presencial", "Aula presencial", ["Aula presencial (3 h)"]),
    ("online", "Aula online", ["Aula online"]),
    ("pratica", "Prática e exercícios", ["Prática da semana", "Exercícios", "Pronto quando"]),
]
ETAPAS = ["Começar e publicar", "Criar aplicativos", "Criar jogos", "Servidor e publicação"]


def md(texto: str) -> str:
    # "**Rótulo:** texto" em linhas seguidas vira um parágrafo para cada
    texto = re.sub(r"(?<=\S)\n(\*\*[^*\n]+:\*\* )", r"\n\n\1", texto)
    corpo = markdown.markdown(texto, extensions=["tables", "fenced_code", "sane_lists"])
    # links para as semanas viram navegação interna; os outros MDs abrem no GitHub
    corpo = re.sub(r'href="(?:\.\./)?conteudo/semanas/(\d\d)\.md"',
                   lambda m: f'href="#semana-{int(m.group(1))}"', corpo)
    corpo = re.sub(r'href="(?:\.\./)?conteudo/semanas/?"', 'href="#ementa"', corpo)
    corpo = re.sub(r'href="([A-Z][A-Z-]*\.md)"', lambda m: f'href="{REPO}docs/{m.group(1)}"', corpo)
    corpo = corpo.replace("<table>", '<div class="scroll"><table>').replace("</table>", "</table></div>")
    corpo = re.sub(r"<li>\[ \] ", '<li class="chk">', corpo)
    return corpo


def secoes(texto: str) -> dict:
    partes = re.split(r"^## (.+)$", texto, flags=re.M)
    return {partes[i].strip(): partes[i + 1] for i in range(1, len(partes), 2)}


def campo(texto: str, nome: str) -> str:
    m = re.search(rf"^\*\*{nome}:\*\* (.+)$", texto, re.M)
    return m.group(1).strip() if m else ""


def inline(texto: str) -> str:
    return markdown.markdown(texto).removeprefix("<p>").removesuffix("</p>")


semanas = []
for arq in sorted((RAIZ / "conteudo/semanas").glob("[0-9][0-9].md")):
    texto = arq.read_text(encoding="utf-8")
    n = int(arq.stem)
    titulo = re.search(r"^# Semana \d+: (.+)$", texto, re.M).group(1).strip()
    sec = secoes(texto)
    abas = []
    for chave, rotulo, nomes in ABAS:
        faltam = [x for x in nomes if x not in sec]
        if faltam:
            raise SystemExit(f"{arq.name}: falta a seção {faltam}")
        corpo = "".join(f"<h2>{html.escape(x)}</h2>" + md(sec[x]) for x in nomes)
        if chave == "online":
            videos = re.findall(r"^### (S\d\d-\w+) · (.+)$", sec["Aula online"], re.M)
            fichas = "".join(
                f'<button type="button" class="vid" data-alvo="{html.escape(c)}"><b>{html.escape(c[4:])}</b> {html.escape(t)}</button>'
                for c, t in videos)
            corpo = f'<nav class="vids" aria-label="Vídeos da semana">{fichas}</nav>' + corpo
        abas.append((chave, rotulo, corpo))
    semanas.append(dict(n=n, titulo=titulo, etapa=campo(texto, "Etapa"),
                        projeto=campo(texto, "Projeto"), entrega=campo(texto, "Entrega"), abas=abas))

plano = (RAIZ / "docs/PLANO-DE-AULA.md").read_text(encoding="utf-8")
plano_sec = secoes(plano)
# a ementa semana a semana já está nas páginas das semanas; aqui fica o resto
ementa_html = "".join(
    f'<h2>{html.escape(t)}</h2>' + md(c) for t, c in plano_sec.items() if not t.startswith("5."))
abertura = md(plano.split("## ")[0].split("\n", 1)[1])

# linha do tempo
linha = []
for i, etapa in enumerate(ETAPAS):
    itens = "".join(
        f'<a class="sem" href="#semana-{s["n"]}" data-n="{s["n"]}"><span class="num">{s["n"]}</span>'
        f'<span class="tit">{html.escape(s["titulo"])}</span></a>'
        for s in semanas if s["etapa"] == etapa)
    linha.append(f'<div class="etapa e{i}"><p class="enome">{html.escape(etapa)}</p><div class="sems">{itens}</div></div>')

paginas = []
for s in semanas:
    botoes = "".join(
        f'<button type="button" role="tab" class="aba" id="t{s["n"]}-{c}" data-aba="{c}" aria-controls="p{s["n"]}-{c}">{r}</button>'
        for c, r, _ in s["abas"])
    paineis = "".join(
        f'<div class="painel" role="tabpanel" id="p{s["n"]}-{c}" data-aba="{c}" aria-labelledby="t{s["n"]}-{c}" hidden>{corpo}</div>'
        for c, _, corpo in s["abas"])
    ant = f'<a href="#semana-{s["n"]-1}">Semana {s["n"]-1}</a>' if s["n"] > 1 else '<a href="#ementa">Ementa</a>'
    prox = f'<a href="#semana-{s["n"]+1}">Semana {s["n"]+1}</a>' if s["n"] < len(semanas) else '<a href="#ementa">Ementa</a>'
    paginas.append(f'''
<article class="semana" id="semana-{s["n"]}-v" data-n="{s["n"]}" hidden>
  <header class="scab">
    <p class="eta"><span>Semana {s["n"]} de {len(semanas)}</span><span class="tag e{ETAPAS.index(s["etapa"])}">{html.escape(s["etapa"])}</span></p>
    <h2 class="stit">{html.escape(s["titulo"])}</h2>
    <dl class="ficha">
      <div><dt>Projeto</dt><dd>{inline(s["projeto"])}</dd></div>
      <div><dt>Entrega</dt><dd>{inline(s["entrega"])}</dd></div>
    </dl>
  </header>
  <div class="abas scroll" role="tablist" aria-label="Partes da semana {s["n"]}">{botoes}</div>
  <div class="texto">{paineis}</div>
  <nav class="passa" aria-label="Outras semanas">{ant}{prox}</nav>
</article>''')

modelo = (Path(__file__).resolve().parent / "modelo.html").read_text(encoding="utf-8")
pagina = (modelo.replace("{{LINHA}}", "".join(linha))
          .replace("{{ABERTURA}}", abertura)
          .replace("{{EMENTA}}", ementa_html)
          .replace("{{SEMANAS}}", "".join(paginas)))

SAIDA.mkdir(exist_ok=True)
(SAIDA / "index.html").write_text(pagina, encoding="utf-8")
for origem, destino in [("apps/site/publico/fontes/sora.woff2", "fontes/sora.woff2"),
                        ("apps/site/publico/fontes/inter.woff2", "fontes/inter.woff2"),
                        ("apps/site/publico/img/logo.webp", "img/logo.webp"),
                        ("apps/site/publico/img/codey-holograma.webp", "img/codey.webp")]:
    (SAIDA / destino).parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(RAIZ / origem, SAIDA / destino)
print(f"ok: {len(semanas)} semanas, {len(pagina)//1024} KB em {SAIDA}")
