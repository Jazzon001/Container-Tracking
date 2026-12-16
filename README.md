# Container-Tracking

Sistema web para dar **trazabilidad a los carros** (contenedores de bobinas) que circulan entre los procesos de producción de hilo de poliéster de **UTEXA**, identificar cuánto tiempo permanece cada uno en cada proceso y por qué, y mantener un **inventario en tiempo real de los carros disponibles**.

> **Código de verificación:** `LEARN-CAP-5BC13866`

---

## Contexto

UTEXA fabrica hilo de poliéster en tres procesos de producción:

- **POY**: produce hilo semiterminado, que es la materia prima de DTY.
- **DTY**: consume el POY y produce hilo terminado.
- **Twisting**: proceso de retorcido que recibe producto de DTY.

El producto se traslada en **carros**: contenedores con **24 bobinas de máximo 15 kg** cada una. Existen alrededor de **386 carros**. Cada carro cargado se notifica al ERP **NOW**, que genera un código único llamado **contenedor elemento**.

## Problema

NOW deja de mostrar el carro cuando el producto se consume en DTY y asume que el carro ya está libre. En la práctica, DTY retiene muchos carros vacíos durante mucho tiempo. Cuando POY se queda sin carros, debe buscarlos de urgencia en DTY. Si no los encuentra, las bobinas se colocan en tarimas y se rompe el flujo normal de producción.

NOW tampoco permite saber dónde está un carro vacío, desde cuándo, ni si está en mantenimiento.

## Solución propuesta

Un sistema **paralelo a NOW**, que no modifica los procesos de calidad ni de almacén, y que se compone de tres módulos.

### 1. Control de carros en tiempo real

- POY **escanea el código del contenedor elemento** al cargar un carro, y así se asocia carro ↔ contenedor elemento.
- Cuando el carro regresa vacío, **almacén lo busca en el sistema y lo marca como entregado**. Entonces pasa al inventario de carros disponibles de POY.
- POY consulta en tiempo real **cuántos carros tiene disponibles, cuáles no han regresado y desde hace cuánto tiempo**.

### 2. Mantenimiento de carros

- Registro de **fecha de entrada y de salida** de mantenimiento por carro.
- Aplica a los carros de POY y a los carros propios de DTY.

### 3. Reporte de tiempos por etapa

- Se **sube un archivo Excel descargado de NOW**.
- El sistema lo combina con los registros propios y entrega un reporte del **tiempo que cada contenedor elemento estuvo en cada proceso**, para detectar cuellos de botella.
- Etapas de NOW que se pueden cruzar: notificado → liberado por calidad → transferido a custodia → salida de custodia / entrada a DTY.

## Flujo de los carros

| Origen | Destino | Estado del carro |
|---|---|---|
| POY | DTY | Con producto |
| DTY | POY | Vacío |
| DTY | Empaque / Twisting | Con producto (carros propios de DTY) |
| Empaque / Twisting | DTY | Vacío |

## Requisitos clave

- **Captura de códigos** con lector de código de barras **y** escritura manual en el mismo campo.
- **Responsive**: debe poder usarse desde el celular.
- **Perfiles por proceso**: digitador, intermedio y empacador de POY; digitador y empacador de DTY y de Twisting; el perfil Twisting (libera carros de DTY) y el administrador. Cada perfil ve solo los carros de su proceso.
- **Concurrencia**: al menos 4 usuarios simultáneos, con validaciones para que un carro no se asigne dos veces a la vez.

## Stack tecnológico

| Capa | Tecnología |
|---|---|
| Frontend | Angular |
| Backend | Python con FastAPI |
| Pruebas | Pytest (backend) y pruebas de Angular (frontend) |
| CI | GitHub Actions |

## Estructura prevista del repositorio

```
Container-Tracking/
├── backend/      # API FastAPI
├── frontend/     # Aplicación Angular
├── docs/         # Documentación y decisiones técnicas
└── .github/
    └── workflows/  # Integración continua
```

## Estado del proyecto

Backend (FastAPI + SQLAlchemy) y frontend (Angular) en desarrollo.

| Módulo | Estado |
|---|---|
| 1. Control de carros en tiempo real | Carga, entrega y consulta de carros disponibles implementadas |
| 2. Mantenimiento de carros | Entrada, salida e historial implementados |
| Historial de cargas (base del reporte de tiempos) | Cada viaje de un carro se registra y se consulta en la pantalla Historial |
| 3. Reporte de tiempos por etapa | Pendiente |
| Roles y autenticación | Inicio de sesión con JWT y permisos por rol implementados |
| Migraciones de la base de datos | Implementadas (Alembic); se aplican solas al arrancar |
| Despliegue (Supabase, Render, Vercel) | Publicado: interfaz en Vercel, API en Render y base en Supabase |
| PWA y uso sin conexión | Instalable, con service worker; sin conexión muestra lo último guardado (solo lectura) |
| Frontend (Angular) | Inicio de sesión, lista de carros con resumen por estado, desde hace cuánto está cada carro así y actualización automática, carga de carros (POY, por número de carro y contenedor elemento), recepción (Almacén, solo por contenedor elemento) y mantenimiento (POY y DTY, por número de carro) con campo de escaneo |

