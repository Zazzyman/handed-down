"""Checks that a book made with an earlier version is still whole after the app updates.

    python tests/test_update.py [earlier version, a commit or tag] [folder for pictures]

Fills a book the way a person would in the earlier version, puts this version at the same address, taps
Update, and compares every recipe, photo, recording, rating, plan and setting. It also passes files both
ways between the two versions, since two phones rarely update on the same day.
"""
import io
import json
import pathlib
import subprocess
import sys
import tarfile
import tempfile
import time
import traceback

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
OLD_REF = sys.argv[1] if len(sys.argv) > 1 else "c94a3a1"
sys.argv = [sys.argv[0], *sys.argv[2:3]]
import pictures  # noqa: E402
import test_app as T  # noqa: E402
from phone import Phone, Server  # noqa: E402

OLD = pathlib.Path(tempfile.mkdtemp(prefix="hd-old-"))
SHOTS = T.SHOTS
check = T.check

WHOLE = """(async () => { const db = await new Promise((ok, no) => { const q = indexedDB.open('handed-down'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const hex = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const read = (s, how) => new Promise((ok) => { const q = db.transaction(s).objectStore(s)[how](); q.onsuccess = () => ok(q.result); });
  const flat = async (v) => { if (v instanceof ArrayBuffer) return `${v.byteLength}:${await hex(v)}`; if (v instanceof Blob) return flat(await v.arrayBuffer()); if (Array.isArray(v)) return Promise.all(v.map(flat));
    if (v && typeof v === 'object') return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await flat(x)]))); return v === undefined ? null : v; };
  const out = {}; for (const s of [...db.objectStoreNames]) { const keys = await read(s, 'getAllKeys'), rows = await read(s, 'getAll'); out[s] = {}; for (const [i, k] of keys.entries()) out[s][k] = await flat(rows[i]); } db.close(); return out; })()"""
# The earlier copy gets a mark in its styles, so the two can be told apart whatever changed between them.
NEW = "(() => { const s = getComputedStyle(document.documentElement); return !!s.getPropertyValue('--dock') && !s.getPropertyValue('--earlier') && !document.querySelector('.scene'); })()"


def differences(a, b):
    return [f"{s}/{k}" for s in a.keys() | b.keys() for k in a.get(s, {}).keys() | b.get(s, {}).keys() if a.get(s, {}).get(k) != b.get(s, {}).get(k)]


def files(p, tag):
    """One recipe, the whole book and a backup, made by whatever version this phone has."""
    out = {}
    for name, code in {
        "recipe.html": "m.recipeFile([...s.state.recipes.values()].find((r) => r.name === 'Vanilla Sugar Cookies'), { withCooks: true })",
        "book.zip": "m.bookFile('book', { withCooks: true }).then((x) => x.file)",
        "backup.zip": "m.bookFile('backup').then((x) => x.file)",
    }.items():
        data = p.js(f"""(async () => {{ const s = await import('./js/store.js'), m = await import('./js/share.js'); const f = await {code};
          return await new Promise((ok) => {{ const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(f); }}); }})()""")
        out[name] = T.TMP / f"{tag}-{name}"
        out[name].write_bytes(T.base64.b64decode(data))
    return out


def fill(srv, pics):
    """A lived-in book, made by tapping through the earlier version."""
    p = T.first_run(srv)
    p.home = srv.url
    T.add_by_hand(p, pics)
    T.scaling(p)
    T.paste(p)
    T.card(p, pics)
    T.finding(p)
    T.cooking(p)
    T.turned_out(p, pics)
    gift = T.extras(p)
    p.js("""(async () => { const s = await import('./js/store.js'), t = await import('./js/timers.js'); const all = [...s.state.recipes.values()];
      s.state.profile = { ...s.state.profile, color: 'plum', dedication: 'For the kids', cover: all.find((r) => r.photos.length).photos[0] };
      s.state.settings = { ...s.state.settings, text: 'large', hand: 'left' }; await s.saveBook(); t.start('Beans', 5400, null); })()""")
    p.open(srv.url)
    p.tap(".tabs button:nth-child(3)"); p.tap("text=Type it in"); p.fill("#name", "Half Typed Soup"); p.fill("#ings", "3 carrots\n1 onion"); time.sleep(1.2)
    return p, gift


