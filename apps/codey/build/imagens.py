"""Imagens do app a partir do kit da marca (identidade-visual/), em WebP leve com transparência, e os ícones do app.
Uso, em apps/codey: python build/imagens.py (precisa do Pillow). Gera web/src/img/*.webp, build/icon.ico e build/icon.png."""
import shutil
from pathlib import Path
from PIL import Image

APP = Path(__file__).resolve().parent.parent
KIT = APP.parent.parent / "identidade-visual"
SAIDA = APP / "web" / "src" / "img"
# destino: (origem no kit, caixa máxima em pixels: o dobro do tamanho na tela)
IMAGENS = {
    "logo-codey": ("codey/Codey-negativa.png", (360, 120)),
    "rosto": ("fun-code/codey-expressoes/sorriso.png", (112, 112)),
    "apontando": ("fun-code/codey-poses/apontando.png", (320, 360)),
    "comemorando": ("fun-code/codey-poses/comemorando.png", (320, 360)),
    "pensativo": ("fun-code/codey-poses/pensativo.png", (320, 360)),
    "programando": ("fun-code/codey-poses/programando.png", (480, 440)),
    "boas-vindas": ("fun-code/codey-poses/boas-vindas.png", (640, 800)),
    "nave": ("fun-code/geradas-codex/foguete-lima.png", (128, 160)),
    "asteroide": ("fun-code/geradas-codex/asteroide.png", (128, 128)),
    "estrela": ("fun-code/geradas-codex/estrela.png", (96, 96)),
}


def recortar(origem: Path) -> Image.Image:
    img = Image.open(origem).convert("RGBA")
    # Tira a margem vazia: o brilho quase invisível em volta não conta.
    return img.crop(img.getchannel("A").point(lambda a: 255 if a > 12 else 0).getbbox())


SAIDA.mkdir(parents=True, exist_ok=True)
for nome, (origem, caixa) in IMAGENS.items():
    img = recortar(KIT / origem)
    img.thumbnail(caixa, Image.LANCZOS)
    img.save(SAIDA / f"{nome}.webp", "WEBP", quality=86, method=6)
    print(f"{nome}.webp {img.size} {(SAIDA / f'{nome}.webp').stat().st_size // 1024} KB")

shutil.copyfile(KIT / "codey" / "Codey-app.ico", APP / "build" / "icon.ico")
icone = recortar(KIT / "codey" / "Codey-simbolo.png")
lado = max(icone.size)
quadro = Image.new("RGBA", (lado, lado))
quadro.paste(icone, ((lado - icone.width) // 2, (lado - icone.height) // 2))
quadro.resize((512, 512), Image.LANCZOS).save(APP / "build" / "icon.png")
