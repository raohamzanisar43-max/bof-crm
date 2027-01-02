from ipaddress import ip_address

from django.conf import settings


class ClientIPMiddleware:
    """
    Behind a proxy, REMOTE_ADDR is the proxy, so every visitor would share one sign-in limit. CLIENT_IP_HEADER names the
    header in which the proxy puts the real address. Set it only when the proxy overwrites that header and nothing else
    can reach the app, otherwise a visitor can choose their own address.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if settings.CLIENT_IP_HEADER:
            value = request.headers.get(settings.CLIENT_IP_HEADER, "").split(",")[-1].strip()
            try:
                request.META["REMOTE_ADDR"] = str(ip_address(value))
            except ValueError:
                pass
        return self.get_response(request)
