# ADR 0010: Consulta pública de carros (solo lectura)

- **Estado:** Aceptada
- **Fecha:** 2026-12-16
- **Relacionada con:** [ADR 0003](0003-autenticacion-jwt-y-roles.md) (autenticación y roles) y [ADR 0007](0007-acceso-a-datos-y-rls.md) (acceso a datos), cuyo alcance cambia en un punto.

## Contexto

Hasta ahora toda la API exigía sesión. La empresa necesita que cualquier persona, sin usuario, pueda ver cuántos carros hay en cada estado (disponible, en tránsito, en mantenimiento) de cada proceso y sus números. Iniciar sesión queda para quienes operan (cargar, liberar, mantenimiento, historial, reportes).

## Decisión

1. Un endpoint público nuevo, `GET /publico/carros`, sin sesión. Es de **solo lectura**: la ruta no admite otros métodos.
2. Devuelve solo `id`, `numero`, `tipo`, `estado` y `estado_desde`. **Nunca** el contenedor elemento (dato del producto) ni usuarios, historial o reportes.
3. La respuesta lleva `Cache-Control: no-cache` y un `ETag`: nunca se sirve una copia vieja, y si nada cambió la API responde 304 sin datos. Así la pantalla pública puede consultar cada 3 segundos (solo con la ventana a la vista) sin pesar.
4. En el frontend, la ruta `/` muestra la misma pantalla de Carros (selector de proceso, tarjetas de estado, lista y búsqueda) leyendo ese endpoint. La barra superior sin sesión muestra el botón «Iniciar sesión».
5. Todo lo demás sigue igual: cada operación exige sesión y el permiso de su perfil. El service worker no guarda en caché las consultas públicas (solo `/carros` y `/cargas`).

## Consecuencias

- **Positivo:** el estado de los carros es visible para todos sin crear usuarios; el cambio no toca los permisos de nadie más.
- **A tener en cuenta:** los números de carro y su estado quedan visibles para **cualquiera que conozca la URL**, no solo dentro de la planta. Es una decisión de negocio aceptada por el dueño del proyecto.
- **A tener en cuenta:** la API no limita la cantidad de peticiones. La caché corta y una consulta ligera lo mitigan, pero no lo reemplazan; si se abusara, convendría agregar un límite.
