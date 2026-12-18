"""One private EN control via Wrangler. No CLI output, claim link or credential is logged."""
import argparse
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import tempfile
import time

SOURCE = Path(__file__).resolve().parent
NAME = "hocg-006b-decklog-check"
ORIGIN = "http://127.0.0.1:8787"


def check_version(host, version):
    # A new subdomain can take a moment to resolve. No credentials on readiness checks.
    for delay in (4, 8, 16):
        time.sleep(delay)
        conn = http.client.HTTPSConnection(host, timeout=8)
        try:
            conn.request("GET", "/check", headers={"Origin": ORIGIN})
            response = conn.getresponse()
            print("Control previo HTTP", response.status)
            if response.status == 405 and response.getheader("X-Pilot-Version") == version:
                return
        except OSError:
            print("Ruta temporal aún sin respuesta")
        finally:
            conn.close()
    raise SystemExit("No se pudo comprobar la versión, prueba EN cancelada")


def check_removed(host):
    # Only a GET with no credentials. Never re-run a source query on teardown.
    for delay in (2, 5, 10):
        time.sleep(delay)
        conn = http.client.HTTPSConnection(host, timeout=8)
        try:
            conn.request("GET", "/check", headers={"Origin": ORIGIN})
            response = conn.getresponse()
            print("Retirada HTTP", response.status)
            if response.status in (404, 410, 530) and not response.getheader("X-Pilot-Version"):
                return True
        except OSError:
            print("No se pudo verificar la ruta")
        finally:
            conn.close()
    return False


def cli_error(output):
    # Report only known failure categories and numeric diagnostics.
    for marker in ("proof-of-work", "Failed to create a temporary preview account",
                   "authentication", "Unknown argument", "workers.dev subdomain",
                   "fetch failed", "Configuration", "secret"):
        if marker.lower() in output.lower():
            print("Etapa o indicio de Wrangler", marker)
    print("Códigos", re.findall(r"(?:code: |status: |\()([0-9]{3,7})\b", output)[:5])


def run(wrangler, private, live):
    for name in ["worker.mjs", "source.mjs", "validation.mjs", "normalize.mjs"]:
        shutil.copyfile(SOURCE / name, private / name)
    config = (SOURCE / "wrangler.toml").read_text()
    (private / "wrangler.toml").write_text(config.replace("workers_dev = false", "workers_dev = true"))
    sink = private / "wrangler.log"
    sink.symlink_to(os.devnull)
    env = {
        "PATH": os.environ["PATH"], "HOME": str(private), "XDG_CONFIG_HOME": str(private / "cfg"),
        "CI": "true", "WRANGLER_LOG_PATH": str(sink), "WRANGLER_SEND_METRICS": "false",
        "WRANGLER_HIDE_BANNER": "true",
    }

    def cli(*args):
        result = subprocess.run([wrangler, *args], cwd=private, env=env, stdin=subprocess.DEVNULL,
                                capture_output=True, text=True, timeout=120)
        output = re.sub(r"\x1b\[[0-9;]*m", "", result.stdout + result.stderr)
        if result.returncode:
            cli_error(output)
            raise SystemExit("Wrangler falló en " + args[0])
        return output

    if cli("--version").strip() != "4.176.0":
        raise SystemExit("Usar Wrangler 4.176.0")
    start = time.time()
    token = secrets.token_hex(32)
    (private / "bindings.json").write_text(json.dumps({
        "PILOT_TOKEN": token, "PILOT_UNTIL": str(int((start + 300) * 1000)),
    }))
    args = ["deploy", "--secrets-file", "bindings.json"]
    cli(*args, "--dry-run")
    print("Wrangler 4.176.0 · dry-run OK")
    if not live:
        return
    host = None
    try:
        output = cli(*args, "--temporary")
        route = re.search(r"https://(" + NAME + r"\.[a-z0-9-]+\.workers\.dev)\b", output)
        version = re.search(r"Version ID:\s*([0-9a-f-]{36})\b", output, re.I)
        if route:
            host = route.group(1)
        if not host or not version:
            raise SystemExit("No se pudo verificar la ruta o versión del piloto")
        print("Versión temporal", version.group(1))
        check_version(host, version.group(1))
        subprocess.run(["node", str(SOURCE / "smoke.mjs")], check=True, timeout=90, env={
            **env, "PILOT_TARGET": "https://" + host, "PILOT_TOKEN": token,
            "PILOT_VERSION": version.group(1),
        })
    finally:
        # Use only this run's cached, unexpired temporary account.
        cached = list(private.rglob("wrangler-temporary-account.toml"))
        if cached and time.time() - start < 600:
            removed = cli("delete", "--temporary", "--name", NAME, "--force")
            if "Successfully deleted" not in removed:
                raise SystemExit("Wrangler no confirmó la retirada")
            print("Wrangler confirmó la eliminación del Worker")
            if not host or not check_removed(host):
                raise SystemExit("Retirada HTTP sin confirmar")
        elif host:
            raise SystemExit("Sin configuración temporal activa para la retirada")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("wrangler", type=Path)
    parser.add_argument("--authorized-temporary-account", action="store_true")
    opts = parser.parse_args()
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="hocg-check-") as folder:
        run(opts.wrangler.absolute(), Path(folder), opts.authorized_temporary_account)
