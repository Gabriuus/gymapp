"""Baixa e reduz as imagens do catálogo (spec §16.3) a partir do free-exercise-db (Unlicense).

Uso: python -I scripts/fetch-exercise-images.py <pasta com o exercises.json baixado>
  - lê scripts/exercise-images-map.json (nome do catálogo -> id do free-exercise-db; "id#1" usa a
    segunda imagem, quando a primeira mostra só a posição inicial);
  - baixa uma imagem por exercício (o que já existe não é baixado de novo);
  - grava public/exercise-images/<slug>.jpg (até 480 px de largura, JPEG 80);
  - gera supabase/migrations/20261204000100_catalog_images.sql.
"""
import io
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/'


def slug(name):
    ascii_name = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', ascii_name.lower()).strip('-')


def main(download_dir):
    index = {e['id']: e for e in json.loads((Path(download_dir) / 'exercises.json').read_text(encoding='utf8'))}
    mapping = json.loads((ROOT / 'scripts' / 'exercise-images-map.json').read_text(encoding='utf8'))
    out_dir = ROOT / 'public' / 'exercise-images'
    out_dir.mkdir(parents=True, exist_ok=True)
    lines = ['-- Gerado por scripts/fetch-exercise-images.py: imagens do catálogo (free-exercise-db, Unlicense).']
    for name, ref in sorted(mapping.items()):
        ex_id, _, which = ref.partition('#')
        images = index[ex_id]['images']
        target = out_dir / f'{slug(name)}.jpg'
        if not target.exists():
            with urllib.request.urlopen(RAW + images[int(which or 0)]) as resp:
                img = Image.open(io.BytesIO(resp.read())).convert('RGB')
            if img.width > 480:
                img = img.resize((480, round(img.height * 480 / img.width)), Image.LANCZOS)
            img.save(target, 'JPEG', quality=80, optimize=True)
        sql_name = name.replace("'", "''")
        lines.append(
            f"update public.exercises set image_url = 'exercise-images/{target.name}' "
            f"where user_id is null and name = '{sql_name}';"
        )
    migration = ROOT / 'supabase' / 'migrations' / '20261204000100_catalog_images.sql'
    migration.write_text('\n'.join(lines) + '\n', encoding='utf8')
    print(f'{len(mapping)} imagens')


if __name__ == '__main__':
    main(sys.argv[1])
