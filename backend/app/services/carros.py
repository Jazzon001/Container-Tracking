"""Reglas de negocio de los carros, independientes de HTTP."""
import re
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.errores import CarroExistente, CarroNoEncontrado, ContenedorEnUso, EstadoInvalido
from app.models import Carga, Carro, EstadoCarro, TipoCarro
from app.services.catalogo import tipo_en_catalogo
from app.tiempo import ahora


def obtener_carro(db: Session, carro_id: int) -> Carro:
    carro = db.get(Carro, carro_id)
    if carro is None:
        raise CarroNoEncontrado()
    return carro


def registrar_disponible(db: Session, numero: str, tipo: TipoCarro) -> Carro:
    """Da de alta un carro, que queda disponible. Falla si el número ya existe."""
    carro = Carro(numero=numero, tipo=tipo)
    db.add(carro)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise CarroExistente()
    return carro


def listar_carros(
    db: Session,
    estado: EstadoCarro | None = None,
    numero: str | None = None,
    tipo: TipoCarro | None = None,
    contenedor_elemento: str | None = None,
) -> list[Carro]:
    consulta = select(Carro).order_by(Carro.id)
    if estado is not None:
        consulta = consulta.where(Carro.estado == estado)
    if numero is not None:
        consulta = consulta.where(Carro.numero == numero)
    if tipo is not None:
        consulta = consulta.where(Carro.tipo == tipo)
    if contenedor_elemento is not None:
        consulta = consulta.where(Carro.contenedor_elemento == contenedor_elemento)
    return list(db.scalars(consulta).all())


def transicionar_estado(
    db: Session,
    carro_id: int,
    desde: EstadoCarro,
    valores: dict,
    error_estado: str,
    momento: datetime | None = None,
) -> None:
    """Cambia el carro de un estado a otro de forma atómica (sin hacer commit).

    La condición `estado == desde` va dentro del UPDATE para que, si dos usuarios
    actúan sobre el mismo carro a la vez, solo uno lo consiga. Cada cambio de estado
    registra también cuándo ocurrió (`estado_desde`), en un solo lugar para todas
    las operaciones. Quien necesite registrar el mismo instante en otro lado (el
    historial de cargas) lo pasa en `momento`.
    """
    resultado = db.execute(
        update(Carro)
        .where(Carro.id == carro_id, Carro.estado == desde)
        .values(**valores, estado_desde=momento or ahora())
    )
    if resultado.rowcount == 0:
        db.rollback()
        obtener_carro(db, carro_id)  # lanza CarroNoEncontrado si no existe
        raise EstadoInvalido(error_estado)


def _carro_actualizado(db: Session, carro_id: int) -> Carro:
    carro = obtener_carro(db, carro_id)
    db.refresh(carro)
    return carro


def cargar_carro(db: Session, carro_id: int, contenedor_elemento: str) -> Carro:
    """Asocia un carro disponible con un contenedor elemento y lo pone en tránsito.

    También abre su registro en el historial de cargas, en la misma transacción: o se
    guardan el cambio de estado y el historial, o ninguno de los dos."""
    momento = ahora()
    try:
        transicionar_estado(
            db,
            carro_id,
            EstadoCarro.DISPONIBLE,
            {"estado": EstadoCarro.EN_TRANSITO, "contenedor_elemento": contenedor_elemento},
            "El carro no está disponible para cargarse",
            momento,
        )
        db.add(Carga(carro_id=carro_id, contenedor_elemento=contenedor_elemento, cargada_en=momento))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ContenedorEnUso()
    return _carro_actualizado(db, carro_id)


def entregar_carro(db: Session, carro_id: int) -> Carro:
    """Almacén recibe el carro vacío: queda disponible y libera su contenedor elemento.

    Cierra su registro en el historial de cargas. Si el carro iba en tránsito desde antes
    de existir el historial y no tiene registro abierto, no se considera un error."""
    momento = ahora()
    transicionar_estado(
        db,
        carro_id,
        EstadoCarro.EN_TRANSITO,
        {"estado": EstadoCarro.DISPONIBLE, "contenedor_elemento": None},
        "El carro no está en tránsito",
        momento,
    )
    db.execute(
        update(Carga)
        .where(Carga.carro_id == carro_id, Carga.recibida_en.is_(None))
        .values(recibida_en=momento)
    )
    db.commit()
    return _carro_actualizado(db, carro_id)


# Los carros de POY van de dos en dos: P201A y P201B se mueven siempre juntos.
_LADOS = re.compile(r"^(.+\d)([AB])$")


def numero_de_la_pareja(carro: Carro) -> str | None:
    """El número del otro lado (P201A -> P201B), o None si el carro no es de POY o no tiene lado."""
    lados = _LADOS.match(carro.numero)
    if carro.tipo != TipoCarro.POY or lados is None:
        return None
    return lados.group(1) + ("B" if lados.group(2) == "A" else "A")


def liberar_pareja(db: Session, carro: Carro) -> Carro | None:
    """Libera también el otro lado del carro, para que nadie lo haga lado por lado.

    - Si el otro lado está en tránsito, se libera.
    - Si todavía no existe pero está en el catálogo de NOW, se registra ya disponible.
    - Si ya está disponible, en mantenimiento o no existe en el catálogo, no se toca.
    Devuelve el otro lado si cambió, o None si no hubo nada que hacer."""
    numero = numero_de_la_pareja(carro)
    if numero is None:
        return None
    pareja = db.scalar(select(Carro).where(Carro.numero == numero))
    try:
        if pareja is None:
            if tipo_en_catalogo(db, numero) != carro.tipo:
                return None
            return registrar_disponible(db, numero, carro.tipo)
        if pareja.estado == EstadoCarro.EN_TRANSITO:
            return entregar_carro(db, pareja.id)
    except (CarroExistente, EstadoInvalido):
        return None  # otro usuario se adelantó: el otro lado ya quedó como debía
    return None
