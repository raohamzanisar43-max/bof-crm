from django.test import TestCase
from rest_framework.exceptions import ValidationError

from company import services


class SettingsTests(TestCase):
    def test_secrets_are_masked_and_survive_a_round_trip(self):
        services.save_settings({"smtp_password": "secret"})
        self.assertEqual(services.all_settings()["smtp_password"], "********")
        services.save_settings({"smtp_password": "********"})
        self.assertEqual(services.get_setting("smtp_password"), "secret")

    def test_rejects_unknown_keys_and_bad_numbers(self):
        for data in ({"nope": 1}, {"max_attempts": "abc"}, {"max_attempts": -1}):
            with self.assertRaises(ValidationError):
                services.save_settings(data)
