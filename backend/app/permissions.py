"""Permission codes and descriptions for seeding and require_permission checks."""
from __future__ import annotations

PERMISSION_CODES = [
    ("users:read", "List and view users"),
    ("users:write", "Create, update, delete users and manage roles"),
    ("records:read", "List and view records"),
    ("records:write", "Create and update records"),
    ("records:delete", "Delete records"),
    ("batches:process", "Process batch uploads"),
    ("files:read", "View processed files"),
]

# Fixed UUIDs for default roles (must match migration 003)
ADMIN_ROLE_ID = "11111111-1111-1111-1111-111111111111"
USER_ROLE_ID = "22222222-2222-2222-2222-222222222222"
