"""catálogo de carros

Crea la tabla `catalogo_carros`: la lista de carros que existen en la planta y a qué proceso
pertenece cada uno (se llena desde el Excel de NOW con `scripts.cargar_catalogo`). Sirve para
saber el proceso de un carro nuevo cuando llega a la liberación. No es inventario: estar en el
catálogo no vuelve disponible a un carro.

El proceso se guarda como texto (no como el tipo enumerado de PostgreSQL), para no depender de
un tipo creado en otra migración. En PostgreSQL se activa también la seguridad por filas, igual
que en las demás tablas (ver 0003).

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-16
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0005"
down_revision: Union[str, Sequence[str], None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _es_postgresql() -> bool:
    return op.get_context().dialect.name == "postgresql"


def upgrade() -> None:
    op.create_table(
        "catalogo_carros",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("numero", sa.String(length=50), nullable=False),
        sa.Column(
            "tipo",
            sa.Enum("POY", "DTY", "TWISTING", name="tipocarro_catalogo", native_enum=False, length=20),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("catalogo_carros", schema=None) as batch_op:
        batch_op.create_index(batch_op.f("ix_catalogo_carros_numero"), ["numero"], unique=True)

    if _es_postgresql():
        op.execute("ALTER TABLE catalogo_carros ENABLE ROW LEVEL SECURITY")
        op.execute(
            "CREATE POLICY catalogo_carros_sin_acceso_directo ON catalogo_carros "
            "FOR ALL USING (false) WITH CHECK (false)"
        )


def downgrade() -> None:
    if _es_postgresql():
        op.execute("DROP POLICY IF EXISTS catalogo_carros_sin_acceso_directo ON catalogo_carros")
    op.drop_table("catalogo_carros")
