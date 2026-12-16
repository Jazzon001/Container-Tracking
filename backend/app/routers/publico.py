"""Consulta pública (sin sesión) de los carros: solo lectura.

Cualquiera puede ver cuántos carros hay en cada estado y sus números. Nada más: no se expone
el contenedor elemento ni ninguna operación. Cargar, liberar, mantenimiento, historial y
reportes siguen exigiendo sesión y permiso (ver ADR 0010).
"""
from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import CarroPublico
from app.services import carros as servicio

router = APIRouter(prefix="/publico", tags=["público"])

# Una consulta pública puede repetirse muchas veces: el navegador la reutiliza unos segundos.
SEGUNDOS_EN_CACHE = 10


@router.get("/carros", response_model=list[CarroPublico])
def listar_carros(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = f"public, max-age={SEGUNDOS_EN_CACHE}"
    return servicio.listar_carros(db)