def looks_whole(p, before, tag):
    """Everything in the book can be seen, not just found in storage."""
    recipes = [r for r in before["recipes"].values()]
    for r in recipes:
        p.js(f"location.hash = '#/recipe/{r['id']}'")
        p.see(r["name"])
        if r["photos"]:
            check(T.seen_pictures(p) >= 1, f"{tag}: the photo of {r['name']} shows")
    p.js("location.hash = '#/plan'"); p.see("Pizza at Mom’s")
    p.shot(SHOTS / f"{tag}-plan.png")
    p.tap("text=Shopping list ("); p.see("lemons")
    p.js("location.hash = '#/favorites'"); p.see("Vanilla Sugar Cookies")
    p.js("location.hash = '#/'"); p.see("Weeknight Dinners"); p.wait(NEW); time.sleep(0.5)
    p.shot(SHOTS / f"{tag}-home.png")


def main():
    tar = subprocess.run(["git", "archive", OLD_REF], cwd=HERE.parent, stdout=subprocess.PIPE, check=True).stdout
    tarfile.open(fileobj=io.BytesIO(tar)).extractall(OLD, filter="data")
    with open(OLD / "css" / "style.css", "a", encoding="utf-8") as f:
        f.write("\n:root { --earlier: 1; }\n")
    srv, late = Server(OLD), Server(OLD)
    draw = Phone("artist")
    pics = pictures.make(draw, T.TMP)
    draw.quit()
    try:
        print(f"Filling a book in the earlier version, {OLD_REF}")
        p, gift = fill(srv, pics)
        check(not p.js(NEW), "it starts out on the earlier version")
        p.wait("navigator.serviceWorker.ready.then(() => true)")
        p.open(srv.url); p.see("Unfinished recipe", "Half Typed Soup")
        before = p.js(WHOLE)
        old_files = files(p, "old")
        print("  ", {k: len(v) for k, v in before.items()})
        check(len(before["recipes"]) >= 4 and len(before["photos"]) >= 5 and len(before["cooks"]) >= 1, "there is something to lose")
        p.errors.clear()

        print("Updating")
        srv.root = str(HERE.parent)
        p.reload()
        p.see("A newer version is ready")
        check(not p.js(NEW), "nothing changes until she taps Update")
        p.shot(SHOTS / "update-offer.png")
        p.tap("text=Update")
        p.wait(NEW, 40, "the new version")
        after = p.js(WHOLE)
        check(not differences(before, after), "every stored thing is exactly as it was", str(differences(before, after)))
        p.open(srv.url)
        p.see("Unfinished recipe", "Half Typed Soup", "Beans")
        p.shot(SHOTS / "updated-first.png")
        p.tap("text=Keep going"); check("3 carrots" in p.js("document.querySelector('#ings').value"), "a half-typed recipe is still there")
        p.fill("#steps", "Simmer for 20 minutes."); p.tap(".bar .btn.primary"); p.see("Half Typed Soup")
        check(p.js("document.documentElement.dataset.text + document.documentElement.dataset.hand") == "largeleft", "her text size and hand are kept")
        looks_whole(p, before, "updated")
        now = p.js(WHOLE)
        gone = [k for k in differences(before, now) if k.split("/")[0] in ("recipes", "cooks", "photos") and k.split("/", 1)[1] in before[k.split("/")[0]]]
        check(not gone, "using the new version changes nothing that was there", str(gone))
        meta = now["meta"]["book"]
        check(all(meta[k] == before["meta"]["book"][k] for k in ("profile", "groups", "people", "shopping", "week")), "name, cover, groups, family, plan and list are kept")
        p.js("""import('./js/store.js').then((s) => s.saveBook())""")
        p.offline(); p.reload(); p.see("Weeknight Dinners"); check(p.wait(NEW), "the new version opens with no internet"); p.offline(False)
        check(not [e for e in p.errors if "ERR_INTERNET" not in e], "no errors after updating", str(p.errors))
        new_files = files(p, "new")

        print("Files from the earlier version, opened in this one")
        r = T.new_phone("fresh", srv)
        r.tap("text=I have a backup to restore"); r.files("#pick-file", old_files["backup.zip"]); r.see("Restore this backup?"); r.tap("text=Restore my book"); r.see("Your book is back"); r.tap("text=OK")
        r.wait(NEW, 20)
        back = r.js(WHOLE)
        check(back["recipes"].keys() == before["recipes"].keys() and back["cooks"] == before["cooks"], "an old backup brings back every recipe and rating")
        check(back["photos"].keys() >= {k for x in before["recipes"].values() for k in [q["id"] for q in x["photos"] + x["cards"] + x.get("voices", [])]}, "and every photo and recording")
        looks_whole(r, before, "restored")
        check(not r.errors, "no errors after restoring an old backup", str(r.errors))
        r.quit()
        receive(srv, old_files, "new version, old file")
        g = Phone("gift", ios=True); g.open(gift.replace(late.url, srv.url)); g.see("To June", "Tap to open"); g.tap(".parcel"); g.see("June, this is for you"); check(not g.errors, "a present sent before the update still opens", str(g.errors)); g.quit()

        print("Files from this version, opened in the earlier one")
        receive(late, new_files, "old version, new file")

        print("Closing the app instead of tapping Update")
        z = T.new_phone("later", late)
        z.fill("#my-name", "Pat"); z.js("import('./js/store.js').then(async (s) => { s.state.profile = { name: 'Pat', color: 'enamel' }; await s.saveBook(); const r = { ...s.sampleRecipe(), name: 'Pat Pie' }; await s.saveRecipe(r); })")
        z.wait("navigator.serviceWorker.ready.then(() => true)"); z.reload(); z.see("Pat Pie")
        late.root = str(HERE.parent)
        z.reload(); z.see("A newer version is ready"); z.relaunch(); T.prep(z); z.open(late.url)
        z.wait(NEW, 20, "the new version after closing the app"); z.see("Pat Pie")
        check(True, "it also updates the next time the app is opened")
        z.quit()
    except Exception:  # noqa: BLE001
        traceback.print_exc()
        T.bad.append("stopped early")
        for x in list(Phone.everyone):
            try:
                x.shot(SHOTS / f"stopped-{x.name}.png")
                print(x.name, x.js("location.hash"), json.dumps(x.text()[:400]), x.errors)
            except Exception as e:  # noqa: BLE001
                print(x.name, e)
    finally:
        for x in list(Phone.everyone):
            x.quit()
        srv.stop(); late.stop()
    print(f"\n{T.good} checks right, {len(T.bad)} wrong")
    for b in T.bad:
        print(" -", b)
    return 1 if T.bad else 0


