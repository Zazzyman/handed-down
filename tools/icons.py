"""Draws the app icons. Only needed if the design changes: python tools/icons.py"""
import base64
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tests"))
from phone import Phone  # noqa: E402

CLOTH, FOIL = "#8e1f19", ("#fdf1d6", "#eccf9c", "#c39a5c")
DRAWING = (ROOT / "js" / "emblems.js").read_text(encoding="utf-8").split("export const MARK")[1]
SPOON = "".join(re.search(rf"{part}: '([^']+)'", DRAWING)[1] for part in ("spoon", "heart"))
WEAVE = base64.b64encode((ROOT / "css" / "cloth.png").read_bytes()).decode()


def svg(size, inset=0):
    light, mid, deep = FOIL
    tall = 372 * (512 - 2 * inset) / 512
    k = tall / 192
    middle = 256 if inset else 270  # the spine takes some of the left side
    x, y = middle - 48 * k, 256 - tall / 2
    spine = "" if inset else '<rect width="64" height="512" fill="url(#spine)"/>'
    # The weave only shows up close, and it makes the big ones ten times the size.
    weave = "" if size > 200 else '<rect width="512" height="512" fill="url(#weave)" opacity=".3"/>'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512" width="{size}" height="{size}">
      <defs><pattern id="weave" width="336" height="336" patternUnits="userSpaceOnUse"><image width="336" height="336" href="data:image/png;base64,{WEAVE}"/></pattern>
      <linearGradient id="light" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a5c" stop-opacity=".3"/><stop offset=".5" stop-color="#ff7a5c" stop-opacity=".05"/><stop offset="1" stop-opacity=".36"/></linearGradient>
      <linearGradient id="spine"><stop offset="0" stop-opacity=".34"/><stop offset=".34" stop-color="#fff" stop-opacity=".07"/><stop offset=".66" stop-opacity=".06"/><stop offset=".8" stop-opacity=".46"/><stop offset=".88" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <linearGradient id="foil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{mid}"/><stop offset=".32" stop-color="{light}"/><stop offset=".6" stop-color="{mid}"/><stop offset=".86" stop-color="{deep}"/><stop offset="1" stop-color="{mid}"/></linearGradient></defs>
      <rect width="512" height="512" fill="{CLOTH}"/>{weave}<rect width="512" height="512" fill="url(#light)"/>{spine}
      <g transform="translate({x} {y}) scale({k})"><path d="{SPOON}" fill-rule="evenodd" fill="#000" opacity=".3" transform="translate(1.2 2.6)"/><path d="{SPOON}" fill-rule="evenodd" fill="url(#foil)"/></g></svg>'''


phone = Phone("icons")
try:
    for name, size, inset in (("icon-192", 192, 0), ("icon-512", 512, 0), ("apple-touch-icon", 180, 0), ("icon-maskable-512", 512, 58)):
        data = phone.js(f"""(async () => {{ const i = new Image(); i.src = 'data:image/svg+xml;base64,{base64.b64encode(svg(size, inset).encode()).decode()}'; await i.decode();
          const c = document.createElement('canvas'); c.width = c.height = {size}; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, {size}, {size}); return c.toDataURL('image/png').split(',')[1]; }})()""")
        (ROOT / "icons" / f"{name}.png").write_bytes(base64.b64decode(data))
        print(name, size)
finally:
    phone.quit()
