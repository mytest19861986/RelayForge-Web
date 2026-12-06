import os
from pathlib import Path
from urllib.parse import urlsplit

from django.http import FileResponse, Http404
from django.views.decorators.http import require_safe

ASSETS = Path(__file__).parent / "static" / "relayforge_ui"
FILES = {
    "index.html": "text/html; charset=utf-8",
    "studio.css": "text/css; charset=utf-8",
    "studio.js": "text/javascript; charset=utf-8",
    "views.js": "text/javascript; charset=utf-8",
    "components.js": "text/javascript; charset=utf-8",
    "operator.js": "text/javascript; charset=utf-8",
    "Vazirmatn-Regular.woff2": "font/woff2",
    "Vazirmatn-Bold.woff2": "font/woff2",
    "Vazirmatn-OFL.txt": "text/plain; charset=utf-8",
}


@require_safe
def shell(request, view=None):
    response = asset(request, "index.html")
    endpoint = os.environ.get("RF_S3_PUBLIC_UPLOAD_URL") or os.environ.get("RF_S3_ENDPOINT_URL")
    origin = ""
    if endpoint:
        parsed = urlsplit(endpoint)
        if (
            parsed.scheme == "https"
            and parsed.hostname
            and not parsed.username
            and not parsed.password
        ):
            origin = f" https://{parsed.netloc}"
    response["Content-Security-Policy"] = (
        "default-src 'self'; frame-ancestors 'none'; object-src 'none'; "
        f"base-uri 'none'; img-src 'self' data: blob:; connect-src 'self'{origin}"
    )
    return response


@require_safe
def asset(request, filename):
    if filename not in FILES:
        raise Http404
    return FileResponse(
        (ASSETS / filename).open("rb"), content_type=FILES[filename]
    )
