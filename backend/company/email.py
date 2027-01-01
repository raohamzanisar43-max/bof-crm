from email.utils import formataddr

from django.conf import settings
from django.core.mail.backends.smtp import EmailBackend

from .services import get_setting


class CrmEmailBackend(EmailBackend):
    """Uses the mail server of Config > Company > SMTP. While its host is empty, the EMAIL_* values of .env are used."""

    def __init__(self, *args, **kwargs):
        self.sender = ""
        host = str(get_setting("smtp_host") or "").strip()
        if host:
            encryption, password = str(get_setting("smtp_encryption")).lower(), get_setting("smtp_password")
            kwargs.update(
                host=host, port=int(get_setting("smtp_port")), username=get_setting("smtp_email") if password else "", password=password or "",
                use_tls=encryption == "tls", use_ssl=encryption == "ssl", timeout=15)
            if get_setting("smtp_email"):
                self.sender = formataddr((get_setting("smtp_name") or get_setting("company_name"), get_setting("smtp_email")))
        super().__init__(*args, **kwargs)

    def send_messages(self, messages):
        for message in messages or []:
            if self.sender and message.from_email == settings.DEFAULT_FROM_EMAIL:
                message.from_email = self.sender
        return super().send_messages(messages)
