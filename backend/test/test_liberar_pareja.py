"""Los carros de POY van de dos en dos (P201A y P201B): al liberar uno, se libera el otro lado."""
import pytest

from app.models import CatalogoCarro, Rol, TipoCarro


@pytest.fixture
def en_catalogo(sesion_de_pruebas):
    def _agregar(numero, tipo=TipoCarro.POY):
        with sesion_de_pruebas() as db:
            db.add(CatalogoCarro(numero=numero, tipo=tipo))
            db.commit()

    return _agregar


@pytest.fixture
def en_transito(crear_carro, cargar):
    def _poner(numero, tipo="poy", contenedor="1"):
        carro = crear_carro(numero, tipo)
        cargar(carro["id"], contenedor)
        return carro

    return _poner


def estado(client, numero):
    return client.get("/carros", params={"numero": numero}).json()[0]["estado"]


def test_liberar_un_lado_libera_tambien_el_otro(client, en_transito):
    a = en_transito("P201A", contenedor="1")
    en_transito("P201B", contenedor="2")

    r = client.post(f"/carros/{a['id']}/entrega")

    assert r.status_code == 200
    assert r.json()["numero"] == "P201A" and r.json()["estado"] == "disponible"
    assert r.json()["pareja"]["numero"] == "P201B" and r.json()["pareja"]["estado"] == "disponible"
    assert estado(client, "P201B") == "disponible"


def test_vale_liberar_por_cualquiera_de_los_dos_lados(client, en_transito):
    en_transito("P201A", contenedor="1")
    b = en_transito("P201B", contenedor="2")

    r = client.post(f"/carros/{b['id']}/entrega")

    assert r.json()["pareja"]["numero"] == "P201A"
    assert estado(client, "P201A") == "disponible"


def test_libera_el_contenedor_y_cierra_la_carga_del_otro_lado(client, en_transito, cargar):
    a = en_transito("P201A", contenedor="1")
    b = en_transito("P201B", contenedor="2")
    client.post(f"/carros/{a['id']}/entrega")
    # El contenedor del otro lado quedó libre: otro carro ya puede usarlo.
    otro = client.post("/carros", json={"numero": "P300A", "tipo": "poy"}).json()
    assert cargar(otro["id"], "2").status_code == 200
    assert client.get(f"/carros/{b['id']}").json()["contenedor_elemento"] is None


def test_si_el_otro_lado_no_existe_pero_esta_en_el_catalogo_se_registra_disponible(client, en_transito, en_catalogo):
    a = en_transito("P201A")
    en_catalogo("P201B")

    r = client.post(f"/carros/{a['id']}/entrega")

    assert r.json()["pareja"]["numero"] == "P201B"
    assert estado(client, "P201B") == "disponible"


def test_si_el_otro_lado_no_existe_ni_esta_en_el_catalogo_solo_se_libera_el_uno(client, en_transito):
    a = en_transito("R001A")

    r = client.post(f"/carros/{a['id']}/entrega")

    assert r.status_code == 200
    assert r.json()["pareja"] is None
    assert client.get("/carros", params={"numero": "R001B"}).json() == []


def test_si_el_otro_lado_ya_esta_disponible_no_se_toca(client, en_transito, crear_carro):
    a = en_transito("P201A")
    b = crear_carro("P201B", "poy")

    r = client.post(f"/carros/{a['id']}/entrega")

    assert r.json()["pareja"] is None
    assert client.get(f"/carros/{b['id']}").json()["estado_desde"] == b["estado_desde"]


def test_si_el_otro_lado_esta_en_mantenimiento_no_se_toca(client, en_transito, crear_carro):
    a = en_transito("P201A")
    b = crear_carro("P201B", "poy")
    assert client.post(f"/carros/{b['id']}/mantenimiento", json={"motivo": "golpe"}).status_code in (200, 201)

    r = client.post(f"/carros/{a['id']}/entrega")

    assert r.json()["pareja"] is None
    assert estado(client, "P201B") == "en_mantenimiento"


def test_dty_y_twisting_no_se_emparejan(client, en_transito):
    d = en_transito("D001A", "dty", "1")
    en_transito("D001B", "dty", "2")

    r = client.post(f"/carros/{d['id']}/entrega")

    assert r.json()["pareja"] is None
    assert estado(client, "D001B") == "en_transito"


def test_un_carro_sin_lado_no_tiene_pareja(client, en_transito):
    a = en_transito("DP001")
    assert client.post(f"/carros/{a['id']}/entrega").json()["pareja"] is None


def test_registrar_un_lado_nuevo_registra_tambien_el_otro(cliente_como, en_catalogo, client):
    en_catalogo("P201A")
    en_catalogo("P201B")

    r = cliente_como(Rol.EMPACADOR_POY).post("/carros/registro", json={"numero": "P201A"})

    assert r.status_code == 201
    assert r.json()["pareja"]["numero"] == "P201B"
    assert estado(client, "P201A") == estado(client, "P201B") == "disponible"


def test_registrar_un_lado_libera_el_otro_si_estaba_en_transito(cliente_como, en_catalogo, en_transito, client):
    en_catalogo("P201A")
    en_transito("P201B")

    r = cliente_como(Rol.EMPACADOR_POY).post("/carros/registro", json={"numero": "P201A"})

    assert r.json()["pareja"]["numero"] == "P201B"
    assert estado(client, "P201B") == "disponible"