def receive(srv, made, tag):
    """Someone else's phone opens one shared recipe, then the whole book."""
    q = T.new_phone("other", srv)
    q.js("import('./js/store.js').then(async (s) => { s.state.profile = { name: 'June', color: 'basil' }; await s.saveBook(); })"); q.open(srv.url)
    for kind in ("recipe.html", "book.zip"):
        q.js("location.hash = '#/more'"); q.wait("location.hash === '#/more' && document.querySelector('#pick-file')"); q.files("#pick-file", made[kind])
        q.wait("location.hash.startsWith('#/open') && document.querySelector('.bar .btn.primary')", 20, "what's in the file"); q.see("Buttermilk Pancakes" if kind == "book.zip" else "Vanilla Sugar Cookies"); time.sleep(0.4)
        q.tap(".bar .btn.primary"); q.wait("!location.hash.startsWith('#/open')", 30, "it to be added")
    names = [x["name"] for x in q.js(WHOLE)["recipes"].values()]
    check({"Vanilla Sugar Cookies", "Buttermilk Pancakes", "Apple Crumble"} <= set(names), f"{tag}: recipes arrive", str(names))
    q.js("import('./js/store.js').then((s) => { location.hash = '#/recipe/' + [...s.state.recipes.values()].find((r) => r.name === 'Vanilla Sugar Cookies').id; })"); q.see("Grandma tells it")
    check(T.seen_pictures(q) >= 1, f"{tag}: with their photos")
    check(not q.errors, f"{tag}: no errors", str(q.errors))
    q.quit()


if __name__ == "__main__":
    sys.exit(main())
