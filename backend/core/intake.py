"""Constrain on-device extraction to identifiers and checks in the original request."""
from functools import lru_cache
import json
import re
import subprocess

from .config import BACKEND_ROOT
from .policy import setup

CHECKS = ("customs release", "terminal release", "collection reference", "truck ETA", "plant slot",
          "paperwork", "physical count")


@lru_cache(maxsize=8)
def extract(text):
    refs = set(re.findall(r"\b[A-Z]{4}\d{7}\b", text))
    if len(refs) != 1:
        return None
    ref = refs.pop()
    found = [c for c in CHECKS if c.lower().split()[0] in text.lower()]
    binary = BACKEND_ROOT / "data" / "walter-intake"
    if binary.is_file():
        try:
            output = subprocess.run([str(binary)], input=text, capture_output=True, timeout=14,
                                    check=True, text=True)
            result = json.loads(output.stdout)
            if (isinstance(result, dict) and result.get("reference") == ref
                    and isinstance(result.get("checks"), list)):
                checks = [c for c in found if c in result["checks"]]
                if checks:
                    return dict(reference=ref, checks=checks, engine="Apple Foundation Models")
        except (OSError, ValueError, subprocess.SubprocessError):
            pass
    return dict(reference=ref, checks=found, engine="Local rules")


def request_context():
    request = setup().receiving_request
    if not request:
        return None
    reading = extract(request["text"])
    if not reading:
        return None
    return {**reading, **{k: request[k] for k in ("author", "role", "source", "text")}}
