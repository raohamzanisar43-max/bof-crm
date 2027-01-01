from django.db.models.signals import post_save
from django.dispatch import receiver

from clients.models import Reminder
from tasks.models import Task

from .models import Notification


@receiver(post_save, sender=Task)
def notify_assigned_task(sender, instance, created, **kwargs):
    if created and instance.assigned_to_id:
        Notification.objects.create(user_id=instance.assigned_to_id, kind="task", task=instance, text=f"New task #{instance.pk}: {instance.topic}")


@receiver(post_save, sender=Reminder)
def notify_reminder(sender, instance, created, **kwargs):
    if created and instance.remind_to_id != instance.created_by_id:
        Notification.objects.create(user_id=instance.remind_to_id, kind="reminder", reminder=instance, text=f"New reminder for {instance.client.name}")
