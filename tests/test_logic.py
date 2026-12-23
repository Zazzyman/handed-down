"""Scaling math, step matching, times and pasted recipes. Run: python tests/test_logic.py"""
import sys

from phone import Phone, Server

sys.stdout.reconfigure(encoding="utf-8")
server = Server()
phone = Phone("logic")
try:
    phone.open(server.url + "tests/logic.html")
    try:
        phone.wait("window.result", 15)
    except AssertionError:
        print("did not finish:", *phone.errors, sep="\n")
        sys.exit(1)
    r = phone.js("window.result")
    print(phone.js("document.getElementById('out').textContent"))
    sys.exit(1 if r["fails"] else 0)
finally:
    phone.quit()
    server.stop()
