from datetime import timedelta

from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from clients.models import Application, Client, Document
from clients.services import auto_verify, log, send_email, visible_clients

from .models import Task, TaskReassignment

# Topic -> the permission that guards it in the department screen
TOPIC_FEATURE = {
    "Deposit": "Deposits", "Withdrawal": "Withdrawals", "Transfer": "Transfer", "Application": "Application",
    "New Account": "New Account", "Leverage": "Leverage", "Documents": "Document", "Credit": "Credit", "Payment": "Payment",
    "PAMM Link Request": "Link to PAMM Trader", "PAMM Unlink Request": "UnLink From PAMM Trader", "Change Info": "Edit Client Email",
}
SILENT_FEATURE = {"Deposit": "Silent Deposits", "Withdrawal": "Silent Withdrawals", "Transfer": "Silent Transfers"}
CHANGE_INFO_FIELDS = {"email", "phone", "second_phone", "address", "zipcode", "first_name", "middle_name", "last_name"}


def visible_tasks(user):
    from accounts.permissions import can

    queryset = Task.objects.filter(client__in=visible_clients(user))
    if user.is_superuser:
        return queryset
    return queryset.filter(topic__in=[t for t, f in TOPIC_FEATURE.items() if can(user, f, 1)])


def create_task(client, topic, user, **fields):
    from company.services import get_setting

    limit = client.max_allowed_tasks or int(get_setting("max_allowed_pending_tasks"))
    if client.tasks.filter(topic=topic, status__in=Task.OPEN).count() >= limit:
        raise ValidationError(f"This client already has {limit} pending {topic} tasks.")
    fields.setdefault("title", topic)
    task = Task.objects.create(client=client, topic=topic, created_by=user, **fields)
    log(client, user, f"{topic} task created (#{task.pk})", task)
    recipients = [x.strip() for x in str(get_setting("ops_issues_email")).split(",") if x.strip()]
    if recipients and topic in get_setting("ops_tasks_notifications"):  # Config > Notifications > OPS Tasks
        text = f"Task #{task.pk}: {topic} for client {client.pk}"
        transaction.on_commit(lambda: send_mail(f"New {topic} task", text, None, recipients, fail_silently=True))
    return task


def create_document_task(document, user):
    document.task = create_task(document.client, Task.Topic.DOCUMENTS, user, title=document.title or document.type.name)
    document.save(update_fields=["task"])
    log(document.client, user, "Document uploaded", document.task)
    return document.task


@transaction.atomic
def create_application_task(application, user):
    if application.task and application.task.is_open:
        raise ValidationError("This application is already waiting for approval.")
    if not (application.personal and application.funding and application.experience):
        raise ValidationError("Complete all three sections first.")
    application.task = create_task(application.client, Task.Topic.APPLICATION, user, title="Online Application")
    application.status, application.submitted_at = Application.Status.SUBMITTED, timezone.now()
    application.save()


@transaction.atomic
def set_status(task_id, status, user, reason="", silent=False):
    """Approve, decline or remove. The row lock makes sure a task can only be settled once."""
    task = Task.objects.select_for_update().get(pk=task_id)
    if status not in Task.Status.values:
        raise ValidationError({"status": "Unknown status."})
    if not task.is_open:
        raise ValidationError("This task is already closed.")
    if status == Task.Status.NOT_APPROVED and not reason and not silent:
        raise ValidationError({"reason": "Give a reason, it is sent to the client."})
    if status not in Task.OPEN:
        _settle(task, status == Task.Status.APPROVED, user)
        task.processed_by, task.processed_at = user, timezone.now()
    task.status, task.reason, task.silent = status, reason, silent
    task.save()
    log(task.client, user, f"Task status updated to '{status}'", task)
    if not silent and status in (Task.Status.APPROVED, Task.Status.NOT_APPROVED):
        result = "approved" if status == Task.Status.APPROVED else "declined"
        body = f"Hello {task.client.first_name},\n\nYour {task.topic} request #{task.pk} was {result}.\n{reason}".strip()
        client = task.client
        transaction.on_commit(lambda: send_email(client, user, f"{task.topic} request {result}", body))
    return task


