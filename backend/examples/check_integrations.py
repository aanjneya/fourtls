"""Non-dispatching preflight. Defaults to local configuration checks only."""
from __future__ import annotations

import argparse
from hashlib import sha256
from pathlib import Path
import smtplib
from urllib.error import HTTPError

from ..core import mail
from ..core.config import get_settings


def compare_manifest(root: Path, files: list[dict]) -> dict:
    remote = {f["path"]: f["sha256"] for f in files}
    if not remote or len(remote) != len(files):
        raise ValueError("Empty or ambiguous portal listing")
    local = {path.relative_to(root).as_posix(): sha256(path.read_bytes()).hexdigest()
             for path in root.rglob("*") if path.is_file() and not path.name.startswith(".")}
    return dict(portal=len(remote), local=len(local), added=len(remote.keys() - local.keys()),
                changed=sum(local[k] != remote[k] for k in local.keys() & remote.keys()),
                only_local=len(local.keys() - remote.keys()))


def _portal(settings):
    from ..agents.watcher import Watcher
    from ..core.coordinator import Coordinator
    if not settings.portal_base_url.startswith("https://"):
        raise ValueError("Use the HTTPS portal")
    return compare_manifest(settings.data_root, Watcher(Coordinator()).list_portal())


def _smtp(settings):
    tls = mail._tls()
    if settings.smtp_security == "ssl":
        client = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, context=tls, timeout=15)
    else:
        client = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15)
    with client:
        if settings.smtp_security != "ssl":
            client.starttls(context=tls)
        client.login(settings.mail_address, settings.mail_password)
    return "authenticated, no message sent"


def _imap(settings):
    with mail._connection() as box:
        if box.select("INBOX", readonly=True)[0] != "OK":
            raise mail.MailError("Mailbox unavailable")
    return "read-only inbox opened, no messages fetched"


def main(args=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--connect", nargs="+", choices=("portal", "smtp", "imap"),
                        help="Check listed services only. Requires MOCK_MODE=false.")
    selected = parser.parse_args(args).connect or []
    settings = get_settings()
    ready = {"portal": bool(settings.portal_api_token), "smtp": mail.is_configured(),
             "imap": mail.is_configured(), "openai": bool(settings.openai_api_key),
             "directory": bool(settings.supplier_catalog_url),
             "langfuse": bool(settings.langfuse_public_key and settings.langfuse_secret_key)}
    print(f"MOCK_MODE={settings.mock_mode} CHASER_SEND={settings.chaser_send}")
    failed = False
    for name, configured in ready.items():
        print(name, "configured" if configured else "missing")
        if name not in selected:
            continue
        if settings.mock_mode or not configured:
            print(name, "skipped, check mode and configuration")
            failed = True
            continue
        try:
            print(name, {"portal": _portal, "smtp": _smtp, "imap": _imap}[name](settings))
        except Exception as exc:
            # Provider exceptions can contain private account or request information.
            print(name, "failed", f"HTTP {exc.code}" if isinstance(exc, HTTPError) else type(exc).__name__)
            failed = True
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
