from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import DepartmentPermission


def feature_levels(user):
    """{feature name: highest level} across the user's enabled departments, cached per request."""
    if not hasattr(user, "_feature_levels"):
        levels = {}
        rows = DepartmentPermission.objects.filter(
            department__in=user.departments.filter(disabled=False, deleted=False)
        ).values_list("feature__name", "level")
        for name, level in rows:
            levels[name] = max(level, levels.get(name, 0))
        user._feature_levels = levels
    return user._feature_levels


def can(user, feature, level=1):
    return user.is_superuser or feature_levels(user).get(feature, 0) >= level


class HasFeature(BasePermission):
    """
    Views declare `feature` (needed to read) and optionally `write_feature` or
    `action_features = {"action": ("Feature", level)}`. No `feature` = any signed-in employee
    may read, and only superusers may write unless `open_write = True`.
    """

    message = "Your department does not have access to this section."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated) or getattr(user, "is_deleted", False):
            return False
        if user.is_superuser:
            return True
        override = getattr(view, "action_features", {}).get(getattr(view, "action", None))
        if override:
            names, level = override
            names = [names] if isinstance(names, str) else names
            return any(can(user, n, level) for n in names)
        feature = getattr(view, "feature", None)
        if request.method in SAFE_METHODS:
            return feature is None or can(user, feature, 1)
        write = getattr(view, "write_feature", feature)
        if write is None:
            return getattr(view, "open_write", False)
        return can(user, write, 2)
