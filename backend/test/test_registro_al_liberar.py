"""Un carro que regresa vacío y aún no está en el sistema se da de alta ya disponible."""
from app.models import Rol


def test_perfil_de_proceso_registra_carro_de_su_proceso(cliente_como):
    r = cliente_como(Rol.EMPACADOR_POY).post("/carros/registro", json={"numero": "P-500"})
    assert r.status_code == 201
    assert r.json()["tipo"] == "poy"
    assert r.json()["estado"] == "disponible"


def test_el_carro_registrado_queda_visible_y_listo_para_cargar(client, cliente_como, cargar):
    carro = cliente_como(Rol.DIGITADOR_DTY).post("/carros/registro", json={"numero": "D-1"}).json()
    assert client.get("/carros", params={"numero": "D-1"}).json()[0]["id"] == carro["id"]
    assert cargar(carro["id"]).status_code == 200


def test_administrador_debe_indicar_el_proceso(client):
    sin = client.post("/carros/registro", json={"numero": "P-1"})
    assert sin.status_code == 422
    con = client.post("/carros/registro", json={"numero": "P-1", "tipo": "twisting"})
    assert con.status_code == 201 and con.json()["tipo"] == "twisting"


def test_no_registra_carros_de_otro_proceso(cliente_como):
    r = cliente_como(Rol.EMPACADOR_POY).post("/carros/registro", json={"numero": "X", "tipo": "dty"})
    assert r.status_code == 403


def test_numero_repetido_devuelve_409(cliente_como, crear_carro):
    crear_carro("P-9")
    r = cliente_como(Rol.EMPACADOR_POY).post("/carros/registro", json={"numero": "P-9"})
    assert r.status_code == 409


def test_exige_sesion(cliente_anonimo):
    assert cliente_anonimo.post("/carros/registro", json={"numero": "P-1"}).status_code == 401
