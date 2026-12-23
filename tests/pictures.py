"""Draws stand-in photos for the tests, so no real pictures are needed."""
import base64
import pathlib
import struct

DRAW = """
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const grain = (g, w, h, n) => { for (let i = 0; i < n * 60; i++) { g.fillStyle = `rgba(${Math.random() * 255 | 0},${Math.random() * 200 | 0},${Math.random() * 120 | 0},.07)`; g.fillRect(Math.random() * w, Math.random() * h, 5, 5); } };
const table = (g, w, h, a, b) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, w, h); };
const disc = (g, x, y, r, c, blur = 0) => { g.save(); if (blur) { g.shadowColor = 'rgba(40,20,5,.45)'; g.shadowBlur = blur; g.shadowOffsetY = blur / 3; } g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore(); };
const plate = (g, x, y, r) => { disc(g, x, y, r, '#fdfbf6', r / 8); disc(g, x, y, r * .8, '#f1ece2'); };
const draw = {
  cookies(w, h) { const [c, g] = mk(w, h); table(g, w, h, '#9db7b0', '#6e8f8a'); plate(g, w / 2, h / 2, h * .46);
    [[-.2, -.15], [.12, -.2], [.25, .08], [-.05, .05], [-.27, .14], [.06, .26]].forEach(([x, y]) => { const X = w / 2 + x * h, Y = h / 2 + y * h, R = h * .135; const q = g.createRadialGradient(X - R / 3, Y - R / 3, R / 8, X, Y, R); q.addColorStop(0, '#f3cf8c'); q.addColorStop(1, '#c98d43'); disc(g, X, Y, R, q, 50); for (let i = 0; i < 60; i++) disc(g, X + (Math.random() - .5) * R * 1.3, Y + (Math.random() - .5) * R * 1.3, h * .004, '#fff8e7'); }); grain(g, w, h, 5000); return c; },
  pancakes(w, h) { const [c, g] = mk(w, h); table(g, w, h, '#e9d9bd', '#c9ab7c'); plate(g, w / 2, h * .56, h * .43);
    for (let i = 5; i >= 0; i--) { const q = g.createRadialGradient(w / 2, h * .5 - (5 - i) * h * .035, h * .02, w / 2, h * .5 - (5 - i) * h * .035, h * .28); q.addColorStop(0, '#d99a4e'); q.addColorStop(.85, '#b86f2b'); q.addColorStop(1, '#f0cf95'); disc(g, w / 2 + (i % 2) * 30, h * .58 - (5 - i) * h * .035, h * .27, q, 40); }
    g.fillStyle = '#ffe58f'; g.fillRect(w / 2 - h * .05, h * .35, h * .11, h * .09); [[-.33, .2], [.35, .22], [.37, .1]].forEach(([x, y]) => disc(g, w / 2 + x * h, h * .56 + y * h, h * .035, '#3f4f8f', 20)); grain(g, w, h, 5000); return c; },
  meatloaf(w, h) { const [c, g] = mk(w, h); table(g, w, h, '#4b3a30', '#2f2520'); plate(g, w / 2, h / 2, h * .47); g.save(); g.shadowColor = '#0006'; g.shadowBlur = 60; g.fillStyle = '#7c3f25'; g.beginPath(); g.roundRect(w / 2 - h * .33, h * .33, h * .66, h * .3, h * .12); g.fill(); g.restore(); g.fillStyle = '#b3271c'; g.beginPath(); g.roundRect(w / 2 - h * .3, h * .33, h * .6, h * .12, h * .06); g.fill(); for (let i = 0; i < 26; i++) disc(g, w / 2 + (Math.random() - .5) * h * .6, h * .7 + Math.random() * h * .08, h * .02, '#5f8f3c'); grain(g, w, h, 5000); return c; },
  card(w, h) { const [c, g] = mk(w, h); table(g, w, h, '#7b6a5a', '#5d4f43'); g.save(); g.translate(w / 2, h / 2); g.rotate(-.012); g.translate(-w / 2, -h / 2); g.shadowColor = '#0007'; g.shadowBlur = 40; g.fillStyle = '#fbf3dd'; g.fillRect(w * .05, h * .07, w * .9, h * .86); g.shadowBlur = 0;
    g.strokeStyle = '#d6574c'; g.lineWidth = 4; g.beginPath(); g.moveTo(w * .05, h * .2); g.lineTo(w * .95, h * .2); g.stroke(); g.strokeStyle = '#a9c6d8'; g.lineWidth = 3; for (let y = .29; y < .92; y += .085) { g.beginPath(); g.moveTo(w * .05, h * y); g.lineTo(w * .95, h * y); g.stroke(); }
    g.fillStyle = '#26345c'; g.font = `${h * .075}px "Segoe Script", "Ink Free", cursive`; g.fillText('Apple Crumble', w * .1, h * .17); g.font = `${h * .053}px "Segoe Script", "Ink Free", cursive`;
    ['6 apples, peeled + sliced', '1 cup flour      3/4 cup sugar', '1/2 cup cold butter', '1 tsp cinnamon', 'Rub butter into flour + sugar.', 'Put on top of the apples.', 'Bake 375 for 40 min.', 'Good with cream!'].forEach((t, i) => g.fillText(t, w * .1, h * (.28 + i * .085))); g.restore();
    disc(g, w * .8, h * .75, h * .05, 'rgba(150,100,40,.18)'); return c; },
};
"""


def make(phone, folder):
    """Returns {name: path}. 'cookies' carries the sideways flag that iPhone photos have."""
    folder = pathlib.Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    out = {}
    for name, w, h, turn in (("cookies", 4032, 3024, 6), ("pancakes", 4032, 3024, 1), ("meatloaf", 3000, 2250, 1), ("card", 3600, 2400, 1)):
        turned = "(() => { const s = draw.%s(%d, %d); const [c, g] = mk(s.height, s.width); g.translate(0, s.width); g.rotate(-Math.PI / 2); g.drawImage(s, 0, 0); return c; })()" % (name, w, h)
        # Orientation 6 means "turn me a quarter clockwise to look right", so store it turned the other way.
        source = turned if turn == 6 else f"draw.{name}({w}, {h})"
        data = base64.b64decode(phone.js(f"(() => {{ {DRAW} return {source}.toDataURL('image/jpeg', .93).split(',')[1]; }})()"))
        if turn != 1:
            tiff = b"MM\x00\x2a\x00\x00\x00\x08" + struct.pack(">H", 1) + struct.pack(">HHIHH", 0x0112, 3, 1, turn, 0) + b"\x00\x00\x00\x00"
            app1 = b"Exif\x00\x00" + tiff
            data = data[:2] + b"\xff\xe1" + struct.pack(">H", len(app1) + 2) + app1 + data[2:]
        path = folder / f"{name}.jpg"
        path.write_bytes(data)
        out[name] = str(path)
    return out
