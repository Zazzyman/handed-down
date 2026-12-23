"""Draws the app icons. Only needed if the design changes: python tools/icons.py"""
import base64
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tests"))
from phone import Phone  # noqa: E402

RED, DARK, PINK = "#b3372b", "#8c271e", "#d99b95"


def svg(inset=0):
    cell = 32
    squares = "".join(
        f'<rect x="{x * cell}" y="{y * cell}" width="{cell}" height="{cell}" fill="{RED if x % 2 == 0 and y % 2 == 0 else PINK if (x % 2 == 0 or y % 2 == 0) else "#fff"}"/>'
        for x in range(4) for y in range(16))
    k = (512 - 2 * inset) / 512
    spoon = f'''<g transform="translate({inset} {inset}) scale({k})">
      <path fill="#fffdf8" fill-rule="evenodd" d="M320 44c62 0 104 58 104 124 0 58-34 98-76 110l8 158c1 26-15 40-36 40s-37-14-36-40l8-158c-42-12-76-52-76-110 0-66 42-124 104-124Z
        M320 236c-34-23-60-46-60-77 0-20 15-34 33-34 11 0 21 5 27 15 6-10 16-15 27-15 18 0 33 14 33 34 0 31-26 54-60 77Z"/></g>'''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="{RED}"/>{squares}<rect x="128" width="10" height="512" fill="{DARK}"/>{spoon}</svg>'''


phone = Phone("icons")
try:
    for name, size, inset in (("icon-192", 192, 0), ("icon-512", 512, 0), ("apple-touch-icon", 180, 0), ("icon-maskable-512", 512, 58)):
        data = phone.js(f"""(async () => {{ const i = new Image(); i.src = 'data:image/svg+xml;base64,{base64.b64encode(svg(inset).encode()).decode()}'; await i.decode();
          const c = document.createElement('canvas'); c.width = c.height = {size}; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, {size}, {size}); return c.toDataURL('image/png').split(',')[1]; }})()""")
        (ROOT / "icons" / f"{name}.png").write_bytes(base64.b64decode(data))
        print(name, size)
finally:
    phone.quit()
