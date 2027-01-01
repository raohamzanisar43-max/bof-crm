from django.db.models.signals import m2m_changed
from django.dispatch import receiver

from .models import User


@receiver(m2m_changed, sender=User.departments.through)
def forget_cached_permissions(sender, instance, **kwargs):
    if hasattr(instance, "_feature_levels"):
        del instance._feature_levels
