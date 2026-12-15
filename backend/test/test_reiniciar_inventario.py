from sqlalchemy import func, select

from app.models import Carga, Carro, Mantenimiento, Rol, TipoCarro, Usuario
from app.tiempo import ahora
from scripts.reiniciar_inventario import reiniciar


def _datos(db):
    db.add(Usuario(username="ana", password_hash="x", rol=Rol.ADMIN))
    carro = Carro(numero="P-1", tipo=TipoCarro.POY)
    db.add(carro)
    db.flush()
    db.add(Carga(carro_id=carro.id, contenedor_elemento="1", cargada_en=ahora()))
    db.add(Mantenimiento(carro_id=carro.id, fecha_entrada=ahora()))
    db.commit()


def _cuenta(db, modelo):
    return db.scalar(select(func.count()).select_from(modelo))


def test_sin_confirmar_solo_cuenta_y_no_borra(sesion_de_pruebas):
    with sesion_de_pruebas() as db:
        _datos(db)
        assert reiniciar(db, confirmar=False) == {"mantenimientos": 1, "cargas": 1, "carros": 1}
        assert _cuenta(db, Carro) == 1


def test_confirmado_borra_carros_e_historial_pero_no_usuarios(sesion_de_pruebas):
    with sesion_de_pruebas() as db:
        _datos(db)
        reiniciar(db, confirmar=True)
        assert [_cuenta(db, m) for m in (Carro, Carga, Mantenimiento)] == [0, 0, 0]
        assert _cuenta(db, Usuario) == 1
