from django.core.management.base import BaseCommand

from trading.services import snapshot_equity


class Command(BaseCommand):
    help = "Store today's balance and equity of every trading account. Run it hourly."

    def handle(self, *args, **options):
        count = snapshot_equity()
        if options["verbosity"]:
            self.stdout.write(f"Stored the equity of {count} accounts.")
