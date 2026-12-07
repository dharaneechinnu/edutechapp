"""Staff roles for the CMS, highest first. One place decides who can see, change and create what.

    Super admin  ─ Django admin only (createsuperuser / Django admin). Creates Admins and below.
      └ Admin    ─ Everything in the CMS. Creates Admins, Content admins, Content viewers.
          ├ Content admin  ─ Creates, edits, deletes content; moderates comments.
          └ Content viewer ─ Read-only: dashboard and content.

The role sets each area's starting access. Admins can then give a Content admin or Content viewer
more or less, area by area: No access, View, or Admin (see and change). See access_of().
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

# CMS areas: (lowest role that can see it, lowest role that can change it). These are each role's defaults.
AREAS = {
    "dashboard": (CONTENT_VIEWER, None),
    "content": (CONTENT_VIEWER, CONTENT_ADMIN),    # courses, reels, activities, videos, notes, notifications
    "comments": (CONTENT_VIEWER, CONTENT_ADMIN),   # read / hide / delete
    "learners": (ADMIN, ADMIN),                    # personal data: phones, activity
    "settings": (ADMIN, ADMIN),                    # flags, languages, SMS provider, login activity
    "team": (ADMIN, ADMIN),                        # staff accounts
}

# Per-person access, set on the Team page. Admins and Super admins always have everything;
# for other roles each area is "none", "view" or "admin" (see and change).
NONE, VIEW, FULL = "none", "view", "admin"
LEVELS = [NONE, VIEW, FULL]
FIXED_ROLES = {SUPER_ADMIN, ADMIN}
# The most a non-Admin can be given: the dashboard is read-only for everyone, and managing
# people stays with Admins (CAN_MANAGE), so Team is at most "view".
MAX_LEVEL = {"dashboard": VIEW, "team": VIEW}
AREA_INFO = [
    {"key": "dashboard", "label": "Dashboard", "desc": "Numbers and charts"},
    {"key": "content", "label": "Content", "desc": "Courses, reels, activities, certificates, videos, notes, cohorts, messages, AI mentor"},
    {"key": "comments", "label": "Comments", "desc": "Read, hide and delete learner comments"},
    {"key": "learners", "label": "Learners", "desc": "Names, phone numbers and progress"},
    {"key": "settings", "label": "Settings", "desc": "Feature flags, languages, login and SMS"},
    {"key": "team", "label": "Team", "desc": "Staff accounts. Only Admins add or change people"},
]


def rank(user) -> int:
    if not (user and user.is_authenticated and user.is_active):
        return 0
    return RANK.get(getattr(user, "role", ""), 0)


def role_default(role: str, area: str) -> str:
    read_min, write_min = AREAS[area]
    r = RANK.get(role, 0)
    if write_min is not None and r >= RANK[write_min]:
        return FULL
    return VIEW if r >= RANK[read_min] else NONE


def clamp(area: str, level: str) -> str:
    top = MAX_LEVEL.get(area, FULL)
    return level if LEVELS.index(level) <= LEVELS.index(top) else top


def access_of(role: str, custom: dict | None = None) -> dict:
    """Each area's level for this role, with the person's own changes on top."""
    out = {a: role_default(role, a) for a in AREAS}
    if role in FIXED_ROLES:
        return out
    for a, lvl in (custom or {}).items():
        if a in AREAS and lvl in LEVELS:
            out[a] = clamp(a, lvl)
    return out


def clean_access(role: str, custom: dict) -> dict:
    """What to store: only the areas that differ from the role's defaults (nothing for Admins)."""
    if role in FIXED_ROLES:
        return {}
    full = access_of(role, custom)
    return {a: lvl for a, lvl in full.items() if lvl != role_default(role, a)}


def can(user, area: str, write: bool = False) -> bool:
    if rank(user) == 0:
        return False
    lvl = access_of(user.role, getattr(user, "access", None))[area]
    return lvl == FULL if write else lvl != NONE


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
        "access": access_of(getattr(user, "role", ""), getattr(user, "access", None)),
        "can_create": CAN_MANAGE.get(getattr(user, "role", ""), []),
    }