### Endpoints disponibles

| Método y ruta | Qué hace |
|---|---|
| `POST /auth/login` | Inicia sesión y devuelve un token y el rol del usuario |
| `POST /usuarios` | Crea un usuario (solo administrador) |
| `GET /publico/carros` | **Sin sesión**: lista de carros (número, proceso, estado y desde cuándo; sin contenedor elemento). Solo lectura (ADR 0010) |
| `POST /carros` | Registra un carro (número y tipo: `poy`, `dty` o `twisting`) |
| `GET /carros` | Lista carros; filtros opcionales `?estado=`, `?numero=`, `?tipo=` y `?contenedor_elemento=` |
| `GET /carros/{id}` | Consulta un carro |
| `POST /carros/{id}/carga` | El digitador carga un carro con su contenedor elemento (sale del stock disponible) |
| `POST /carros/{id}/entrega` | Se libera el carro: vuelve al stock disponible (pantalla *Liberar*, escribiendo o escaneando el número del carro, o eligiéndolo en la lista de los que están en tránsito). Un carro que aún no existe se da de alta con `POST /carros/registro` |
| `GET /cargas` | Historial de viajes (carro, contenedor elemento, cargada y recibida); filtros `?numero=` y `?contenedor_elemento=`, y `?limite=` |
| `POST /carros/{id}/mantenimiento` | Un carro disponible entra a mantenimiento |
| `POST /carros/{id}/mantenimiento/salida` | El carro sale de mantenimiento |
| `GET /carros/{id}/mantenimiento` | Historial de mantenimiento del carro |
| `POST /reportes/carros` | Reporte de tiempos a partir del Excel de NOW (cuerpo de la petición); solo administrador |
| `POST /reportes/carros/excel` | Lo mismo, como archivo Excel para descargar; solo administrador |

Con el servidor en marcha, la documentación interactiva está en `/docs`.

### Carga inicial de carros

Los carros se importan del Excel que se descarga de NOW (hoja `Containers`; el tipo de producto `C01`, `C02` y `C03` corresponde a carros de POY, DTY y Twisting). Desde `backend`: `python -m scripts.importar_carros <archivo.xlsx>` revisa sin guardar y, con `--guardar`, agrega los carros nuevos como disponibles; repetirlo no duplica. Los archivos con datos reales van en `datos/`, que no se sube a GitHub.

### Perfiles y permisos

Todas las rutas, salvo `/health` y `/auth/login`, exigen iniciar sesión. Cada perfil pertenece a un **proceso** y **solo ve y toca los carros de ese proceso** (el administrador ve todos). Pedir un carro de otro proceso responde 404.

| Perfil | Carros de | Cargar | Liberar | Mantenimiento |
|---|---|---|---|---|
| Digitador POY | POY | sí | sí | sí |
| Intermedio POY, Empacador POY | POY | no | sí | sí |
| Digitador DTY | DTY | sí | sí | sí |
| Empacador DTY, Twisting | DTY | no | sí | sí |
| Digitador Twisting | Twisting | sí | sí | sí |
| Empacador Twisting | Twisting | no | sí | sí |
| Administrador | todos | sí | sí | sí |

Registrar carros, crear usuarios y generar el reporte de tiempos es solo del administrador. Los perfiles anteriores (`poy`, `dty`, `almacen`) se conservan para no romper a los usuarios ya creados. Los valores para crear un usuario (`digitador_poy`, `intermedio_poy`, `empacador_poy`, `digitador_dty`, `empacador_dty`, `twisting`, `digitador_twt`, `empacador_twt`) y la decisión completa están en el [ADR 0008](docs/adr/0008-perfiles-por-proceso.md).

### Documentación

- [Guía de pruebas y flujo de trabajo](docs/GUIA-PRUEBAS.md): cómo instalar, ejecutar y probar.
- [Guía de despliegue](docs/DESPLIEGUE.md): cómo publicar el sistema en Supabase, Render y Vercel.
- [Reporte de qué ha pasado con cada carro](docs/REPORTE-CARROS.md): el Excel de movimientos de NOW cruzado con las cargas del sistema (pantalla *Reporte*, solo administrador).
- [Calidad de código](docs/CALIDAD.md): cobertura de pruebas (≥ 80 % exigido en el CI) y análisis con SonarCloud.
- [Arquitectura (C4)](docs/arquitectura.md) y [decisiones (ADR)](docs/adr/).
- [Modelo de datos en JSON](docs/modelo-de-datos.json), generado con `python -m scripts.exportar_modelo` desde `backend/`.

## Convenciones de trabajo

- Commits con el formato **Conventional Commits** (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- Un commit por cambio lógico, trabajando en ramas por funcionalidad.
- Las pruebas y el CI deben pasar antes de integrar cambios.

## Cliente

- **Empresa:** UTEXA
- **Cliente directo:** William Castillo, ingeniero del sistema de gestión de calidad
- **ERP de referencia:** NOW
