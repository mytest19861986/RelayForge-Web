"""Check the checked-in deploy bundle and emit a runtime CycloneDX SBOM."""

import json
import re
import subprocess
from importlib import metadata
from pathlib import Path

DEV = {
    "pip",
    "pytest",
    "ruff",
    "import-linter",
    "grimp",
    "pluggy",
    "iniconfig",
    "packaging",
    "rich",
    "click",
    "markdown-it-py",
    "mdurl",
    "pygments",
    "setuptools",
    "wheel",
}
FALLBACK = {"relayforge": "NOASSERTION", "django-ninja": "MIT", "sqlparse": "BSD-3-Clause"}
# Architecture ADR-002 locks psycopg; SEC-13 permits its dynamically imported LGPL runtime.
ARCHITECTURE_LINKING_LICENSES = {"psycopg": "LGPL-3.0-only", "psycopg-binary": "LGPL-3.0-only"}
PERMISSIVE = {
    "MIT",
    "MIT-0",
    "MIT-CMU",
    "BSD-2-Clause",
    "BSD-3-Clause",
    "BSD 2 Clause License",
    "BSD 3 Clause License",
    "Apache-2.0",
    "PSF-2.0",
    "ISC",
    "MPL-2.0",
    "CMU",
    "HPND",
    "PostgreSQL",
}


def allowed_license(name, expression):
    if name in ARCHITECTURE_LINKING_LICENSES:
        return expression == ARCHITECTURE_LINKING_LICENSES[name]
    terms = re.split(r"\s+(?:AND|OR)\s+", expression.replace("(", "").replace(")", ""))
    return all(term.strip() in PERMISSIVE for term in terms)


PRIVATE = re.compile(rb"-----BEGIN (?:RSA |OPENSSH |EC |DSA |ENCRYPTED )?PRIVATE KEY-----")
TOKEN = re.compile(rb"\b\d{8,12}:[A-Za-z0-9_-]{32,}\b|\bsk-(?:proj-)?[A-Za-z0-9_-]{40,}\b")


def main():
    paths = [
        Path(name.decode())
        for name in subprocess.check_output(["git", "ls-files", "-z"]).split(b"\0")
        if name
    ]
    assert sum(path.stat().st_size for path in paths) < 15_000_000
    # Zero-bloat images: exactly the two production Dockerfiles (app +
    # media-worker, the only images referenced by deploy/docker-compose.prod.yml
    # and built by scripts/gates/docker_production_smoke.sh) plus the offline
    # verification-suite harness introduced by T-005 (deploy/Dockerfile.verify
    # via deploy/docker-compose.verify.yml) which never ships to production.
    dockerfiles = {path.name for path in paths if path.name.startswith("Dockerfile")}
    assert dockerfiles == {
        "Dockerfile.app",
        "Dockerfile.media-worker",
        "Dockerfile.verify",
    }, dockerfiles
    for path in paths:
        assert not set(path.parts) & {"node_modules", ".venv", "tmp"}
        assert path.suffix != ".rfbak"
        data = path.read_bytes()
        assert not PRIVATE.search(data) and not TOKEN.search(data), str(path)
    compose = Path("deploy/docker-compose.prod.yml").read_text()
    assert not re.search(r"^\s*privileged\s*:\s*true", compose, re.M)
    media = compose.split("  media-worker:", 1)[1].split("  migrate-job:", 1)[0]
    for state in (
        'network_mode: "none"',
        'cpus: "1.5"',
        'mem_limit: "1024m"',
        "pids_limit: 64",
        "read_only: true",
        'cap_drop: ["ALL"]',
    ):
        assert state in media
    assert re.search(r"^  data_net:\n    internal: true$", compose, re.M)
    assert not re.search(r"\b(5432|6432):(5432|6432)\b", compose)
    components = {}
    for dist in metadata.distributions():
        name = dist.metadata["Name"].lower()
        if name in DEV:
            continue
        license_name = (
            dist.metadata.get("License-Expression")
            or dist.metadata.get("License")
            or FALLBACK.get(name, "")
        )
        if name != "relayforge":
            assert allowed_license(name, license_name), (name, license_name)
        components[name] = {
            "type": "library",
            "name": name,
            "version": dist.version,
            "licenses": [{"license": {"name": license_name}}],
            "purl": f"pkg:pypi/{name}@{dist.version}",
        }
    Path("tmp").mkdir(exist_ok=True)
    Path("tmp/sbom-cyclonedx.json").write_text(
        json.dumps(
            {
                "bomFormat": "CycloneDX",
                "specVersion": "1.5",
                "version": 1,
                "components": [components[name] for name in sorted(components)],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
