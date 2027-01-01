from django.db.models.signals import post_delete
from django.dispatch import receiver

from .models import Document


@receiver(post_delete, sender=Document)
def delete_document_files(sender, instance, **kwargs):
    for file in (instance.file, instance.back_file):
        if file:
            file.delete(save=False)
