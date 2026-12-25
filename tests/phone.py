"""A pretend phone for testing: drives an installed Chrome over its debugging port.

Uses only the Python standard library, so there is nothing to install.
Each Phone has its own browser profile, so two Phones share nothing, like two real ones.
"""
import atexit
import base64
import functools
import http.server
import json
import os
import pathlib
import secrets
import shutil
import socket
import struct
import subprocess
import tempfile
import threading
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROMES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium",
]
IPHONE_UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 "
             "(KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1")


class Server:
    """Serves the app under /handed-down/, the way GitHub Pages serves a project."""

    def __init__(self, root=ROOT, prefix="/handed-down/"):
        self.root = str(root)  # change this while it runs to put a different version at the same address
        home = self

        class Handler(http.server.SimpleHTTPRequestHandler):
            extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                              ".js": "text/javascript", ".webmanifest": "application/manifest+json"}

            def translate_path(self, path):
                if not path.startswith(prefix):
                    return os.path.join(home.root, "does-not-exist")
                self.directory = home.root
                return super().translate_path("/" + path[len(prefix):])

            def log_message(self, *a):
                pass

        class Httpd(http.server.ThreadingHTTPServer):
            request_queue_size = 128  # a page asks for many files at once

        self.httpd = Httpd(("127.0.0.1", 0), functools.partial(Handler, directory=self.root))
        self.httpd.daemon_threads = True
        self.port = self.httpd.server_address[1]
        self.url = f"http://localhost:{self.port}{prefix}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def stop(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class Socket:
    """Just enough WebSocket to talk to Chrome."""

    def __init__(self, url):
        host, path = url[5:].split("/", 1)
        name, port = host.split(":")
        self.s = socket.create_connection((name, int(port)), timeout=60)
        key = base64.b64encode(secrets.token_bytes(16)).decode()
        self.s.sendall((f"GET /{path} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                        f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        self.buf = b""
        while b"\r\n\r\n" not in self.buf:
            self.buf += self.s.recv(4096)
        self.buf = self.buf.split(b"\r\n\r\n", 1)[1]

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.s.recv(1 << 20)
            if not chunk:
                raise ConnectionError("browser closed")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send(self, text):
        data = text.encode()
        mask = secrets.token_bytes(4)
        n = len(data)
        head = b"\x81" + (bytes([0x80 | n]) if n < 126 else
                          bytes([0x80 | 126]) + struct.pack(">H", n) if n < 65536 else
                          bytes([0x80 | 127]) + struct.pack(">Q", n))
        big = int.from_bytes(data, "big") ^ int.from_bytes((mask * (n // 4 + 1))[:n], "big") if n else 0
        self.s.sendall(head + mask + big.to_bytes(n, "big"))

    def recv(self):
        parts = []
        while True:
            a, b = self._read(2)
            n = b & 0x7F
            if n == 126:
                n = struct.unpack(">H", self._read(2))[0]
            elif n == 127:
                n = struct.unpack(">Q", self._read(8))[0]
            data = self._read(n)
            op = a & 0x0F
            if op in (0, 1, 2):
                parts.append(data)
                if a & 0x80:
                    return b"".join(parts).decode("utf-8", "replace")
            elif op == 8:
                raise ConnectionError("browser closed")


class Phone:
    everyone = []

    def __init__(self, name="phone", width=390, height=844, scale=2, ios=False, profile=None):
        self.name, self.width, self.height, self.scale, self.ios = name, width, height, scale, ios
        self.own_profile = profile is None
        self.profile = profile or tempfile.mkdtemp(prefix=f"hd-{name}-")
        self.errors = []
        self.requests = []
        self.dialogs = []
        self.launch()
        Phone.everyone.append(self)

    def launch(self, tries=5):
        exe = next(p for p in CHROMES if os.path.exists(p))
        port_file = pathlib.Path(self.profile) / "DevToolsActivePort"
        port_file.unlink(missing_ok=True)
        self.proc = subprocess.Popen(
            [exe, "--headless=new", "--remote-debugging-port=0", f"--user-data-dir={self.profile}", "--no-first-run",
             "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--mute-audio", "--hide-scrollbars",
             "--disable-background-networking", "--disable-component-update", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=user-gesture-required", "about:blank"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        atexit.register(self.proc.kill)  # never leave a browser behind, even if a test falls over
        for _ in range(900):
            if port_file.exists() and port_file.read_text().count("\n"):
                break
            if self.proc.poll() is not None and tries:  # the last one hadn't quite let go of the profile
                time.sleep(2)
                return self.launch(tries - 1)
            time.sleep(0.1)
        port = port_file.read_text().split("\n")[0]
        for _ in range(50):
            pages = [t for t in json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json")) if t["type"] == "page"]
            if pages:
                break
            time.sleep(0.1)
        self.ws = Socket(pages[0]["webSocketDebuggerUrl"].replace("localhost", "127.0.0.1"))
        self.n = 0
        for domain in ("Page", "Runtime", "Network", "DOM", "Log"):
            self.send(f"{domain}.enable")
        self.send("Emulation.setDeviceMetricsOverride", width=self.width, height=self.height,
                  deviceScaleFactor=self.scale, mobile=True, screenWidth=self.width, screenHeight=self.height)
        self.send("Emulation.setTouchEmulationEnabled", enabled=True, maxTouchPoints=5)
        if self.ios:
            self.send("Emulation.setUserAgentOverride", userAgent=IPHONE_UA, platform="iPhone")

    # ---- plumbing ----
    def send(self, method, **params):
        self.n += 1
        me = self.n
        self.ws.send(json.dumps({"id": me, "method": method, "params": params}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == me:
                if "error" in msg:
                    raise RuntimeError(f"{method}: {msg['error']['message']}")
                return msg.get("result", {})
            self._event(msg)

    def _event(self, msg):
        m, p = msg.get("method"), msg.get("params", {})
        if m == "Runtime.exceptionThrown":
            d = p["exceptionDetails"]
            self.errors.append((d.get("exception") or {}).get("description") or d.get("text"))
        elif m == "Runtime.consoleAPICalled" and p["type"] == "error":
            self.errors.append("console: " + " ".join(str(a.get("value", a.get("description"))) for a in p["args"]))
        elif m == "Log.entryAdded" and p["entry"]["level"] == "error":
            self.errors.append(f"log: {p['entry']['text']} {p['entry'].get('url', '')}")
        elif m == "Network.requestWillBeSent":
            self.requests.append(p["request"]["url"])

    def js(self, expr):
        r = self.send("Runtime.evaluate", expression=expr, awaitPromise=True, returnByValue=True, userGesture=True)
        if "exceptionDetails" in r:
            d = r["exceptionDetails"]
            raise RuntimeError((d.get("exception") or {}).get("description") or d["text"])
        return r["result"].get("value")

    # ---- things a person does ----
    def open(self, url):
        self.send("Page.navigate", url=url)
        self.wait("document.readyState === 'complete'")

    def reload(self):
        self.send("Page.reload")
        time.sleep(0.3)
        self.wait("document.readyState === 'complete'")

    def wait(self, expr, seconds=10, why=None):
        end = time.time() + seconds
        while time.time() < end:
            try:
                v = self.js(f"(()=>{{ try {{ const v = ({expr}); return v instanceof Node ? true : v; }} catch (e) {{ return null; }} }})()")
                if v:
                    return v
            except RuntimeError:
                pass
            time.sleep(0.05)
        raise AssertionError(f"[{self.name}] waited {seconds}s for: {why or expr}")

    FIND = """((q) => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      const top = [...document.querySelectorAll('dialog[open]')].pop() || document;
      if (q.startsWith('text=')) {
        const t = q.slice(5).toLowerCase();
        const all = [...top.querySelectorAll('button,a,label,[role=button],[role=tab],summary')].filter(vis);
        const said = (e) => ((e.getAttribute('aria-label') || '') + ' ' + e.textContent).replace(/\\s+/g, ' ').trim().toLowerCase();
        return all.find((e) => said(e) === t || e.textContent.trim().toLowerCase() === t) || all.find((e) => said(e).startsWith(t)) || all.find((e) => said(e).includes(t));
      }
      return [...top.querySelectorAll(q)].find(vis);
    })"""

    def tap(self, q, settle=0.12):
        self.wait(f"!!{self.FIND}({json.dumps(q)})", why=f"something to tap: {q}")
        # Wait for cutscenes and page turns to finish, and sheets to stop sliding, as a person would.
        self.wait("!document.querySelector('.scene, dialog.leaving') && !document.documentElement.dataset.turn", why="the cutscene to finish")
        self.js("""Promise.race([new Promise((d) => setTimeout(d, 4000)), Promise.all(document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().endTime < 1000).map((a) => a.finished.catch(() => {})))]).then(() => true)""")
        pos = self.js(f"""(async () => {{ const e = {self.FIND}({json.dumps(q)});
          let r = e.getBoundingClientRect();
          if (r.top < 0 || r.bottom > innerHeight - 90 || r.left < 0 || r.right > innerWidth) {{ e.scrollIntoView({{ block: 'center', behavior: 'instant' }}); await new Promise((d) => setTimeout(d, 80)); r = e.getBoundingClientRect(); }}
          const x = r.left + r.width / 2; let y = r.top + r.height / 2;
          let hit = document.elementFromPoint(x, y);
          if (hit && hit !== e && !e.contains(hit) && !hit.contains(e)) {{ e.scrollIntoView({{ block: 'center', behavior: 'instant' }}); await new Promise((d) => setTimeout(d, 80)); r = e.getBoundingClientRect(); y = r.top + r.height / 2; hit = document.elementFromPoint(x, y); }}
          return {{ x, y, ok: !!hit && (hit === e || e.contains(hit) || hit.contains(e)), hit: hit && hit.outerHTML.slice(0, 120) }}; }})()""")
        if not pos["ok"]:
            raise AssertionError(f"[{self.name}] {q} is covered by {pos['hit']}")
        self.touch(pos["x"], pos["y"])
        time.sleep(settle)

    def touch(self, x, y):
        self.send("Input.dispatchTouchEvent", type="touchStart", touchPoints=[{"x": x, "y": y}])
        self.send("Input.dispatchTouchEvent", type="touchEnd", touchPoints=[])

    def fill(self, q, text):
        self.wait(f"!!{self.FIND}({json.dumps(q)})", why=f"a field: {q}")
        self.js(f"""(() => {{ const e = {self.FIND}({json.dumps(q)}); e.scrollIntoView({{block:'center'}}); e.focus(); e.value = {json.dumps(text)};
          e.dispatchEvent(new Event('input', {{ bubbles: true }})); e.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()""")
        time.sleep(0.05)

    def files(self, q, *paths):
        for left in (2, 1, 0):  # the page can redraw between finding the button and using it
            try:
                return self._files(q, *paths)
            except RuntimeError:
                if not left:
                    raise
                time.sleep(0.5)

    def _files(self, q, *paths):
        doc = self.send("DOM.getDocument", depth=0)["root"]["nodeId"]
        node = self.send("DOM.querySelector", nodeId=doc, selector=q)["nodeId"]
        if not node:
            raise AssertionError(f"no file field: {q}")
        self.send("DOM.setFileInputFiles", files=[str(p) for p in paths], nodeId=node)

    def text(self):
        return self.js("(([...document.querySelectorAll('dialog[open]')].pop()) || document.body).innerText")

    def see(self, *bits):
        for b in bits:
            self.wait(f"((([...document.querySelectorAll('dialog[open]')].pop()) || document.body).innerText).toLowerCase().includes({json.dumps(b.lower())})",
                      why=f"to see “{b}”")

    def shot(self, path, full=False):
        time.sleep(0.25)
        params = {"format": "png"}
        if full:
            h = self.js("document.documentElement.scrollHeight")
            params.update(captureBeyondViewport=True, clip={"x": 0, "y": 0, "width": self.width, "height": h, "scale": 1})
        pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True)
        pathlib.Path(path).write_bytes(base64.b64decode(self.send("Page.captureScreenshot", **params)["data"]))

    def offline(self, on=True):
        self.send("Network.emulateNetworkConditions", offline=on, latency=0, downloadThroughput=-1, uploadThroughput=-1)

    def quit(self, forget=True):
        if forget and self in Phone.everyone:
            Phone.everyone.remove(self)
        try:
            self.send("Browser.close")
        except (ConnectionError, OSError):
            pass
        try:
            self.proc.wait(40)
        except subprocess.TimeoutExpired:
            self.proc.kill()
        lock = pathlib.Path(self.profile) / "lockfile"
        for _ in range(200):
            if not lock.exists():
                break
            time.sleep(0.1)
        if forget and self.own_profile:
            time.sleep(0.3)
            shutil.rmtree(self.profile, ignore_errors=True)

    def relaunch(self):
        """The phone closed the app completely, and she opens it again."""
        self.quit(forget=False)
        self.launch()
