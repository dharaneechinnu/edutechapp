"""Staff roles for the CMS, highest first. One place decides who can see, change and create what.

    Super admin  ─ Django admin only (createsuperuser / Django admin). Creates Admins and below.
      └ Admin    ─ Everything in the CMS. Creates Admins, Content admins, Content viewers.
          ├ Content admin  ─ Creates, edits, deletes content; moderates comments.
          └ Content viewer ─ Read-only: dashboard and content.
"""

SUPER_ADMIN = "super_admin"
ADMIN = "admin"
CONTENT_ADMIN = "content_admin"
CONTENT_VIEWER = "content_viewer"

ROLES = [
    (SUPER_ADMIN, "Super admin"),
    (ADMIN, "Admin"),
    (CONTENT_ADMIN, "Content admin"),
    (CONTENT_VIEWER, "Content viewer"),
]
LABEL = dict(ROLES)
RANK = {SUPER_ADMIN: 4, ADMIN: 3, CONTENT_ADMIN: 2, CONTENT_VIEWER: 1}

# Which roles each role may create, edit, reset or turn off. Nobody manages Super admins from the CMS.
CAN_MANAGE = {
    SUPER_ADMIN: [ADMIN, CONTENT_ADMIN, CONTENT_VIEWER],
    ADMIN: [ADMIN, CONTENT_ADMIN, CONTENT_VIEWER],
}

# CMS areas: (lowest role that can see it, lowest role that can change it).
AREAS = {
    "dashboard": (CONTENT_VIEWER, None),
    "content": (CONTENT_VIEWER, CONTENT_ADMIN),    # courses, reels, activities, videos, notes, notifications
    "comments": (CONTENT_VIEWER, CONTENT_ADMIN),   # read / hide / delete
    "learners": (ADMIN, ADMIN),                    # personal data: phones, activity
    "settings": (ADMIN, ADMIN),                    # flags, languages, SMS provider, login activity
    "team": (ADMIN, ADMIN),                        # staff accounts
}


def rank(user) -> int:
    if not (user and user.is_authenticated and user.is_active):
        return 0
    return RANK.get(getattr(user, "role", ""), 0)


def can(user, area: str, write: bool = False) -> bool:
    read_min, write_min = AREAS[area]
    need = write_min if write else read_min
    return need is not None and rank(user) >= RANK[need]


def can_manage(actor, target_role: str, target=None) -> bool:
    """Create or change someone with `target_role`. Never yourself, never a role you can't manage."""
    if target is not None and target.pk == actor.pk:
        return False
    if target is not None and target.role not in CAN_MANAGE.get(actor.role, []):
        return False
    return target_role in CAN_MANAGE.get(actor.role, [])


def permissions(user) -> dict:
    return {
        "areas": {a: {"read": can(user, a), "write": can(user, a, True)} for a in AREAS},
        "can_create": CAN_MANAGE.get(getattr(user, "role", ""), []),
    }