def _settle(task, approved, user):
    topic, client = task.topic, task.client
    if topic in (Task.Topic.DEPOSIT, Task.Topic.WITHDRAWAL, Task.Topic.TRANSFER, Task.Topic.CREDIT):
        from funding.services import settle

        if hasattr(task, "transaction"):
            settle(task.transaction, approved, user)
        elif approved:
            raise ValidationError("This task has no transaction attached.")
    elif topic == Task.Topic.DOCUMENTS and hasattr(task, "document"):
        task.document.status = Document.Status.APPROVED if approved else Document.Status.REJECTED
        task.document.save(update_fields=["status"])
        if approved:
            auto_verify(client, user)
    elif topic == Task.Topic.APPLICATION and hasattr(task, "application"):
        task.application.status = Application.Status.APPROVED if approved else Application.Status.REJECTED
        task.application.save(update_fields=["status"])
        if approved:
            auto_verify(client, user)
    elif topic == Task.Topic.PAYMENT and hasattr(task, "payment_method"):
        task.payment_method.status = "Approved" if approved else "Rejected"
        task.payment_method.save(update_fields=["status"])
    elif approved and topic == Task.Topic.NEW_ACCOUNT:
        from trading.models import AccountType
        from trading.services import open_account

        account_type = AccountType.objects.filter(pk=task.payload.get("account_type"), enabled=True).first()
        if account_type is None:
            raise ValidationError("The requested account type no longer exists.")
        task.account = open_account(client, account_type, user, leverage=task.payload.get("leverage"))
    elif approved and topic == Task.Topic.LEVERAGE:
        from trading.services import change_leverage

        if task.account is None:
            raise ValidationError("This task has no trading account.")
        change_leverage(task.account, task.payload.get("leverage"), user)
    elif approved and topic in (Task.Topic.PAMM_LINK, Task.Topic.PAMM_UNLINK):
        from pamm.services import link, unlink
        from trading.models import TradingAccount

        investor = TradingAccount.objects.get(pk=task.payload.get("investor_account"))
        if topic == Task.Topic.PAMM_LINK:
            link(TradingAccount.objects.get(pk=task.payload.get("trader_account")), investor, user)
        else:
            unlink(investor, user)
    elif approved and topic == Task.Topic.CHANGE_INFO:
        field, value = task.payload.get("field"), task.payload.get("new")
        if field not in CHANGE_INFO_FIELDS:
            raise ValidationError("This field cannot be changed by request.")
        if field == "email" and Client.objects.filter(email__iexact=value).exclude(pk=client.pk).exists():
            raise ValidationError("This email is already used by another client.")
        setattr(client, field, value)
        client.save(update_fields=[field])


@transaction.atomic
def reassign(task, user, to_user):
    if not task.is_open:
        raise ValidationError("This task is already closed.")
    TaskReassignment.objects.create(task=task, from_user=task.assigned_to, to_user=to_user)
    task.assigned_to, task.status = to_user, Task.Status.REASSIGNED
    task.save(update_fields=["assigned_to", "status"])
    log(task.client, user, f"Task assigned to {to_user.name}", task)
    return task


def dashboard_overview(user):
    tasks, now = visible_tasks(user), timezone.now()
    moves = TaskReassignment.objects.filter(created_at__date=now.date())
    return {
        **tasks.aggregate(
            opened=Count("id", filter=Q(status__in=Task.OPEN)),
            closed_today=Count("id", filter=Q(processed_at__date=now.date())),
            remaining_before=Count("id", filter=Q(status__in=Task.OPEN, created_at__date__lt=now.date())),
            over_one_day=Count("id", filter=Q(status__in=Task.OPEN, created_at__lt=now - timedelta(days=1))),
        ),
        "reassigned_to_others": moves.filter(from_user=user).count(),
        "reassigned_from_others": moves.filter(to_user=user).count(),
    }
