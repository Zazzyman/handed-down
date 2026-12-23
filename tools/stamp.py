"""Run after changing the app: python tools/stamp.py

Writes the list of files and a fresh version into sw.js. Phones that already have the
app only notice an update when sw.js changes, so skipping this means they keep the old one.
With --check it changes nothing and fails if the stamp is out of date.
"""
import hashlib
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ["index.html", "manifest.webmanifest"] + sorted(
    p.relative_to(ROOT).as_posix() for d in ("css", "js", "icons") for p in (ROOT / d).glob("*") if p.is_file())


def main():
    sw = ROOT / "sw.js"
    old = sw.read_text(encoding="utf-8")
    body = re.sub(r"const (VERSION|FILES) = .*;\n", "", old)
    digest = hashlib.sha256(body.encode())
    for f in FILES:
        data = (ROOT / f).read_bytes()
        if not f.endswith(".png"):
            data = data.replace(b"\r\n", b"\n")
        digest.update(f.encode() + b"\0" + data)
    version = digest.hexdigest()[:12]
    new = re.sub(r"const VERSION = .*;", f"const VERSION = '{version}';", old)
    new = re.sub(r"const FILES = .*;", lambda _: "const FILES = " + json.dumps(FILES).replace('"', "'") + ";", new)
    if "--check" in sys.argv:
        print("stamp is up to date" if new == old else "sw.js is out of date: run python tools/stamp.py")
        return 0 if new == old else 1
    sw.write_text(new, encoding="utf-8", newline="\n")
    print(f"version {version}, {len(FILES)} files")
    return 0


sys.exit(main())
