"""Consulta pública (sin sesión) de los carros: solo lectura.

Cualquiera puede ver cuántos carros hay en cada estado y sus números. Nada más: no se expone
el contenedor elemento ni ninguna operación. Cargar, liberar, mantenimiento, historial y
reportes siguen exigiendo sesión y permiso (ver ADR 0010).
"""
import hashlib

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import CarroPublico
from app.services import carros as servicio

router = APIRouter(prefix="/publico", tags=["público"])



@router.get("/carros", response_model=list[CarroPublico])
def listar_carros(request: Request, response: Response, db: Session = Depends(get_db)):
    """La lista siempre es la de este instante: nunca se reutiliza una copia vieja.

    Para que consultarla muy seguido no pese, lleva una huella (ETag): si nada cambió desde la
    última vez, se responde 304 sin cuerpo y el navegador reutiliza la lista que ya tiene.
    """
    carros = servicio.listar_carros(db)
    huella = hashlib.sha1(
        "|".join(f"{c.id}:{c.estado.value}:{c.estado_desde.isoformat()}" for c in carros).encode()
    ).hexdigest()
    etiqueta = f'"{huella}"'
    cabeceras = {"ETag": etiqueta, "Cache-Control": "no-cache"}
    if request.headers.get("if-none-match") == etiqueta:
        return Response(status_code=304, headers=cabeceras)
    response.headers.update(cabeceras)
    return carros
