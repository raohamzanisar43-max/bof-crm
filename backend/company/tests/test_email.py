from unittest.mock import patch

from django.core.mail import EmailMessage, get_connection
from django.test import TestCase, override_settings

from company.services import save_settings

BACKEND = "company.email.CrmEmailBackend"


@override_settings(EMAIL_HOST="env.example.com", DEFAULT_FROM_EMAIL="env@example.com")
class SmtpSettingsTests(TestCase):
    def test_the_config_page_decides_how_mail_is_sent(self):
        self.assertEqual(get_connection(BACKEND).host, "env.example.com")
        save_settings({"smtp_host": "mail.example.com", "smtp_port": 465, "smtp_encryption": "ssl", "smtp_email": "crm@bank.example", "smtp_password": "p", "smtp_name": "Bank, Ltd"})
        connection = get_connection(BACKEND)
        self.assertEqual((connection.host, connection.port, connection.username, connection.use_ssl, connection.use_tls), ("mail.example.com", 465, "crm@bank.example", True, False))
        message = EmailMessage("S", "B", "env@example.com", ["a@example.com"])
        with patch("django.core.mail.backends.smtp.EmailBackend.send_messages", return_value=1):
            connection.send_messages([message])
        self.assertEqual(message.from_email, '"Bank, Ltd" <crm@bank.example>')
