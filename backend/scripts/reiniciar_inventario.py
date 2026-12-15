"""Deja el inventario en cero antes de empezar a usar la aplicación de verdad.

Borra TODOS los carros, su historial de cargas y sus mantenimientos. No toca a los usuarios.
Después, cada carro entra al sistema cuando llega a la liberación y se registra ahí
(pantalla Liberar), así que los carros disponibles empiezan en 0 y crecen con lo real.

Uso (desde la carpeta backend, con el entorno virtual activo; si es la base de producción,
define DATABASE_URL solo en tu terminal):
    python -m scripts.reiniciar_inventario              # solo muestra qué borraría
    python -m scripts.reiniciar_inventario --confirmar  # borra de verdad (no se puede deshacer)
"""
import argparse
import sys

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.migraciones import aplicar_migraciones
from app.models import Carga, Carro, Mantenimiento

# Primero las tablas que apuntan a carros, para no romper las llaves foráneas.
TABLAS = (("mantenimientos", Mantenimiento), ("cargas", Carga), ("carros", Carro))


def reiniciar(db: Session, confirmar: bool) -> dict[str, int]:
    """Devuelve cuántas filas tiene (o tenía) cada tabla; las borra solo si `confirmar`."""
    cuentas = {nombre: db.scalar(select(func.count()).select_from(modelo)) for nombre, modelo in TABLAS}
    if confirmar:
        for _, modelo in TABLAS:
            db.execute(delete(modelo))
        db.commit()
    return cuentas


def main() -> int:
    parser = argparse.ArgumentParser(description="Deja el inventario de carros en cero.")
    parser.add_argument("--confirmar", action="store_true", help="borra de verdad; sin esto solo muestra")
    argumentos = parser.parse_args()

    aplicar_migraciones()
    with SessionLocal() as db:
        cuentas = reiniciar(db, argumentos.confirmar)
    verbo = "Borrados" if argumentos.confirmar else "Se borrarían"
    for nombre, cantidad in cuentas.items():
        print(f"{verbo}: {cantidad} de {nombre}")
    if not argumentos.confirmar:
        print("No se borró nada. Agrega --confirmar para hacerlo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
