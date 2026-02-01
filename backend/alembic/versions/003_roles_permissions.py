"""Roles and permissions: Permission, Role, RolePermission; User.role_id

Revision ID: 003
Revises: 002
Create Date: 2026-02-01

"""
from typing import Sequence, Union
import uuid

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy import inspect

revision: str = "003"
down_revision: Union[str, None] = "002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Fixed UUIDs for default roles so backfill is deterministic
ADMIN_ROLE_ID = "11111111-1111-1111-1111-111111111111"
USER_ROLE_ID = "22222222-2222-2222-2222-222222222222"

PERMISSIONS = [
    ("users:read", "List and view users"),
    ("users:write", "Create, update, delete users and manage roles"),
    ("records:read", "List and view records"),
    ("records:write", "Create and update records"),
    ("records:delete", "Delete records"),
    ("batches:process", "Process batch uploads"),
    ("files:read", "View processed files"),
]


def _table_exists(conn, name: str) -> bool:
    return name in inspect(conn).get_table_names()


def _column_exists(conn, table: str, column: str) -> bool:
    return any(c["name"] == column for c in inspect(conn).get_columns(table))


def upgrade() -> None:
    conn = op.get_bind()

    # Create permissions table only if it doesn't exist (e.g. already created by create_all)
    if not _table_exists(conn, "permissions"):
        op.create_table(
            "permissions",
            sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column("code", sa.String(64), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(op.f("ix_permissions_code"), "permissions", ["code"], unique=True)

    # Create roles table only if it doesn't exist
    if not _table_exists(conn, "roles"):
        op.create_table(
            "roles",
            sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column("name", sa.String(128), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(op.f("ix_roles_name"), "roles", ["name"], unique=False)

    # Create role_permissions table only if it doesn't exist
    if not _table_exists(conn, "role_permissions"):
        op.create_table(
            "role_permissions",
            sa.Column("role_id", postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column("permission_id", postgresql.UUID(as_uuid=True), nullable=False),
            sa.ForeignKeyConstraint(["permission_id"], ["permissions.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["role_id"], ["roles.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("role_id", "permission_id"),
            sa.UniqueConstraint("role_id", "permission_id", name="uq_role_permission"),
        )

    # Seed permissions (ON CONFLICT DO NOTHING so safe if already seeded)
    for code, description in PERMISSIONS:
        pid = str(uuid.uuid4())
        conn.execute(
            sa.text(
                "INSERT INTO permissions (id, code, description) VALUES (:id, :code, :desc)"
                " ON CONFLICT (code) DO NOTHING"
            ),
            {"id": pid, "code": code, "desc": description or None},
        )
    # Get actual permission ids (from DB, in case some were already present)
    perm_rows = conn.execute(sa.text("SELECT id, code FROM permissions ORDER BY code")).fetchall()
    permission_ids = [(str(r[0]), r[1]) for r in perm_rows]

    # Seed roles (fixed IDs; ON CONFLICT DO NOTHING)
    conn.execute(
        sa.text(
            "INSERT INTO roles (id, name, description) VALUES (:id, :name, :desc)"
            " ON CONFLICT (id) DO NOTHING"
        ),
        {"id": ADMIN_ROLE_ID, "name": "Admin", "desc": "Full access"},
    )
    conn.execute(
        sa.text(
            "INSERT INTO roles (id, name, description) VALUES (:id, :name, :desc)"
            " ON CONFLICT (id) DO NOTHING"
        ),
        {"id": USER_ROLE_ID, "name": "User", "desc": "Records, batches, files"},
    )

    # Seed role_permissions (ON CONFLICT DO NOTHING)
    for pid, code in permission_ids:
        conn.execute(
            sa.text(
                "INSERT INTO role_permissions (role_id, permission_id) VALUES (:rid, :pid)"
                " ON CONFLICT (role_id, permission_id) DO NOTHING"
            ),
            {"rid": ADMIN_ROLE_ID, "pid": pid},
        )
    for pid, code in permission_ids:
        if code.startswith("records:") or code == "batches:process" or code == "files:read":
            conn.execute(
                sa.text(
                    "INSERT INTO role_permissions (role_id, permission_id) VALUES (:rid, :pid)"
                    " ON CONFLICT (role_id, permission_id) DO NOTHING"
                ),
                {"rid": USER_ROLE_ID, "pid": pid},
            )

    # Add users.role_id and migrate from role column only if not already done
    if not _column_exists(conn, "users", "role_id"):
        op.add_column(
            "users",
            sa.Column("role_id", postgresql.UUID(as_uuid=True), nullable=True),
        )
        op.create_foreign_key(
            "fk_users_role_id_roles",
            "users",
            "roles",
            ["role_id"],
            ["id"],
            ondelete="RESTRICT",
        )

        # Backfill: admin -> Admin role, else -> User role (only if role column exists)
        if _column_exists(conn, "users", "role"):
            conn.execute(
                sa.text(
                    "UPDATE users SET role_id = :admin_id WHERE role = 'admin'"
                ),
                {"admin_id": ADMIN_ROLE_ID},
            )
            conn.execute(
                sa.text(
                    "UPDATE users SET role_id = :user_id WHERE role_id IS NULL"
                ),
                {"user_id": USER_ROLE_ID},
            )
            op.drop_column("users", "role")
        else:
            # No role column (e.g. create_all from new model): set all to User role
            conn.execute(
                sa.text("UPDATE users SET role_id = :user_id WHERE role_id IS NULL"),
                {"user_id": USER_ROLE_ID},
            )

        op.alter_column(
            "users",
            "role_id",
            existing_type=postgresql.UUID(as_uuid=True),
            nullable=False,
        )


def downgrade() -> None:
    conn = op.get_bind()
    if _column_exists(conn, "users", "role_id"):
        op.add_column(
            "users",
            sa.Column("role", sa.String(32), nullable=True),
        )
        conn.execute(
            sa.text("UPDATE users SET role = 'admin' WHERE role_id = :id"),
            {"id": ADMIN_ROLE_ID},
        )
        conn.execute(
            sa.text("UPDATE users SET role = 'user' WHERE role IS NULL"),
        )
        op.alter_column(
            "users",
            "role",
            existing_type=sa.String(32),
            nullable=False,
            server_default="user",
        )
        op.drop_constraint("fk_users_role_id_roles", "users", type_="foreignkey")
        op.drop_column("users", "role_id")

    if _table_exists(conn, "role_permissions"):
        op.drop_table("role_permissions")
    if _table_exists(conn, "roles"):
        op.drop_index(op.f("ix_roles_name"), table_name="roles")
        op.drop_table("roles")
    if _table_exists(conn, "permissions"):
        op.drop_index(op.f("ix_permissions_code"), table_name="permissions")
        op.drop_table("permissions")
