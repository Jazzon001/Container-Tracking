from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencias import carro_accesible, permisos_de, requiere_permiso, requiere_roles, usuario_actual
from app.errores import ProcesoRequerido, SinPermiso
from app.models import Carro, EstadoCarro, Rol, TipoCarro, Usuario
from app.schemas import CargaCarro, CarroCreate, CarroLiberado, CarroOut, CarroRegistro
from app.services import carros as servicio
from app.services import catalogo as servicio_catalogo

# Consultar carros: cualquier usuario con sesión iniciada, pero solo los de su proceso.
# Cada operación que cambia datos exige además un permiso (ver app/permisos.py).
router = APIRouter(prefix="/carros", tags=["carros"], dependencies=[Depends(usuario_actual)])


def _con_pareja(db: Session, carro: Carro) -> CarroLiberado:
    """Libera también el otro lado del carro (P201A <-> P201B) y lo incluye en la respuesta."""
    pareja = servicio.liberar_pareja(db, carro)
    return CarroLiberado(
        **CarroOut.model_validate(carro).model_dump(),
        pareja=CarroOut.model_validate(pareja) if pareja else None,
    )


@router.post(
    "",
    response_model=CarroOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(requiere_roles(Rol.ADMIN))],
)
def crear_carro(datos: CarroCreate, db: Session = Depends(get_db)):
    return servicio.registrar_disponible(db, datos.numero, datos.tipo)


@router.post(
    "/registro",
    response_model=CarroLiberado,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(requiere_permiso("liberar"))],
)
def registrar_carro(
    datos: CarroRegistro, usuario: Usuario = Depends(usuario_actual), db: Session = Depends(get_db)
):
    """Un carro que regresa vacío y todavía no existe en el sistema se da de alta ya disponible
    (equivale a liberarlo). Cada perfil solo puede registrar carros de su proceso."""
    permisos = permisos_de(usuario)
    # El catálogo (Excel de NOW) manda; si el carro no está, vale lo indicado o el proceso del perfil.
    tipo = servicio_catalogo.tipo_en_catalogo(db, datos.numero) or datos.tipo or permisos.tipo
    if tipo is None:
        raise ProcesoRequerido()
    if not permisos.ve(tipo):
        raise SinPermiso()
    return _con_pareja(db, servicio.registrar_disponible(db, datos.numero, tipo))


@router.get("", response_model=list[CarroOut])
def listar_carros(
    estado: EstadoCarro | None = None,
    numero: str | None = None,
    tipo: TipoCarro | None = None,
    contenedor_elemento: str | None = None,
    usuario: Usuario = Depends(usuario_actual),
    db: Session = Depends(get_db),
):
    permisos = permisos_de(usuario)
    if tipo is not None and not permisos.ve(tipo):
        return []  # pidió carros de otro proceso: para él no hay ninguno
    return servicio.listar_carros(
        db, estado, numero, permisos.tipo or tipo, contenedor_elemento=contenedor_elemento
    )


@router.get("/{carro_id}", response_model=CarroOut)
def obtener_carro(carro: Carro = Depends(carro_accesible)):
    return carro


@router.post(
    "/{carro_id}/carga",
    response_model=CarroOut,
    dependencies=[Depends(requiere_permiso("cargar")), Depends(carro_accesible)],
)
def cargar_carro(carro_id: int, datos: CargaCarro, db: Session = Depends(get_db)):
    return servicio.cargar_carro(db, carro_id, datos.contenedor_elemento)


@router.post(
    "/{carro_id}/entrega",
    response_model=CarroLiberado,
    dependencies=[Depends(requiere_permiso("liberar")), Depends(carro_accesible)],
)
def entregar_carro(carro_id: int, db: Session = Depends(get_db)):
    return _con_pareja(db, servicio.entregar_carro(db, carro_id))
