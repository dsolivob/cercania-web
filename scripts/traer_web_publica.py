"""Copia la web pública (carpeta public/ del repositorio cercania-web) a web/publica/.

Uso:  python scripts/traer_web_publica.py ../cercania-web
La copia reemplaza todo web/publica/: los cambios de la página se hacen en cercania-web.
"""
import shutil
import sys
from pathlib import Path

DESTINO = Path(__file__).resolve().parent.parent / "web" / "publica"


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    origen = Path(sys.argv[1]).resolve() / "public"
    if not (origen / "index.html").is_file():
        sys.exit(f"No encontré {origen / 'index.html'}: indica la carpeta del repositorio cercania-web.")
    shutil.rmtree(DESTINO, ignore_errors=True)
    shutil.copytree(origen, DESTINO)
    print(f"Listo: {sum(1 for p in DESTINO.rglob('*') if p.is_file())} archivos en {DESTINO}")


if __name__ == "__main__":
    main()
