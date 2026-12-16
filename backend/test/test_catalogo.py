"""El proceso de un carro nuevo sale del catálogo (Excel de NOW); solo se pregunta si no está."""
from pathlib import Path

import openpyxl
import pytest

from app.models import CatalogoCarro, Rol, TipoCarro
from app.services.catalogo import cargar_catalogo, tipo_en_catalogo
from app.services.importacion import leer_carros


@pytest.fixture
def excel(tmp_path) -> Path:
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "Containers"
    hoja.append(["IT", "Code"])
    for fila in (["C01", "P-1"], ["C02", "D-1"], ["C03", "T-1"]):
        hoja.append(fila)
    ruta = tmp_path / "carros.xlsx"
    libro.save(ruta)
    return ruta


@pytest.fixture
def catalogo(sesion_de_pruebas, excel):
    with sesion_de_pruebas() as db:
        cargar_catalogo(db, leer_carros(excel), guardar=True)


def test_cargar_sin_guardar_solo_cuenta(sesion_de_pruebas, excel):
    with sesion_de_pruebas() as db:
        assert cargar_catalogo(db, leer_carros(excel), guardar=False) == 3
        assert db.query(CatalogoCarro).count() == 0


def test_cargar_dos_veces_no_duplica(sesion_de_pruebas, excel):
    with sesion_de_pruebas() as db:
        assert cargar_catalogo(db, leer_carros(excel), guardar=True) == 3
        assert cargar_catalogo(db, leer_carros(excel), guardar=True) == 0
        assert db.query(CatalogoCarro).count() == 3


def test_busca_el_proceso_sin_importar_mayusculas(sesion_de_pruebas, catalogo):
    with sesion_de_pruebas() as db:
        assert tipo_en_catalogo(db, "d-1") == TipoCarro.DTY
        assert tipo_en_catalogo(db, "NO-EXISTE") is None


def test_administrador_no_tiene_que_indicar_el_proceso_si_el_carro_esta_en_el_catalogo(client, catalogo):
    r = client.post("/carros/registro", json={"numero": "D-1"})
    assert r.status_code == 201 and r.json()["tipo"] == "dty"


def test_el_catalogo_manda_sobre_el_proceso_indicado(client, catalogo):
    r = client.post("/carros/registro", json={"numero": "P-1", "tipo": "twisting"})
    assert r.json()["tipo"] == "poy"


def test_fuera_del_catalogo_el_administrador_si_debe_indicarlo(client, catalogo):
    assert client.post("/carros/registro", json={"numero": "X-9"}).status_code == 422


def test_un_perfil_no_registra_un_carro_que_el_catalogo_dice_que_es_de_otro_proceso(cliente_como, catalogo):
    r = cliente_como(Rol.EMPACADOR_POY).post("/carros/registro", json={"numero": "D-1"})
    assert r.status_code == 403


def test_perfil_de_proceso_registra_con_su_proceso_si_el_carro_no_esta_en_el_catalogo(cliente_como, catalogo):
    r = cliente_como(Rol.EMPACADOR_DTY).post("/carros/registro", json={"numero": "X-9"})
    assert r.status_code == 201 and r.json()["tipo"] == "dty"


def test_los_codigos_se_guardan_en_mayusculas(client):
    r = client.post("/carros/registro", json={"numero": "  p-77 ", "tipo": "poy"})
    assert r.json()["numero"] == "P-77"
    carga = client.post(f"/carros/{r.json()['id']}/carga", json={"contenedor_elemento": "ab12"})
    assert carga.json()["contenedor_elemento"] == "AB12"


def test_el_usuario_no_se_pasa_a_mayusculas(client):
    r = client.post("/usuarios", json={"username": "ana", "password": "clave-larga-1", "rol": "admin"})
    assert r.json()["username"] == "ana"
