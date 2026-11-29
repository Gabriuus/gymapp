"""Gera o ícone do app (halter azul sobre fundo escuro) em todos os tamanhos.

Uso: python scripts/make-icons.py   (requer Pillow)
Para trocar o logo, altere draw() ou substitua o desenho por uma imagem 1024x1024.
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BG = (15, 17, 21, 255)       # colors.bg  #0F1115
BLUE = (52, 120, 246, 255)   # colors.primary  #3478F6
LIGHT = (150, 185, 250, 255)


def draw(size: int = 1024) -> Image.Image:
    s = size / 1024
    im = Image.new('RGBA', (size, size), BG)
    d = ImageDraw.Draw(im)

    def rect(x0, y0, x1, y1, radius, color):
        d.rounded_rectangle([x0 * s, y0 * s, x1 * s, y1 * s], radius=radius * s, fill=color)

    rect(300, 488, 724, 536, 16, LIGHT)   # barra
    rect(180, 428, 244, 596, 24, BLUE)    # anilha pequena (esq.)
    rect(780, 428, 844, 596, 24, BLUE)    # anilha pequena (dir.)
    rect(236, 372, 316, 652, 28, BLUE)    # anilha grande (esq.)
    rect(708, 372, 788, 652, 28, BLUE)    # anilha grande (dir.)
    return im


def main() -> None:
    base = draw(1024)
    outputs = {
        'assets/images/icon.png': 1024,
        'assets/images/favicon.png': 48,
        'public/icons/icon-192.png': 192,
        'public/icons/icon-512.png': 512,
        'public/icons/maskable-512.png': 512,
        'public/icons/apple-touch-icon.png': 180,
    }
    for rel, size in outputs.items():
        path = ROOT / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        img = base if size == 1024 else base.resize((size, size), Image.LANCZOS)
        img.convert('RGB').save(path, 'PNG')
        print(f'{rel} ({size}x{size})')


if __name__ == '__main__':
    main()
