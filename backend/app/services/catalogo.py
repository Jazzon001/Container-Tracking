"""Catálogo de carros: de qué proceso es cada carro, según el Excel de NOW.

Se llena una vez (y se repite cuando NOW agrega carros) con `scripts/cargar_catalogo.py`.
Reutiliza la lectura de `importacion.py`, que ya valida el archivo.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import CatalogoCarro, TipoCarro
from app.services.importacion import Lectura


def tipo_en_catalogo(db: Session, numero: str) -> TipoCarro | None:
    """El proceso del carro, o None si el carro no está en el catálogo."""
    return db.scalar(select(CatalogoCarro.tipo).where(CatalogoCarro.numero == numero.upper()))


def cargar_catalogo(db: Session, lectura: Lectura, guardar: bool) -> int:
    """Agrega al catálogo los carros que aún no están. Devuelve cuántos son nuevos.

    Repetirlo no duplica nada ni cambia el proceso de los que ya estaban."""
    existentes = set(db.scalars(select(CatalogoCarro.numero)))
    nuevos = [c for c in lectura.carros if c.numero.upper() not in existentes]
    if guardar:
        db.add_all(CatalogoCarro(numero=c.numero.upper(), tipo=c.tipo) for c in nuevos)
        db.commit()
    return len(nuevos)
