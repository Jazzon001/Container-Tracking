"""La consulta pública de carros: sin sesión, solo lectura y sin datos del producto."""


def test_cualquiera_ve_los_carros_sin_iniciar_sesion(cliente_anonimo, crear_carro):
    crear_carro("P-1", "poy")
    crear_carro("D-1", "dty")
    r = cliente_anonimo.get("/publico/carros")
    assert r.status_code == 200
    assert {c["numero"] for c in r.json()} == {"P-1", "D-1"}


def test_solo_expone_lo_necesario_y_nunca_el_contenedor_elemento(cliente_anonimo, crear_carro, cargar):
    carro = crear_carro("P-1", "poy")
    cargar(carro["id"], "100123")
    [fila] = cliente_anonimo.get("/publico/carros").json()
    assert set(fila) == {"id", "numero", "tipo", "estado", "estado_desde"}
    assert fila["estado"] == "en_transito"
    assert "100123" not in str(fila)


def test_muestra_los_carros_en_cualquier_estado(cliente_anonimo, client, crear_carro, cargar):
    crear_carro("P-1", "poy")
    en_transito = crear_carro("P-2", "poy")
    cargar(en_transito["id"])
    estados = {c["numero"]: c["estado"] for c in cliente_anonimo.get("/publico/carros").json()}
    assert estados == {"P-1": "disponible", "P-2": "en_transito"}


def test_nunca_se_sirve_una_copia_vieja(cliente_anonimo):
    r = cliente_anonimo.get("/publico/carros")
    assert r.headers["cache-control"] == "no-cache"


def test_si_nada_cambio_responde_304_sin_cuerpo(cliente_anonimo, crear_carro):
    crear_carro("P-1", "poy")
    primera = cliente_anonimo.get("/publico/carros")
    repetida = cliente_anonimo.get("/publico/carros", headers={"If-None-Match": primera.headers["etag"]})
    assert repetida.status_code == 304
    assert repetida.content == b""


def test_si_un_carro_cambia_de_estado_la_respuesta_es_nueva(cliente_anonimo, crear_carro, cargar):
    carro = crear_carro("P-1", "poy")
    antes = cliente_anonimo.get("/publico/carros").headers["etag"]
    cargar(carro["id"])
    r = cliente_anonimo.get("/publico/carros", headers={"If-None-Match": antes})
    assert r.status_code == 200
    assert r.headers["etag"] != antes
    assert r.json()[0]["estado"] == "en_transito"


def test_es_solo_lectura(cliente_anonimo):
    assert cliente_anonimo.post("/publico/carros", json={"numero": "X", "tipo": "poy"}).status_code == 405
    assert cliente_anonimo.delete("/publico/carros").status_code == 405


def test_todo_lo_demas_sigue_exigiendo_sesion(cliente_anonimo):
    for ruta in ("/carros", "/cargas", "/carros/1"):
        assert cliente_anonimo.get(ruta).status_code == 401
    assert cliente_anonimo.post("/carros/registro", json={"numero": "X"}).status_code == 401
    assert cliente_anonimo.post("/carros/1/entrega").status_code == 401
    assert cliente_anonimo.post("/reportes/carros").status_code == 401
