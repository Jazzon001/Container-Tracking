"""Carga al catálogo el proceso de cada carro, a partir del Excel de NOW (hoja "Containers").

Con el catálogo, la pantalla Liberar sabe de qué proceso es un carro nuevo sin preguntarlo.
No crea carros ni los vuelve disponibles: el inventario sigue en 0 hasta que lleguen a liberación.

Uso (desde la carpeta backend, con el entorno virtual activo; para producción define
DATABASE_URL solo en tu terminal):
    python -m scripts.cargar_catalogo ..\\datos\\Carros.xlsx            (solo revisa)
    python -m scripts.cargar_catalogo ..\\datos\\Carros.xlsx --guardar   (guarda)

Se puede repetir sin duplicar: solo agrega los carros que aún no estaban.
"""
import argparse
import sys
from pathlib import Path

from app.database import SessionLocal
from app.errores import ErrorDeNegocio
from app.migraciones import aplicar_migraciones
from app.services.catalogo import cargar_catalogo
from app.services.importacion import leer_carros


def main() -> int:
    parser = argparse.ArgumentParser(description="Carga el catálogo de carros desde el Excel de NOW.")
    parser.add_argument("archivo", type=Path)
    parser.add_argument("--guardar", action="store_true", help="guarda; sin esto solo muestra")
    argumentos = parser.parse_args()

    try:
        lectura = leer_carros(argumentos.archivo)
    except ErrorDeNegocio as error:
        print(error)
        return 1

    aplicar_migraciones()
    with SessionLocal() as db:
        nuevos = cargar_catalogo(db, lectura, argumentos.guardar)

    verbo = "Agregados" if argumentos.guardar else "Se agregarían"
    print(f"{verbo} al catálogo: {nuevos} carros nuevos (de {len(lectura.carros)} leídos).")
    for problema in lectura.problemas:
        print(f"  Fila {problema.fila}: {problema.motivo}")
    if not argumentos.guardar:
        print("No se guardó nada. Agrega --guardar para hacerlo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
