"""Genera public/assets/data/cercania-data.js a partir de los archivos canónicos de /data.

La web funciona abriendo index.html directamente (file://), donde fetch() no puede leer
JSON locales. Por eso los datos se empaquetan como un script que define window.CercaniaData.

Uso:  py scripts/build_data.py      (o python3 scripts/build_data.py)
"""
from __future__ import annotations

import csv
import json
import math
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
DATA = RAIZ / "data"
SALIDA = RAIZ / "public" / "assets" / "data" / "cercania-data.js"

ANCHO_MAPA = 520
# San Andrés y Providencia se dibuja en un recuadro desplazado para no deformar el mapa.
CODIGO_SAN_ANDRES = "88"
DESPLAZAMIENTO_SAN_ANDRES = (2.9, -0.4)  # (lon, lat): lo acerca al mar Caribe, junto al recuadro


def leer_json(nombre: str):
    return json.loads((DATA / nombre).read_text(encoding="utf-8"))


def anillos(geometria: dict):
    if geometria["type"] == "Polygon":
        yield from geometria["coordinates"]
    elif geometria["type"] == "MultiPolygon":
        for poligono in geometria["coordinates"]:
            yield from poligono


def construir_mapa() -> dict:
    geo = leer_json("departamentos_zona_caliente.geojson")
    figuras = []
    for f in geo["features"]:
        codigo = f["properties"]["codigo"]
        dx, dy = DESPLAZAMIENTO_SAN_ANDRES if codigo == CODIGO_SAN_ANDRES else (0, 0)
        figuras.append((codigo, [[(x + dx, y + dy) for x, y in anillo] for anillo in anillos(f["geometry"])]))

    puntos = [p for _, an in figuras for anillo in an for p in anillo]
    min_x, max_x = min(p[0] for p in puntos), max(p[0] for p in puntos)
    min_y, max_y = min(p[1] for p in puntos), max(p[1] for p in puntos)
    k = math.cos(math.radians((min_y + max_y) / 2))
    escala = ANCHO_MAPA / ((max_x - min_x) * k)
    alto = round((max_y - min_y) * escala)

    def proyectar(x, y):
        return round((x - min_x) * k * escala, 1), round((max_y - y) * escala, 1)

    rutas = {}
    for codigo, an in figuras:
        partes = []
        for anillo in an:
            pts, ultimo = [], None
            for x, y in anillo:
                p = proyectar(x, y)
                if ultimo is None or abs(p[0] - ultimo[0]) + abs(p[1] - ultimo[1]) >= 1.2:
                    pts.append(p)
                    ultimo = p
            if len(pts) >= 3:
                partes.append("M" + "L".join(f"{a:g},{b:g}" for a, b in pts) + "Z")
        rutas[codigo] = rutas.get(codigo, "") + "".join(partes)
    return {"ancho": ANCHO_MAPA, "alto": alto, "rutas": rutas}


def construir_departamentos() -> list[dict]:
    campos_num = {
        "juzgados", "procesos_ingresados_2025", "procesos_en_inventario_2025", "violencia_intrafamiliar_2025",
        "solicitudes_conciliacion_2025", "poblacion_2018", "demanda_justicia_2025", "consultorios_juridicos",
        "comisarias", "casas_justicia", "demanda_por_100k", "indice_zona_caliente_promedio",
        "atenciones_casas_justicia_2025", "ingresos_familia", "ingresos_civil", "ingresos_laboral", "ingresos_penal", "ingresos_pequenas_causas",
    }
    filas = []
    with (DATA / "zona_caliente_departamentos.csv").open(encoding="utf-8-sig") as fh:
        for fila in csv.DictReader(fh):
            d = {"codigo": fila["codigo"], "departamento": fila["departamento"]}
            for c in campos_num:
                valor = fila.get(c, "")
                d[c] = float(valor) if valor not in ("", None) else None
            filas.append(d)
    return filas


def main() -> None:
    datos = {
        "respuestas": leer_json("respuestas.json")["respuestas"],
        "lugares": leer_json("lugares.json"),
        "cartas": leer_json("cartas.json"),
        "temas": leer_json("temas.json"),
        "intenciones": leer_json("intenciones.json"),
        "casosDemo": leer_json("casos_demo.json")["casos"],
        "festivos": leer_json("festivos_co.json")["festivos"],
        "departamentos": construir_departamentos(),
        "mapa": construir_mapa(),
    }
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    cuerpo = json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
    SALIDA.write_text(
        "/* Archivo generado por scripts/build_data.py. No editar a mano: edita /data y vuelve a generarlo. */\n"
        f"window.CercaniaData = {cuerpo};\n",
        encoding="utf-8",
    )
    print(f"OK  {SALIDA.relative_to(RAIZ)}  ({SALIDA.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
