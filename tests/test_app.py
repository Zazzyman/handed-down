"""Uses the whole app the way a person would, on two separate make-believe phones.

    python tests/test_app.py [folder for pictures]

Needs Python and Google Chrome (or Edge). Nothing is installed and nothing leaves this computer.
"""
import base64
import json
import pathlib
import sys
import tempfile
import time
import traceback
import wave
import zipfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import pictures  # noqa: E402
from phone import Phone, Server  # noqa: E402

TMP = pathlib.Path(tempfile.mkdtemp(prefix="hd-files-"))
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else TMP / "pictures"
good, bad = 0, []

# Stands in for the iPhone's share sheet: remembers the file instead of sending it.
SHARE = """navigator.canShare = (d) => !!(d && d.files && d.files.length);
navigator.share = async (d) => { if (!navigator.userActivation.isActive) throw new DOMException('no tap', 'NotAllowedError');
  if (window.shareSays === 'cancel') throw new DOMException('cancelled', 'AbortError');
  if (!d.files) { window.shared = { ...d }; return; }
  const f = d.files[0]; const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  window.shared = { name: f.name, type: f.type, data: btoa(s), keys: Object.keys(d) }; };
window.spoken = []; if (window.speechSynthesis) { SpeechSynthesis.prototype.speak = (u) => { window.spoken.push(u.text); }; }"""
HOME_SCREEN = "Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });"

PASTED = """Best Ever Buttermilk Pancakes
Serves 4 | Prep Time: 10 mins | Cook Time: 15 mins

Ingredients
▢ 2 cups all-purpose flour
▢ 2 tablespoons sugar
▢ 1½ tsp baking powder
▢ 1/2 teaspoon salt
▢ 2 eggs
▢ 1 3/4 cups buttermilk
▢ 3 tbsp melted butter, plus more for the pan
▢ a pinch of nutmeg

Instructions
1. Whisk the flour, sugar, baking powder, salt and nutmeg in a big bowl.
2. Beat the eggs with the buttermilk and melted butter in another bowl.
3. Pour the wet mixture into the dry and stir until just combined. Let it rest 5 minutes.
4. Cook in a buttered pan over medium heat, 2 to 3 minutes per side.

Notes
Grandma's version. Use less salt if the butter is salted.
Print Recipe | Pin | Share
"""


def check(ok, what, extra=""):
    global good
    if ok:
        good += 1
    else:
        bad.append(f"{what} {extra}".strip())
        print("  WRONG:", what, extra)


def book(p):
    """What is really stored on the phone, read straight from its database."""
    return p.js("""(async () => { const db = await new Promise((ok, no) => { const q = indexedDB.open('handed-down'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      const all = (s) => new Promise((ok) => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => ok(q.result); });
      const recipes = await all('recipes'), cooks = await all('cooks'), photos = await all('photos'), meta = await new Promise((ok) => { const q = db.transaction('meta').objectStore('meta').get('book'); q.onsuccess = () => ok(q.result); }); db.close();
      return { recipes, cooks, meta, photos: photos.map((x) => ({ id: x.id, keys: Object.keys(x), size: Object.values(x).filter((v) => v instanceof ArrayBuffer).map((v) => v.byteLength) })) }; })()""")


def same_book(a, b):
    """Every field of every recipe and note, with group names in place of their hidden ids. Lists what differs."""
    def plain(bk):
        groups = {g["id"]: g["name"] for g in bk["meta"]["groups"]}
        rows = {r["id"]: {**{k: v for k, v in r.items() if v not in (None, "", [], {}) and k != "importedPrint"}, "groups": sorted(groups.get(g, "?" + g) for g in r["groups"])} for r in bk["recipes"]}
        return {**rows, **{c["id"]: c for c in bk["cooks"]}, "book": {k: bk["meta"][k] for k in ("people", "shopping", "week", "settings", "profile")}, "groups": [g["name"] for g in bk["meta"]["groups"]]}
    x, y = plain(a), plain(b)
    out = []
    for k in x.keys() | y.keys():
        if x.get(k) != y.get(k):
            u, v = x.get(k), y.get(k)
            out.append({f: (u.get(f), v.get(f)) for f in u.keys() | v.keys() if u.get(f) != v.get(f)} if isinstance(u, dict) and isinstance(v, dict) else (k, u, v))
    return out


def recipe(p, name):
    return next((r for r in book(p)["recipes"] if r["name"] == name), None)


def new_phone(name, srv, ios=True, **kw):
    p = Phone(name, ios=ios, **kw)
    prep(p)
    p.open(srv.url)
    return p


def prep(p):
    p.send("Page.addScriptToEvaluateOnNewDocument", source=SHARE + HOME_SCREEN)


def shared(p, save_as=None):
    s = p.wait("window.shared", 15, "the share sheet")
    path = TMP / (save_as or s["name"])
    path.write_bytes(base64.b64decode(s["data"]))
    p.js("window.shared = null")
    return path, s


def back(p):
    p.tap("text=Back")


def seen_pictures(p):
    return p.wait("[...document.images].every((i) => i.complete) && [...document.images].filter((i) => i.naturalWidth > 0 && !i.classList.contains('gone')).length", why="pictures to load")


def home_tip(web):
    """The card about the home screen shows once on Recipes. After that it lives on More."""
    web.fill("#my-name", "Web"); web.tap("text=Open my cookbook")
    web.see("Put it on my home screen", "stay in the browser", "Cinnamon Sugar Toast")
    web.shot(SHOTS / "01b-home-screen-tip.png")
    web.tap("text=Not now"); web.see("under More")
    check("Put it on my home screen" not in web.text(), "the home screen tip goes away when she says so")
    web.reload(); web.see("Cinnamon Sugar Toast")
    check("Put it on my home screen" not in web.text(), "and it shows on Recipes only the first time")
    web.tap(".tabs button:nth-child(5)"); web.tap("text=Put it on my home screen"); web.see("Put it on your home screen"); web.tap("text=Back to my book"); web.see("App settings")


def first_run(srv):
    print("First time opening it")
    web = Phone("browser", ios=True)
    web.open(srv.url)
    web.see("First, put it on your home screen", "Safari and the home screen app save separately")
    web.shot(SHOTS / "01-home-screen-first.png")
    web.tap("text=Just look around")
    web.see("Welcome to your cookbook")
    if web.js("document.styleSheets.length && !!getComputedStyle(document.documentElement).getPropertyValue('--dock')"):  # earlier versions had no card to check
        home_tip(web)
    web.quit()

    p = new_phone("ruby", srv)
    p.see("Welcome to your cookbook")
    p.fill("#my-name", "Ruby")
    p.tap("text=Tomato")
    p.shot(SHOTS / "02-name-and-cover.png")
    p.tap("text=Open my cookbook")
    p.see("Ruby’s Cookbook", "Cinnamon Sugar Toast")
    check("Put it on my home screen" not in p.text(), "no home screen tip once it's there")
    check(len(book(p)["recipes"]) == 1, "starts with only the sample recipe")
    p.shot(SHOTS / "03-first-page.png")
    return p


def add_by_hand(p, pics):
    print("Adding a recipe by hand")
    p.tap("text=Add")
    p.see("Paste a recipe", "Photo of a recipe card", "Type it in")
    p.shot(SHOTS / "04-add.png")
    p.tap("text=Type it in")
    p.fill("#name", "Vanilla Sugar Cookies")
    p.fill("#ings", "2 1/4 cups flour\n1/2 tsp baking soda\n1 cup butter, soft\n1 1/2 cups sugar\n1 egg\n1 tsp vanilla\na pinch of salt\nsprinkles, to taste")
    p.fill("#steps", "Heat the oven to 350°F.\nBeat the butter and sugar until fluffy, about 3 minutes.\nMix in the egg and vanilla.\nStir in the flour, baking soda and salt.\nRoll into balls, add sprinkles, and bake for 10 to 12 minutes.\nCool on the pan for 5 minutes.")
    p.fill("[aria-label='How many']", "24")
    p.fill("[aria-label='Of what']", "cookies")
    p.fill("[aria-label='Prep time, minutes']", "20")
    p.fill("[aria-label='Cook time, minutes']", "12")
    p.fill("#notes", "Grandma’s version. Use less salt.")
    p.tap("text=Baking")
    p.files("#pick-photos", pics["cookies"], pics["pancakes"])
    p.wait("document.querySelectorAll('.pics img').length === 2", 30, "two photos in the form")
    p.js("window.scrollTo(0,0)")
    p.shot(SHOTS / "05-type-it-in.png")
    p.tap(".bar .btn.primary")
    p.see("Saved to your book", "24 cookies")
    r = recipe(p, "Vanilla Sugar Cookies")
    check(r and len(r["ingredients"]) == 8 and len(r["steps"]) == 6 and r["servings"] == 24 and r["prepMin"] == 20 and r["cookMin"] == 12, "a typed recipe is stored in full", str(r)[:200])
    check(r["photos"][0]["w"] == 1400 and r["photos"][0]["h"] == 1050, "a sideways iPhone photo is turned the right way up", str(r["photos"][0]))
    sizes = [sum(x["size"]) for x in book(p)["photos"]]
    big = pathlib.Path(pics["cookies"]).stat().st_size
    check(max(sizes) < 900_000 and big > 2_000_000, "photos are shrunk", f"{big} -> {sizes}")
    print(f"   a {big / 1e6:.1f} MB photo became {max(sizes) / 1e3:.0f} KB")
    p.fill_done = True
    p.wait("!document.querySelector('#toast.on')", 8)
    seen_pictures(p)
    p.shot(SHOTS / "06-recipe.png")


def scaling(p):
    print("Scaling")
    line = "[...document.querySelectorAll('.ings li')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim())"
    p.tap("text=Half")
    got = p.js(line)
    check(got[0].startswith("1 1/8 cups flour") or "1 cup + 2 tbsp flour" in got[0].replace("tablespoons", "tbsp"), "half of 2 1/4 cups", got[0])
    check(got[1].startswith("1/4 tsp"), "half of 1/2 tsp", got[1])
    check(got[3].startswith("3/4 cup sugar"), "half of 1 1/2 cups", got[3])
    check("pinch of salt" in got[6] and "a pinch" in got[6].lower(), "a pinch is left alone", got[6])
    check("to taste" in got[7], "to taste is left alone", got[7])
    p.see("Cooking times and pan sizes don’t scale the same way", "12 cookies")
    p.tap("text=Triple")
    got = p.js(line)
    check(got[0].startswith("6 3/4 cups flour") and got[3].startswith("4 1/2 cups sugar") and got[4].startswith("3 egg"), "triple", str(got))
    p.see("72 cookies")
    p.tap("text=Double")
    got = p.js(line)
    check(got[0].startswith("4 1/2 cups flour") and got[1].startswith("1 tsp") and got[3].startswith("3 cups sugar"), "double", str(got))
    p.js("document.querySelector('.scale').scrollIntoView({ block: 'start' }); window.scrollBy(0, -20)")
    p.shot(SHOTS / "07-scaled.png")
    p.tap("text=As written")
    inside = p.js("!document.querySelector(\"[aria-label='Make more']\")")  # earlier versions had it on the page itself
    if inside:
        p.tap("text=Other amount")
    p.tap("[aria-label='Make more']")
    if inside:
        p.shot(SHOTS / "07b-other-amount.png")
        p.tap("text=Use this amount")
    p.see("25 cookies")
    check(p.js(line)[3].startswith("1 1/2 cups"), "one more cookie doesn't give silly amounts", p.js(line)[3])
    p.tap("text=Double")


def paste(p):
    print("Pasting a recipe")
    back(p)
    p.tap("text=Add")
    p.tap("text=Paste a recipe")
    p.fill("#paste-box", PASTED)
    p.shot(SHOTS / "08-paste.png")
    p.tap("text=Sort it out")
    p.see("Does this look right?")
    rows = lambda kind: p.js(f"[...document.querySelectorAll('.check.{kind} .check-text')].map((e) => e.textContent)")  # noqa: E731
    check(p.js("document.querySelector('#check-name').value") == "Best Ever Buttermilk Pancakes", "finds the name")
    check(len(rows("ingredient")) == 8, "finds 8 ingredients", str(rows("ingredient")))
    check(len(rows("step")) >= 4, "finds the steps", str(rows("step")))
    check(not any("Print Recipe" in x for k in ("ingredient", "step", "note") for x in rows(k)), "leaves website clutter out", str(rows("note")))
    p.shot(SHOTS / "09-check-pasted.png")
    p.tap(".check.ingredient li:nth-child(8) .move")
    check(len(rows("ingredient")) == 7 and any("nutmeg" in x and "pinch" in x for x in rows("step")), "a line can be moved to steps")
    p.js("[...document.querySelectorAll('.check.step li')].find((l) => l.textContent.startsWith('a pinch')).querySelector('.move').click()")
    p.tap(".check.ingredient li:nth-child(1) .check-text")
    p.fill("dialog textarea", "2 cups flour")
    p.shot(SHOTS / "10-fix-a-line.png")
    p.tap("text=Save this line")
    check("2 cups flour" in rows("ingredient"), "a line can be fixed", str(rows("ingredient")))
    check(len(book(p)["recipes"]) == 2, "nothing is saved until she says so")
    p.fill("#check-name", "Buttermilk Pancakes")
    p.tap("text=Dinners")
    p.tap("text=Save recipe")
    p.see("Saved to your book")
    back(p); p.see("Ruby’s Cookbook"); p.tap("text=Buttermilk Pancakes")
    r = recipe(p, "Buttermilk Pancakes")
    check(r["servings"] == 4 and r["prepMin"] == 10 and r["cookMin"] == 15 and "Grandma" in r["notes"] and len(r["ingredients"]) == 8, "the checked recipe is stored", str(r)[:300])


def card(p, pics):
    print("Handwritten card")
    back(p)
    p.tap("text=Add")
    p.files("#pick-card", pics["card"])
    p.wait("document.querySelector('.card-view img')", 30, "the card beside the form")
    p.fill("#name", "Apple Crumble")
    p.fill("#ings", "6 apples, peeled and sliced\n1 cup flour\n3/4 cup sugar\n1/2 cup cold butter\n1 tsp cinnamon")
    p.js("document.querySelector('.form').scrollTop = 0")
    p.wait("!document.querySelector('#toast.on')", 8)
    p.shot(SHOTS / "11-card-beside.png")
    box = p.js("(() => { const a = document.querySelector('.card-view').getBoundingClientRect(), b = document.querySelector('#name').getBoundingClientRect(); return [a.top, a.bottom, b.top, b.bottom, innerHeight]; })()")
    check(box[0] <= 1 and box[1] <= box[2] and box[3] < box[4], "the card and the typing are on screen together", str(box))
    p.relaunch(); prep(p); p.open(p.home)
    p.see("Unfinished recipe", "Apple Crumble")
    p.tap("text=Keep going")
    check("6 apples" in p.js("document.querySelector('#ings').value"), "typing survives the phone closing the app")
    p.fill("#steps", "Rub the butter into the flour and sugar.\nPut it on top of the apples and cinnamon.\nBake at 375 for 40 minutes.")
    p.tap("text=Save recipe")
    p.see("The original card")
    r = recipe(p, "Apple Crumble")
    check(len(r["cards"]) == 1 and len(r["ingredients"]) == 5 and len(r["steps"]) == 3, "card and typing saved together")
    back(p)


def tidy(p):
    """Nothing sits on top of the recipes except the one bar at the bottom."""
    if not p.js("!!document.querySelector('.finder')"):
        return  # an earlier version, being filled for the update test
    for where in ("", "plan", "favorites", "more", "add"):
        p.js(f"location.hash = '#/{where}'"); time.sleep(0.4)
        check(p.js("[...document.querySelector('#dock').children].map((e) => e.className).join()") == "tabs", f"one bar at the bottom of {where or 'recipes'}")
    p.js("location.hash = '#/'"); p.see("Vanilla Sugar Cookies")
    top = p.js("[document.querySelector('.cover').getBoundingClientRect().bottom - 40, document.querySelector('.finder').getBoundingClientRect().top, document.querySelector('.finder').getBoundingClientRect().bottom, document.querySelector('.rows').getBoundingClientRect().top]")
    check(top == sorted(top), "search and groups are under the title and above the recipes", str(top))


def finding(p):
    print("Search and groups")
    tidy(p)
    p.see("Vanilla Sugar Cookies", "Buttermilk Pancakes", "Apple Crumble")
    seen_pictures(p)
    p.shot(SHOTS / "12-my-recipes.png")
    p.tap("text=Search")
    names = "[...document.querySelectorAll('.row-text > b')].map((e) => e.textContent)"
    p.fill("#q", "pancake")
    check(p.js(names) == ["Buttermilk Pancakes"], "search by name", str(p.js(names)))
    p.fill("#q", "cinnamon")
    check("Apple Crumble" in p.js(names) and "Cinnamon Sugar Toast" in p.js(names) and len(p.js(names)) == 2, "search by ingredient", str(p.js(names)))
    p.shot(SHOTS / "13-search.png")
    p.fill("#q", "cookies")
    check(p.js(names) == ["Vanilla Sugar Cookies"], "search by a plural name", str(p.js(names)))
    p.fill("#q", "apple, butter")
    check(p.js(names) == ["Apple Crumble"], "search by two things she has", str(p.js(names)))
    p.fill("#q", "zzz")
    p.see("No recipes with")
    p.fill("#q", "")
    p.tap(".tabs button:nth-child(1)")
    p.tap("text=Baking")
    check(p.js(names) == ["Cinnamon Sugar Toast", "Vanilla Sugar Cookies"], "a group shows only its recipes", str(p.js(names)))
    p.tap("[aria-label='Rename or add groups']")
    p.fill(".group-row input", "Weeknight Dinners")
    p.shot(SHOTS / "14-groups.png")
    back(p)
    p.see("Weeknight Dinners")
    p.tap("text=All")


def forgiving(p):
    print("Search that forgives")
    p.js("location.hash = '#/search'")
    p.wait("document.querySelector('#q')")
    names = "[...document.querySelectorAll('.row-text > b')].map((e) => e.textContent)"
    p.fill("#q", "apple crumble recipe")
    check(p.js(names) == ["Apple Crumble"], "extra words like recipe don't get in the way", str(p.js(names)))
    p.fill("#q", "cinamon")
    p.see("Showing “cinnamon”")
    check(sorted(p.js(names)) == ["Apple Crumble", "Cinnamon Sugar Toast"], "a misspelled word still finds them", str(p.js(names)))
    p.fill("#q", "cinnamon, apples, pineapple")
    p.see("No recipe has all 3")
    check(p.js(names)[0] == "Apple Crumble", "the closest recipe comes first", str(p.js(names)))
    p.fill("#q", "")
    p.tap(".tabs button:nth-child(1)")


def cooking(p):
    print("Cook mode and timers")
    p.js("localStorage.removeItem('handed-down:timers')")
    p.tap("text=Vanilla Sugar Cookies")
    p.tap("text=Double")
    p.tap(".bar .btn.primary")
    p.see("Before you start", "Get everything out")
    check(p.wait("document.querySelector('.awake') && document.querySelector('.awake').textContent === 'Screen stays on'", 5, "the screen to stay on"), "screen stays awake")
    p.shot(SHOTS / "15-cook-start.png")
    nav = p.js("[...document.querySelectorAll('.cook-nav button')].map((b) => { const r = b.getBoundingClientRect(); return [r.width, r.height, r.bottom, innerHeight]; })")
    check(all(r[0] >= 120 and r[1] >= 130 and r[2] >= r[3] - 1 for r in nav), "Next and Back are big and at the bottom", str(nav))
    p.tap(".cook-next", settle=0.45)
    p.see("Step 1 of 6")
    # Two fast bumps of a knuckle count once.
    x, y = p.js("(() => { const r = document.querySelector('.cook-next').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
    p.touch(x, y); p.touch(x, y); time.sleep(0.5)
    p.see("Step 2 of 6")
    # A smeary press that slides a little still counts.
    p.send("Input.dispatchTouchEvent", type="touchStart", touchPoints=[{"x": x, "y": y}])
    p.send("Input.dispatchTouchEvent", type="touchMove", touchPoints=[{"x": x + 45, "y": y + 30}])
    p.send("Input.dispatchTouchEvent", type="touchEnd", touchPoints=[]); time.sleep(0.45)
    p.see("Step 3 of 6")
    p.tap(".cook-prev", settle=0.45)
    p.see("Step 2 of 6", "For this step")
    ings = p.js("[...document.querySelectorAll('.cook-ings li')].map((e) => e.innerText.replace(/\\s+/g, ' '))")
    check(len(ings) == 2 and "2 cups butter" in ings[0] and "3 cups sugar" in ings[1], "shows only this step's ingredients, doubled", str(ings))
    p.tap("text=Start 3 min timer")
    p.see("It can’t ring while the phone is locked")
    p.wait("!document.querySelector('#toast.on')", 10)
    p.tap(".cook-next", settle=0.45); p.tap(".cook-next", settle=0.45); p.tap(".cook-next", settle=0.45)
    p.see("Step 5 of 6")
    p.tap(".timer-btn")
    p.tap(".chip-timer.add")
    p.fill("[aria-label='Timer name']", "Pasta")
    p.tap("text=8 min")
    p.shot(SHOTS / "16-new-timer.png")
    p.tap("dialog .btn.primary")
    p.wait("!document.querySelector('#toast.on')", 10)
    check(p.js("document.querySelectorAll('.chip-timer:not(.add)').length") == 3, "three timers at once")
    p.shot(SHOTS / "17-cook-mode.png")
    p.tap(".chip-timer")
    p.see("This alarm can’t sound while your phone is locked")
    p.shot(SHOTS / "18-timers.png")
    p.tap("text=Close")

    print("   leaving the app and coming back")
    ends = "JSON.parse(localStorage.getItem('handed-down:timers')).map((t) => [t.name, t.endAt])"
    before = p.js(ends)
    p.send("Page.setWebLifecycleState", state="frozen")
    time.sleep(6)
    p.send("Page.setWebLifecycleState", state="active")
    time.sleep(0.5)
    # Coming back means the page is in view. Browsers slow hidden pages down to one update a second.
    p.send("Emulation.setFocusEmulationEnabled", enabled=True)
    look = "(() => { const t = document.querySelector('.chip-timer b').textContent.split(':'); return [t[0] * 60 + +t[1], (%d - Date.now()) / 1000]; })()" % before[0][1]
    for _ in range(20):
        shown, real = p.js(look)
        if abs(shown - real) <= 1.1:
            break
        time.sleep(0.25)
    check(abs(shown - real) <= 1.1, "timers are right after the phone pauses the app", f"shown {shown}, really {real:.1f}")

    print("   phone closes the app completely for over a minute (real time)")
    p.js("""(() => { const l = JSON.parse(localStorage.getItem('handed-down:timers')); l[0].endAt = Date.now() + 45000; localStorage.setItem('handed-down:timers', JSON.stringify(l)); })()""")
    p.reload()
    p.see("Step 5 of 6")
    before = p.js(ends)
    p.quit(forget=False)
    time.sleep(66)
    p.launch(); prep(p); p.open(p.home)
    p.wait("document.querySelector('.alarm[open]')", why="the alarm after coming back")
    p.see(before[0][0], "Stop")
    check(p.js("document.querySelectorAll('.alarm-row').length") == 1, "only the finished timer rings")
    p.shot(SHOTS / "19-alarm.png")
    p.touch(195, 20); time.sleep(0.8)
    check(p.js("import('./js/timers.js').then((t) => t.soundState())") == {"ringing": True, "audio": "running"}, "the alarm sounds after the first tap", str(p.js("import('./js/timers.js').then((t) => t.soundState())")))
    p.tap(".alarm-stop")
    p.see("Step 5 of 6")
    after = p.js(ends)
    check(len(after) == 2 and after == before[1:], "the other timers kept the right end time", f"{before} {after}")
    shown = p.js("(() => { const t = document.querySelector('.chip-timer b').textContent.split(':'); return t[0] * 60 + +t[1]; })()")
    check(abs(shown - (after[0][1] - p.js("Date.now()")) / 1000) <= 1.3, "and show the right time left")

    print("   an alarm while the app is open")
    p.js("import('./js/timers.js').then((t) => { t.list().slice().forEach((x) => t.remove(x.id)); })")
    # The alarm ignores taps for its first 0.7 seconds. A slow computer can tap later than that, so time it and try again.
    p.js("""(() => { window.addEventListener('pointerdown', () => { window.tapAt = performance.now(); }, true);
      new MutationObserver(() => { const on = !!document.querySelector('.alarm[open]'); if (on && !window.alarmOn) window.alarmAt = performance.now(); window.alarmOn = on; }).observe(document.body, { childList: true, subtree: true, attributes: true }); })()""")
    for _ in range(6):
        p.tap(".chip-timer.add"); p.tap("dialog .btn.primary")
        p.js("import('./js/timers.js').then((t) => t.addTime(t.list()[0].id, -598))")
        p.wait("document.querySelector('.alarm[open]')", 6, "the alarm")
        p.touch(195, 700)
        late = p.js("window.tapAt - window.alarmAt")
        time.sleep(0.8)
        if late < 650:
            break
        print(f"   (that tap came {late / 1000:.1f} seconds after the alarm, trying again)")
        p.js("import('./js/timers.js').then((t) => { t.list().slice().forEach((x) => t.remove(x.id)); })")
        p.wait("!document.querySelector('.alarm[open]')")
    check(p.js("!!document.querySelector('.alarm[open]')"), "a tap meant for Next can't silence an alarm that just appeared")
    check(p.js("import('./js/timers.js').then((t) => t.soundState())") == {"ringing": True, "audio": "running"}, "the alarm sounds by itself while the app is open")
    p.tap("text=5 more min")
    p.wait("!document.querySelector('.alarm[open]')")
    check(p.js("document.querySelectorAll('.chip-timer:not(.add)').length") == 1, "five more minutes")
    p.wait("!document.querySelector('#toast.on')", 10)


def turned_out(p, pics):
    print("Saving how it turned out")
    p.tap(".cook-next", settle=0.45)
    p.tap("text=All done")
    p.see("How did it turn out?")
    p.files("#pick-cooked", pics["cookies"])
    p.wait("document.querySelector('.pics img')", 30)
    p.tap("[aria-label='Ruby: 5 stars']")
    p.fill("#who", "June")
    p.tap("[aria-label='Add this person']")
    p.tap("[aria-label='June: 4 stars']")
    p.fill("#cooked-note", "Doubled it for the bake sale. Gone in ten minutes.")
    p.js("window.scrollTo(0,0)")
    p.wait("!document.querySelector('#toast.on')", 8)
    p.shot(SHOTS / "20-how-it-turned-out.png")
    p.tap("text=Save")
    p.see("Made once")
    c = book(p)["cooks"][0]
    check([(x["name"], x["stars"]) for x in c["ratings"]] == [("Ruby", 5), ("June", 4)] and c["photo"] and "bake sale" in c["note"] and c["date"] == time.strftime("%Y-%m-%d"), "date, photo, note and stars are stored", str(c))
    check(p.js("document.querySelector('.timer-strip') && !document.querySelector('.timer-strip').hidden"), "the timer is still in view on other screens")
    back(p)
    p.tap("text=Buttermilk Pancakes")
    for stars in (4, 5):
        p.tap("text=Save how it turned out")
        p.tap(f"[aria-label='Ruby: {stars} stars']")
        p.tap("text=Save")
        p.see("Made")
    back(p)
    p.tap(".tabs button:nth-child(4)")
    p.see("Family favorites")
    names = "[...document.querySelectorAll('.row-text > b')].map((e) => e.textContent)"
    check(p.js(names)[0] in ("Vanilla Sugar Cookies", "Buttermilk Pancakes") and len(p.js(names)) == 2, "most loved", str(p.js(names)))
    p.js("import('./js/timers.js').then((t) => t.list().slice().forEach((x) => t.remove(x.id)))")
    seen_pictures(p)
    p.shot(SHOTS / "21-favorites.png")
    p.tap("text=Most cooked")
    check(p.js(names)[0] == "Buttermilk Pancakes", "most cooked", str(p.js(names)))
    p.see("Made 2 times")
    p.tap("text=Latest")
    p.see("bake sale")


def extras(p):
    names = "[...document.querySelectorAll('.row-text > b')].map((e) => e.textContent)"

    def texts(q):
        return p.js(f"[...document.querySelectorAll({json.dumps(q)})].map((e) => e.innerText.replace(/\\s+/g, ' ').trim())")

    def tab(n):
        while not p.js("!!document.querySelector('.tabs')"):
            back(p)
        p.tap(f".tabs button:nth-child({n})")

    def sent():
        s = p.wait("window.shared")
        p.js("window.shared = null")
        return s

    print("The story, told and written")
    tab(1)
    p.tap("text=Vanilla Sugar Cookies")
    p.tap("text=Add the story behind it")
    p.see("The story behind it")
    p.fill("#story", "We made these every Christmas Eve.\nThe dog ate a whole tray once.")
    p.tap("text=Record someone telling it")
    p.see("Start recording")
    p.shot(SHOTS / "40-record.png")
    p.tap("text=Start recording")
    p.see("Recording")
    time.sleep(2.4)
    p.shot(SHOTS / "41-recording.png")
    p.tap("dialog .tall-btn")
    p.see("Keep it")
    p.fill("dialog input[aria-label='Who is telling it']", "Grandma")
    p.tap("text=Keep it")
    p.see("Grandma tells it")
    sound = TMP / "voice memo.wav"
    with wave.open(str(sound), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(8000)
        w.writeframes(b"".join((6000 if (i // 20) % 2 else -6000).to_bytes(2, "little", signed=True) for i in range(16000)))
    p.tap("text=Add another recording")
    p.files("#pick-sound", sound)
    p.see("Keep it")
    p.tap("text=Keep it")
    p.see("Ruby tells it")
    wrong = TMP / "letter.txt"
    wrong.write_text("hello")
    p.tap("text=Add another recording")
    p.files("#pick-sound", wrong)
    p.see("wasn’t added")
    p.tap("text=OK")
    p.tap("text=Cancel")
    p.shot(SHOTS / "42-story.png")
    p.tap(".bar .btn.primary")
    p.see("We made these every Christmas Eve")
    r = recipe(p, "Vanilla Sugar Cookies")
    check(len(r["voices"]) == 2 and r["voices"][1]["type"] == "audio/wav" and r["voices"][1]["secs"] == 2, "two recordings are kept", str(r["voices"]))
    p.wait("document.querySelectorAll('audio').length === 2 && [...document.querySelectorAll('audio')].every((a) => a.readyState >= 1)", 10, "recordings that play")
    # Editing the recipe afterwards must not lose the story.
    p.tap("text=More")
    p.tap("text=Edit")
    p.fill("#notes", "Grandma’s version. Use less salt. Chill the dough.")
    p.tap(".bar .btn.primary")
    p.see("Chill the dough")
    r = recipe(p, "Vanilla Sugar Cookies")
    check(len(r["voices"]) == 2 and "dog ate" in r["story"], "editing keeps the story and recordings")

    print("This week and the shopping list")
    p.tap("text=Double")
    p.tap("text=More")
    p.tap("text=Plan it for a day")
    p.shot(SHOTS / "43-which-day.png")
    p.tap("dialog .menu-row:nth-child(1)")
    p.see("Today: Vanilla Sugar Cookies")
    back(p)
    p.see("Vanilla Sugar Cookies ×2")
    p.shot(SHOTS / "44-home-today.png")
    p.tap(".tabs button:nth-child(2)")
    p.see("This week", "Tomorrow")
    p.tap("[aria-label='Add to Tomorrow']")
    p.shot(SHOTS / "45-add-to-day.png")
    p.tap("dialog .rows li:nth-child(1) .row")
    p.tap(".day:nth-child(3) > .icon-btn")
    p.tap("text=Leftovers")
    p.tap(".day:nth-child(4) > .icon-btn")
    p.fill("dialog input", "Pizza at Mom’s")
    p.tap("dialog .btn.wide")
    p.see("Pizza at Mom’s")
    p.tap(".day:nth-child(5) > .icon-btn")
    p.fill("dialog input", "pancake")
    p.tap("dialog .rows .row")
    p.see("Buttermilk Pancakes")
    p.shot(SHOTS / "46-week.png", full=True)
    p.tap("text=Make the shopping list")
    p.see("What do you need?")
    ticked = p.js(r"[...document.querySelectorAll('dialog .tick')].map((b) => [b.innerText.replace(/\s+/g, ' ').trim(), b.getAttribute('aria-pressed')])")
    check(all(on == "false" for t, on in ticked if t.endswith("salt")) and sum(on == "true" for _, on in ticked) > 12, "salt starts unticked, the rest ticked", str(ticked))
    p.shot(SHOTS / "47-what-do-you-need.png")
    p.tap("dialog .sticky .btn")
    p.see("Dairy and eggs")
    rows = texts(".aisle .tick > span")
    print("   " + " | ".join(rows))
    # Double cookies need 4 1/2 cups flour and 2 eggs. Pancakes need 2 cups and 2 eggs.
    check(any(t.startswith("flour ") and " + " not in t.split("Vanilla")[0] for t in rows), "flour is added together", str(rows))
    check(any(t.startswith("eggs 4") or t.startswith("egg 4") for t in rows), "2 eggs and 2 eggs make 4", str(rows))
    p.fill("#buy", "2 lemons")
    p.tap("[aria-label='Add it']")
    p.fill("#buy", "paper towels")
    p.tap("[aria-label='Add it']")
    p.see("lemons 2", "Everything else")
    p.tap(".aisle .tick")
    p.see("In the cart")
    p.shot(SHOTS / "48-shopping-list.png", full=True)
    p.tap("text=Send the list")
    s = sent()
    check("lemons, 2" in s["text"] and "Dairy and eggs" in s["text"], "the list goes out as plain text", str(s))
    p.tap("text=Clear what’s in the cart")
    p.see("Cleared")
    p.reload()
    tab(2)
    p.see("Shopping list (", "Pizza at Mom’s")

    print("Finding something to cook")
    tab(1)
    p.tap("text=Search")
    p.tap("text=30 minutes or less")
    quick = p.js(names)
    check("Buttermilk Pancakes" in quick and "Vanilla Sugar Cookies" not in quick, "30 minutes or less", str(quick))
    p.shot(SHOTS / "49-quick.png")
    p.tap("text=Not made lately")
    p.see("three weeks ago or more")
    keep = p.js("import('./js/store.js').then((s) => { const c = s.state.cooks.find((x) => x.recipeId === '" + r["id"] + "'); const was = c.date; c.date = '2026-01-05'; return was; })")
    p.tap("text=Newest")
    p.tap("text=Not made lately")
    check(p.js(names) == ["Vanilla Sugar Cookies"], "not made lately", str(p.js(names)))
    p.js("import('./js/store.js').then((s) => { s.state.cooks.find((x) => x.recipeId === '" + r["id"] + "').date = '" + keep + "'; })")
    p.tap("text=Pick one for me")
    p.see("How about")
    p.shot(SHOTS / "50-pick-for-me.png")
    p.tap("text=Yes, that one")
    p.see("How it turned out")

    print("Reading aloud, and the left hand")
    tab(5)
    p.tap("text=Which hand")
    p.see("Set for the left hand")
    p.shot(SHOTS / "51-more.png", full=True)
    tab(1)
    p.tap(".rows .row[href*='" + r["id"] + "']")
    p.tap("text=As written")
    p.tap(".bar .btn.primary")
    p.see("Get everything out")
    p.tap("text=Read aloud")
    p.tap(".cook-next", settle=0.45)
    p.tap(".cook-next", settle=0.45)
    said = p.js("window.spoken")
    check(any("Step 1. Heat the oven to 350 degrees" in x for x in said) and any("You need: 1 cup butter" in x for x in said), "steps are read out with what they need", str(said))
    left = p.js("[document.querySelector('.cook-next').getBoundingClientRect().left, document.querySelector('.cook-prev').getBoundingClientRect().left]")
    check(left[0] < left[1], "Next is on the left", str(left))
    p.shot(SHOTS / "52-left-hand-aloud.png")
    p.tap("text=All ingredients")
    p.see("sprinkles")
    p.tap("text=Close")
    p.tap("[aria-label='Leave cook mode']")
    p.tap("text=Stop cooking this")
    p.see("How it turned out")

    print("My own version, and getting a deleted recipe back")
    p.tap("text=More")
    p.tap("text=Make my own version")
    p.wait("document.querySelector('#name') && document.querySelector('#name').value.includes('my way')")
    p.tap(".bar .btn.primary")
    p.see("(my way)", "How it turned out")
    mine, first = recipe(p, "Vanilla Sugar Cookies (my way)"), recipe(p, "Vanilla Sugar Cookies")
    check(mine["id"] != first["id"] and mine["ingredients"] == first["ingredients"] and first == r, "a copy to change, and the first one is untouched")
    p.tap("text=More")
    p.tap("text=Delete")
    p.see("You can get it back for 30 days")
    p.tap("dialog .btn.danger")
    p.see("Deleted")
    p.reload()
    tab(5)
    p.tap("text=Deleted recipes")
    p.see("(my way)", "30 days left")
    p.shot(SHOTS / "53-deleted.png")
    p.tap("text=Put back")
    p.see("Nothing here")
    check(recipe(p, "Vanilla Sugar Cookies (my way)") == mine, "it comes back whole")
    tab(1)
    p.tap(".rows .row[href*='" + mine["id"] + "']")
    p.tap("text=More")
    p.tap("text=Delete")
    p.tap("dialog .btn.danger")
    p.see("Deleted")
    tab(5)
    p.tap("text=Deleted recipes")
    p.tap("text=Delete them for good")
    p.tap("dialog .btn.danger")
    p.see("Nothing here")
    check(recipe(p, "Vanilla Sugar Cookies") == r, "the original keeps its photos and recordings")

    print("Cheat sheet and the present")
    tab(5)
    p.tap("text=Kitchen cheat sheet")
    p.see("1 stick", "165°F")
    p.shot(SHOTS / "54-cheat-sheet.png", full=True)
    tab(5)
    p.tap("text=Which hand")
    p.see("right hand")
    p.tap("text=Give this app as a present")
    p.fill("#gift-to", "June")
    p.fill("#gift-note", "Merry Christmas!\nFor all the recipes we never want to lose. <b>♥</b>")
    p.tap(".dot:nth-child(3)")
    p.shot(SHOTS / "55-wrap-it.png", full=True)
    p.tap("text=Send the link")
    url = sent()["url"]
    tab(1)
    return url


def looks(p):
    print("Light or dark, pictures or a list, and the cutscenes")
    playing = "!!document.querySelector('.scene')"
    p.tap(".tabs button:nth-child(5)")
    p.tap("text=Light or dark"); p.tap("text=Always dark")
    check(p.js("document.documentElement.dataset.theme") == "dark", "dark when she asks for it")
    p.tap(".tabs button:nth-child(1)")
    p.tap("[aria-label='Show as a list']"); p.see("Vanilla Sugar Cookies")
    check(p.js("!document.querySelector('.rows.shelf')"), "recipes as a list")
    p.tap("[aria-label='Show as pictures']"); check(p.js("!!document.querySelector('.rows.shelf')"), "and as pictures again"); p.tap("[aria-label='Show as a list']")

    p.js("localStorage.removeItem('handed-down:opened')")
    p.reload()
    check(p.wait(playing, 3, "the opening") and p.js("document.documentElement.dataset.opening") == "full", "the book opens the first time each day")
    check(p.js("document.documentElement.dataset.theme") == "dark", "dark from the first moment")
    p.wait(f"!({playing})", 12, "the opening to finish"); p.see("Vanilla Sugar Cookies")
    p.js("localStorage.removeItem('handed-down:opened')")
    p.reload(); p.wait(playing, 3); start = time.time(); p.touch(180, 300); p.wait(f"!({playing})", 6, "a tap to skip it")
    print(f"   skipped in {time.time() - start:.1f}s")
    check(p.js("location.hash") in ("", "#/"), "skipping doesn't open whatever is underneath", p.js("location.hash"))
    p.send("Emulation.setEmulatedMedia", features=[{"name": "prefers-reduced-motion", "value": "reduce"}])
    p.reload(); check(not p.js(playing), "no cutscene for a phone set to reduce motion"); p.see("Vanilla Sugar Cookies")
    p.send("Emulation.setEmulatedMedia", features=[])
    p.tap(".tabs button:nth-child(5)"); p.tap("text=Animations"); p.see("Animations are off")
    p.js("localStorage.removeItem('handed-down:opened')")
    p.reload(); check(not p.js(playing), "no cutscene when she has turned them off"); p.see("Animations")
    p.tap(".tabs button:nth-child(1)"); p.see("Vanilla Sugar Cookies")
    check(p.wait("!document.documentElement.dataset.turn", 5), "nothing is left half turned")


def unwrap(srv, url):
    g = Phone("june-browser", ios=True)
    g.open(url)
    g.see("To June", "From Ruby", "Tap to open")
    g.shot(SHOTS / "56-present.png")
    g.tap(".parcel")
    g.see("June, this is for you", "Merry Christmas!", "<b>♥</b>")
    time.sleep(0.4)
    g.shot(SHOTS / "57-opened.png")
    g.tap("text=Open my cookbook")
    g.see("First, put it on your home screen")
    check(not [u for u in g.requests if "gift/" in u.split("#")[0]], "the note is never sent to the website", str(g.requests))
    g.open(srv.url + "#/gift/garbage")
    g.reload()
    g.see("missing a piece")
    check(not g.errors, "no errors opening the present", str(g.errors))
    g.quit()


def sharing(p, srv, pics):
    print("Sharing between two phones")
    q = new_phone("june", srv)
    q.fill("#my-name", "June"); q.tap("text=Blueberry"); q.tap("text=Open my cookbook")
    q.see("June’s Cookbook")
    check(len(book(q)["recipes"]) == 1 and not book(q)["cooks"], "the second phone has its own separate book")

    p.tap(".tabs button:nth-child(1)")
    p.tap("text=Buttermilk Pancakes")
    p.tap("text=Share")
    p.tap("text=Just the recipe")
    p.see("This sends a copy", "Ready to send")
    p.shot(SHOTS / "22-share.png")
    p.js("window.shareSays = 'cancel'")
    p.tap("text=Send it")
    p.see("Ready to send")
    p.js("window.shareSays = null")
    p.tap("text=Send it")
    one, s = shared(p)
    check(s["keys"] == ["files"] and s["name"].endswith(".html"), "one recipe goes out as a file", str(s["keys"]) + s["name"])
    page = one.read_text(encoding="utf-8")
    check("bake sale" not in page and "Buttermilk Pancakes" in page, "notes and ratings stay private unless chosen")
    reader = Phone("reader")
    reader.open(one.as_uri())
    reader.see("Buttermilk Pancakes", "1 3/4 cups buttermilk")
    reader.shot(SHOTS / "23-shared-file-page.png")
    check(not [u for u in reader.requests if u.startswith("http")], "the shared page asks the internet for nothing", str(reader.requests))
    reader.quit()

    def receive(path):
        q.tap(".tabs button:nth-child(3)")
        q.tap("text=Open a recipe file")
        q.files("#pick-file", path)

    receive(one)
    q.see("A recipe from Ruby", "It isn’t in your book yet")
    check(len(book(q)["recipes"]) == 1, "it asks before adding")
    q.shot(SHOTS / "24-asks-before-adding.png")
    q.tap("text=Add to my book")
    q.see("Buttermilk Pancakes")
    a, b = recipe(p, "Buttermilk Pancakes"), recipe(q, "Buttermilk Pancakes")
    check(all(a[k] == b[k] for k in ("ingredients", "steps", "notes", "servings", "prepMin", "cookMin")), "the recipe arrives whole")
    check(b["from"] == "Ruby", "it says who it came from")
    # June changes hers. Opening Ruby's again must never touch it.
    q.tap("text=More"); q.tap("text=Edit")
    q.fill("#ings", b["ingredients"][0] + "\n1 cup blueberries")
    q.tap(".bar .btn.primary"); q.see("blueberries")
    mine = recipe(q, "Buttermilk Pancakes")
    back(q)
    receive(one)
    q.see("You already have your own", "Yours will stay exactly as it is")
    q.shot(SHOTS / "25-keeps-her-version.png")
    q.tap("text=Add as a second recipe")
    q.see("from Ruby")
    now = book(q)["recipes"]
    same = next(r for r in now if r["id"] == mine["id"])
    check(same == mine, "her own version is untouched")
    check(sum("Buttermilk Pancakes" in r["name"] for r in now) == 2, "the other version sits beside it", str([r["name"] for r in now]))
    back(q)
    n = len(now)
    receive(one)
    q.see("You already have this one")
    q.tap("text=Show me mine")
    check(len(book(q)["recipes"]) == n, "opening the same file twice adds nothing")
    back(q)

    print("   the whole book")
    back(p)
    p.tap(".tabs button:nth-child(5)")
    p.shot(SHOTS / "26-more.png")
    p.tap("text=Send my whole book")
    p.see("The two phones don’t sync")
    p.tap("text=Get it ready"); p.see("Ready:"); p.tap("text=Send it")
    whole, s = shared(p)
    check(zipfile.ZipFile(whole).testzip() is None and "recipes.json" in str(zipfile.ZipFile(whole).namelist()), "the book is a sound zip file")
    before = {r["id"]: r for r in book(q)["recipes"]}
    receive(whole)
    q.see("Recipes from Ruby", "Nothing in your book will be changed or replaced")
    q.shot(SHOTS / "27-whole-book.png")
    q.tap(".bar .btn.primary")
    q.wait("location.hash === '#/'", 20)
    after = book(q)
    check(all(next(r for r in after["recipes"] if r["id"] == i) == r for i, r in before.items()), "nothing June had is changed")
    names = [r["name"] for r in after["recipes"]]
    check("Vanilla Sugar Cookies" in names and "Apple Crumble" in names, "new recipes arrive", str(names))
    check(names.count("Cinnamon Sugar Toast") == 1, "the sample isn't sent", str(names))
    ids = {x["id"] for x in after["photos"]}
    need = {ph["id"] for r in after["recipes"] for ph in r["photos"] + r["cards"]}
    check(need and need <= ids, "photos arrive too")
    q.see("Vanilla Sugar Cookies"); seen_pictures(q)
    told = recipe(q, "Vanilla Sugar Cookies")
    check("dog ate" in told["story"] and [v["who"] for v in told["voices"]] == ["Grandma", "Ruby"] and {v["id"] for v in told["voices"]} <= ids, "the story and recordings arrive too", str(told["voices"]))
    q.shot(SHOTS / "28-june.png")
    check(len(book(p)["recipes"]) == 4, "Ruby's book didn't change")

    print("   with ratings, and files that aren't recipes")
    p.tap(".tabs button:nth-child(1)"); p.tap("text=Vanilla Sugar Cookies"); p.tap("text=Share"); p.tap("text=Recipe with our ratings")
    p.see("Ready to send"); p.tap("text=Send it")
    rated, _ = shared(p, "rated.html")
    sent_page = rated.read_text(encoding="utf-8")
    check("bake sale" in sent_page and sent_page.count("<audio") == 2, "ratings, notes and recordings go when chosen")
    third = new_phone("third", srv)
    third.fill("#my-name", "Third"); third.tap("text=Open my cookbook"); third.see("Third’s Cookbook")
    q, q_was = third, q
    receive(rated); third.see("with ratings and notes"); third.tap("text=Add to my book"); third.see("Made once", "bake sale", "Grandma tells it"); third.wait("document.querySelectorAll('audio').length === 2 && [...document.querySelectorAll('audio')].every((a) => a.readyState >= 1)", 10, "the recordings to play on the other phone")
    back(third)
    raw = whole.read_bytes()
    for name, data in {"cut-off.zip": raw[: len(raw) // 2], "holiday.zip": b"PK\x05\x06" + bytes(18), "empty.html": b"", "page.html": b"<!doctype html><title>News</title><p>Hi", "broken.html": page.replace('"ingredients"', '"ingre', 1).encode()}.items():
        f = TMP / name
        f.write_bytes(data)
        n = len(book(third)["recipes"])
        receive(f)
        third.see("OK")
        time.sleep(0.6)
        words = third.text()
        ok = "didn’t open" in words or "damaged" in words
        check(ok and len(book(third)["recipes"]) == n, f"{name} is refused kindly", words[:150])
        if "didn’t open" in words:
            third.tap("text=OK")
        else:
            back(third)
    # Every photo in the file is damaged: the recipes still come, and it says what was lost.
    hurt = bytearray(raw)
    for info in zipfile.ZipFile(whole).infolist():
        if info.filename.startswith("photos/"):
            at = info.header_offset + 30 + len(info.filename) + 2000
            hurt[at:at + 200] = bytes(200)
    (TMP / "hurt.zip").write_bytes(bytes(hurt))
    receive(TMP / "hurt.zip"); third.see("Recipes from Ruby"); third.tap(".bar .btn.primary"); third.see("damaged and left out", "Apple Crumble")
    check(recipe(third, "Apple Crumble")["ingredients"] == recipe(p, "Apple Crumble")["ingredients"] and not recipe(third, "Apple Crumble")["cards"], "damaged photos are left out, and it says so")
    third.wait("!document.querySelector('#toast.on')", 12)
    evil = page.replace("Buttermilk Pancakes", "<img src=x onerror=window.hacked=1>")
    (TMP / "evil.html").write_text(evil, encoding="utf-8")
    receive(TMP / "evil.html"); third.see("onerror"); third.tap(".bar .btn.primary"); third.see("How it turned out"); time.sleep(0.6)
    check(third.js("window.hacked") is None, "a nasty file can't run anything")
    check(not third.errors, "no errors on the third phone", str(third.errors))
    third.quit()
    back(p)
    return q_was


def backups(p, srv):
    print("Backup and restore")
    p.tap(".tabs button:nth-child(5)")
    p.tap("text=Back up my book")
    p.see("Ready and checked"); p.shot(SHOTS / "29-backup.png")
    p.tap("text=Save the backup")
    p.see("Backed up")
    path, s = shared(p, "backup.zip")
    before = book(p)
    p.quit()

    r = new_phone("replacement", srv)
    r.tap("text=I have a backup to restore")
    r.files("#pick-file", path)
    r.see("Restore this backup?", "Ruby’s book")
    r.shot(SHOTS / "30-restore.png")
    r.tap("text=Restore my book")
    r.see("Your book is back")
    r.tap("text=OK")
    r.see("Ruby’s Cookbook")
    after = book(r)
    key = lambda l: sorted(l, key=lambda x: x["id"])  # noqa: E731
    check(not same_book(before, after), "every recipe, group, plan and shopping item comes back exactly", str(same_book(before, after))[:900])
    check(key(before["cooks"]) == key(after["cooks"]), "every rating and note comes back exactly")
    check({x["id"]: x["size"][0] for x in before["photos"]}.keys() == {x["id"]: 0 for x in after["photos"]}.keys(), "every photo comes back")
    r.tap(".tabs button:nth-child(2)"); r.see("Pizza at Mom’s"); r.tap("text=Shopping list ("); r.see("lemons"); r.tap(".tabs button:nth-child(1)")
    r.tap(".rows .row[href*='" + next(x["id"] for x in before["recipes"] if x["name"] == "Vanilla Sugar Cookies") + "']"); r.see("Grandma tells it")
    check(seen_pictures(r) >= 2, "and the photos really show")
    r.see("bake sale")
    back(r)
    r.see("Weeknight Dinners")

    # Restoring into a book that already has things in it.
    r.tap("text=Buttermilk Pancakes"); r.tap("text=More"); r.tap("text=Edit")
    r.fill("#notes", "My newer note"); r.tap(".bar .btn.primary"); r.see("My newer note"); back(r)
    r.tap("text=Apple Crumble"); r.tap("text=More"); r.tap("text=Delete"); r.see("Delete Apple Crumble?"); r.tap("dialog .btn.danger")
    r.see("Deleted Apple Crumble")
    r.tap(".tabs button:nth-child(5)"); r.tap("text=Restore from a backup"); r.files("#pick-file", path)
    r.see("Missing from your book", "You have your own version", "Start over from the backup")
    r.shot(SHOTS / "31-restore-choices.png", full=True)
    r.tap(".bar .btn.primary"); r.wait("location.hash === '#/'", 20)
    now = book(r)
    check(any(x["name"] == "Apple Crumble" for x in now["recipes"]) and recipe(r, "Buttermilk Pancakes")["notes"] == "My newer note", "adding from a backup keeps newer changes")
    r.wait("!document.querySelector('#toast.on')", 8)
    r.tap(".tabs button:nth-child(5)"); r.tap("text=Restore from a backup"); r.files("#pick-file", path); r.see("Start over")
    r.tap("text=Replace everything"); r.see("Replace this whole book?"); r.tap("dialog .btn.danger"); r.see("Your book is back"); r.tap("text=OK")
    check(not same_book(before, book(r)), "replacing puts back exactly the backup", str(same_book(before, book(r)))[:900])

    print("   the reminder")
    r.js("""import('./js/store.js').then(async (s) => { s.state.backup = { last: Date.now() - 40 * 864e5, snooze: 0, changes: 6 }; await s.saveBook(); })""")
    r.reload(); r.see("Time for a backup?")
    r.shot(SHOTS / "32-reminder.png")
    r.tap("text=Later")
    check("Time for a backup" not in r.text(), "the reminder can be put off")
    return r


def cookbook(p, pics):
    print("PDF cookbook")
    p.tap(".tabs button:nth-child(5)"); p.tap("text=Make a PDF cookbook")
    p.fill("#pdf-title", "The Kitchen Table"); p.fill("#pdf-words", "For the kids, with love")
    p.files("#pick-cover", pics["meatloaf"]); p.wait("document.querySelector('.pics img')", 20)
    p.shot(SHOTS / "33-pdf.png")
    p.tap("text=Make my cookbook"); p.see("pages"); p.tap("text=Print, save or share")
    path, s = shared(p, "cookbook.pdf")
    data = path.read_bytes()
    check(data[:5] == b"%PDF-" and data.rstrip().endswith(b"%%EOF") and s["type"] == "application/pdf", "makes a real PDF")
    pages = data.count(b"/Type /Page\n") + data.count(b"/Type /Page ") + data.count(b"/Type/Page ") + data.count(b"/Type/Page/")
    check(data.count(b"/DCTDecode") >= 4, "with the photos in it", f"{data.count(b'/DCTDecode')} pictures")
    print(f"   {len(data) / 1e6:.1f} MB, {pages} pages")
    (SHOTS / "cookbook.pdf").write_bytes(data)


def offline(p, srv):
    print("Without internet")
    p.wait("import('./js/more.js').then((m) => m.checkOffline())", 15, "the offline copy")
    p.wait("navigator.serviceWorker.ready.then(() => true)")
    p.offline(); srv.stop()
    p.relaunch(); prep(p); p.offline(); p.open(p.home)
    p.see("The Kitchen Table", "Vanilla Sugar Cookies")
    p.tap("text=Vanilla Sugar Cookies"); check(seen_pictures(p) >= 1, "recipes and photos open with no internet")
    p.tap(".bar .btn.primary"); p.see("Get everything out"); p.tap("[aria-label='Leave cook mode']")
    back(p)
    p.tap(".tabs button:nth-child(3)"); p.tap("text=Type it in"); p.fill("#name", "Made Offline"); p.tap(".bar .btn.primary"); p.see("Made Offline")
    p.tap("text=Share"); p.see("Ready to send"); p.tap("text=Send it"); shared(p, "offline.html")
    back(p); p.tap(".tabs button:nth-child(5)"); p.tap("text=About this app"); p.see("Ready. It works with no signal", "Everything stays on this phone"); p.tap("text=Close")
    p.tap("text=Make a PDF cookbook"); p.tap("text=Make my cookbook"); p.see("pages")
    p.shot(SHOTS / "34-offline.png")
    p.reload(); p.see("Make a PDF cookbook")
    check(recipe(p, "Made Offline") is not None, "saving works with no internet")


def new_day(srv):
    print("Leaving it open overnight")
    p = new_phone("night", srv)
    p.fill("#my-name", "June"); p.tap("text=Open my cookbook"); p.see("Cinnamon Sugar Toast")
    p.js("""Promise.all([import('./js/store.js'), import('./js/util.js'), import('./js/ui.js')]).then(async ([s, u, i]) => {
      const t = new Date(); t.setDate(t.getDate() + 1);
      s.state.week.push({ id: 'a', date: u.today(), recipeId: null, factor: 1, text: 'Soup tonight' }, { id: 'b', date: u.isoDate(t), recipeId: null, factor: 1, text: 'Pizza tomorrow' });
      await s.saveBook(); i.refresh(); })""")
    p.see("Soup tonight")
    p.js("(() => { const R = Date; window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + 864e5); } static now() { return R.now() + 864e5; } }; })()")
    p.tap("text=Search"); p.fill("#q", "toast"); p.js("document.dispatchEvent(new Event('visibilitychange'))")
    check(p.js("document.querySelector('#q').value") == "toast", "the date changing leaves her typing alone")
    p.fill("#q", ""); p.js("document.activeElement.blur()"); p.tap(".tabs button:nth-child(1)"); p.js("document.dispatchEvent(new Event('visibilitychange'))")
    p.see("Pizza tomorrow")
    check("Soup tonight" not in p.text(), "the next morning, Today shows the new day")
    p.tap(".tabs button:nth-child(2)")
    p.js("(() => { const R = Date; window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + 864e5); } static now() { return R.now() + 864e5; } }; })()")
    check("Pizza tomorrow" in p.text(), "the week shows what's planned")
    p.js("document.dispatchEvent(new Event('visibilitychange'))"); p.wait("!document.body.innerText.includes('Pizza tomorrow')", 5, "the week to move on")
    check(not p.errors, "no errors when the day turns", str(p.errors))
    p.quit()


def by_message(srv):
    print("Sending a recipe as a text message")
    p = new_phone("texter", srv)
    p.fill("#my-name", "June"); p.tap("text=Open my cookbook"); p.see("Cinnamon Sugar Toast"); p.tap("text=Cinnamon Sugar Toast"); p.tap("text=Share"); p.see("Ready to send")
    p.js("navigator.share = async (d) => { window.words = d.text; }")
    p.tap("text=Send as a text message"); p.see("Sent")
    words = p.js("window.words")
    check(words.startswith("Cinnamon Sugar Toast\nServes 2") and "• 2 slices bread" in words and "\n1. " in words and "<" not in words, "a recipe goes out as plain words", words[:200])
    p.js("navigator.share = undefined; window.copied = ''; navigator.clipboard.writeText = async (t) => { window.copied = t; }")
    p.tap("text=Share"); p.see("Ready to send"); p.tap("text=Send as a text message"); p.see("Copied. Paste it into a message.")
    check(p.js("window.copied") == words, "without a share sheet it is copied instead")
    check(not p.errors, "no errors while sending words", str(p.errors))
    p.quit()


def said_aloud(srv):
    print("Saying a recipe instead of typing it")
    p = new_phone("said", srv)
    p.fill("#my-name", "June"); p.tap("text=Open my cookbook"); p.see("Cinnamon Sugar Toast"); p.tap(".tabs button:nth-child(3)"); p.see("say it out loud"); p.tap("text=Type it in"); p.wait("document.querySelector('#ings')")
    say = lambda box, words: p.js(f"(() => {{ const el = document.querySelector('{box}'); el.focus(); document.execCommand('insertText', false, {json.dumps(words)}); el.blur(); }})()")
    val = lambda box: p.js(f"document.querySelector('{box}').value")
    words = "two cups of flour one cup of sugar three eggs and a teaspoon of vanilla"
    say("#ings", words); p.see("Put each one on its own line")
    check(val("#ings").split("\n") == ["two cups of flour", "one cup of sugar", "three eggs", "a teaspoon of vanilla"], "a list said out loud gets a line for each thing", val("#ings"))
    p.shot(SHOTS / "82-said.png")
    p.tap("text=Undo"); check(val("#ings") == words, "Undo puts the words back")
    say("#ings", " "); time.sleep(0.4); check(val("#ings").strip() == words, "and it leaves them alone after that", val("#ings"))
    p.js("(() => { const el = document.querySelector('#ings'); el.focus(); el.select(); })()"); say("#ings", "1 cup butter, 2 tbsp melted")
    time.sleep(0.4); check(val("#ings") == "1 cup butter, 2 tbsp melted", "an ordinary line stays as typed", val("#ings"))
    p.js("(() => { const el = document.querySelector('#ings'); el.focus(); el.select(); })()"); say("#ings", "So for the meatloaf you need two pounds of ground beef one egg and half a cup of breadcrumbs mix it together and bake it at 350 for an hour")
    p.see("Put each one on its own line")
    check([val("#name"), val("#ings").count("\n"), val("#steps")] == ["Meatloaf", 2, "Mix it together.\nBake it at 350 for an hour."], "the name and the steps go where they belong", str([val("#name"), val("#ings"), val("#steps")]))
    p.tap(".bar .btn.primary"); p.see("Saved to your book")
    r = recipe(p, "Meatloaf"); check(r and r["ingredients"] == ["two pounds of ground beef", "one egg", "half a cup of breadcrumbs"] and len(r["steps"]) == 2, "it is saved that way", str(r)[:200])
    check(not p.errors, "no errors", str(p.errors)); p.quit()


def sideways(srv):
    print("A phone turned sideways, and changes to the cover")
    p = new_phone("sideways", srv, width=844, height=390)
    p.fill("#my-name", "June"); p.tap("text=Open my cookbook"); p.see("Cinnamon Sugar Toast"); p.js("location.hash = [...document.querySelectorAll('a[href*=\"recipe/\"]')][0].hash.replace('recipe/', 'cook/')")
    p.wait("document.querySelector('.cook-next')"); p.tap(".cook-next", settle=.6)
    b = p.js("""(() => { const q = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }; return { step: q('.cook-body'), next: q('.cook-next'), back: q('.cook-prev') }; })()""")
    check(b["step"][3] - b["step"][1] > 240 and b["step"][2] <= b["next"][0], "the step gets most of the height, beside the buttons", str(b))
    check(b["next"][3] <= b["back"][1] and b["back"][3] <= 390 and b["back"][3] - b["back"][1] > 100, "Next stands above Back, and both are easy to hit", str(b))
    p.shot(SHOTS / "81-sideways.png")
    p.js("location.hash = '#/more/cover'"); p.wait("document.querySelector('#cover-title')"); p.fill("#cover-title", "Sunday Suppers"); p.tap("text=Back"); p.see("Sunday Suppers", "Undo")
    check(p.js("import('./js/store.js').then((s) => s.state.profile.title)") == "Sunday Suppers", "leaving the cover page keeps the new title")
    p.reload(); p.js("location.hash = '#/more/cover'"); p.wait("document.querySelector('#cover-title')")
    check(p.js("document.querySelector('#cover-title').value") == "Sunday Suppers", "the new title is still there after opening the app again")
    p.fill("#cover-title", "Oops"); p.fill("#cover-name", ""); p.tap("text=Back"); p.see("Undo"); p.tap("text=Undo"); p.see("Sunday Suppers")
    check(p.js("import('./js/store.js').then((s) => [s.state.profile.name, s.state.profile.title])") == ["June", "Sunday Suppers"], "Undo brings the old cover back")
    p.js("location.hash = '#/more/cover'"); p.wait("document.querySelector('#cover-name')"); p.tap("text=Back"); time.sleep(.6)
    check(not p.js("document.querySelector('#toast.on')?.textContent.includes('Saved')"), "looking without changing anything says nothing")
    due = p.js("""import('./js/store.js').then(async (s) => { const day = 864e5, at = (n) => s.backupDue(Date.now() + n * day), l = [at(0), at(60)];
      await s.saveRecipe({ ...s.blankRecipe(), name: 'Only One' }); l.push(at(0), at(8)); await s.snoozeBackup(); l.push(at(6), at(8)); await s.markBackedUp(); l.push(at(60)); return l; })""")
    check(due == [False, False, False, True, False, True, False], "one recipe is worth a backup reminder after a week", str(due))
    check(not p.errors, "no errors sideways", str(p.errors)); p.quit()


def first_day(srv):
    print("The first day: a nudge to start, and a web link instead of a recipe")
    p = new_phone("first-day", srv, width=320, height=568)
    p.fill("#my-name", "June"); p.tap("text=Biggest"); p.tap("text=Open my cookbook"); p.see("Cinnamon Sugar Toast", "This one is here to try out")
    p.js("localStorage.removeItem('handed-down:opened')"); p.reload(); p.wait("document.querySelector('.cover-name')")
    fits = p.js("""(() => { const e = document.querySelector('.cover-name'), s = getComputedStyle(e), c = document.createElement('canvas').getContext('2d'); c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      return [Math.round(c.measureText('Cookbook').width), Math.round(e.clientWidth)]; })()""")
    check(fits[0] < fits[1], "the cover keeps Cookbook in one piece on a small phone with the biggest words", str(fits))
    p.tap("text=Add my first recipe"); p.tap("text=Paste a recipe")
    p.fill("#paste-box", "Best Lemon Bars\nhttps://www.example.com/lemon-bars?x=1")
    p.js("window.open = (u) => { window.opened = u; }"); p.tap("text=Sort it out"); p.see("That’s a web link")
    p.shot(SHOTS / "80-web-link.png")
    p.tap("text=Open the page"); p.wait("!document.querySelector('dialog[open]')")
    check(p.js("[window.opened, document.querySelector('#paste-box').value]") == ["https://www.example.com/lemon-bars?x=1", ""], "a pasted link opens the page and leaves an empty box")
    p.fill("#paste-box", "Lemon Bars\nhttps://www.example.com/x\n1 cup flour\n2 eggs\nBake 20 minutes."); p.tap("text=Sort it out"); p.see("1 cup flour", "Bake 20 minutes.")
    p.tap(".bar .btn.primary"); p.see("Lemon Bars"); p.js("location.hash = '#/'"); p.see("Cinnamon Sugar Toast", "Lemon Bars")
    check("Add my first recipe" not in p.text(), "the nudge goes once there is a recipe of her own")
    check(not p.errors, "no errors on the first day", str(p.errors))
    p.quit()


def nothing_lost(srv, pics):
    """A wrong tap, a step back, or the phone closing the app must not lose what she typed."""
    print("Nothing typed or tapped is lost")
    p = new_phone("pearl", srv)
    p.fill("#my-name", "Pearl"); p.tap("text=Open my cookbook"); p.see("Cinnamon Sugar Toast")
    toast = recipe(p, "Cinnamon Sugar Toast")["id"]
    value = lambda q: p.js(f"document.querySelector({json.dumps(q)}).value")  # noqa: E731
    visit = lambda path: (p.js(f"location.hash = '#/{path}'"), time.sleep(0.7))  # noqa: E731

    p.tap("text=Cinnamon Sugar Toast"); p.tap("text=Save how it turned out")
    p.files("#pick-cooked", pics["cookies"]); p.wait("document.querySelector('.pics img')", 30)
    p.tap("[aria-label='Pearl: 4 stars']"); p.fill("#cooked-note", "More cinnamon next time.")
    p.relaunch(); prep(p); p.open(srv.url); time.sleep(4)  # long enough for unused photos to be cleared away
    p.see("Not saved yet", "how Cinnamon Sugar Toast turned out")
    p.shot(SHOTS / "60-not-saved-yet.png")
    p.tap("text=Finish it"); p.see("How did it turn out?")
    seen = p.wait("document.querySelector('.pics img') && document.querySelector('.pics img').naturalWidth", 15)
    check(seen and value("#cooked-note") == "More cinnamon next time." and p.js("document.querySelectorAll('.star-pick [aria-checked=true]').length") == 1, "stars, note and photo survive the phone closing the app")
    p.tap("[aria-label='Remove photo']"); p.tap("text=Undo")
    check(p.js("!!document.querySelector('.pics img')"), "a removed photo can be brought back")
    p.tap("text=Skip"); p.see("isn’t saved yet"); p.tap("text=Finish it"); p.see("How did it turn out?")
    p.tap(".bar .btn.primary"); p.see("Saved", "Pearl’s Cookbook")
    c = book(p)["cooks"]
    check(len(c) == 1 and c[0]["note"] == "More cinnamon next time." and c[0]["ratings"] == [{"name": "Pearl", "stars": 4}] and c[0]["photo"], "and then it is saved once", str(c))
    visit(""); check("Not saved yet" not in p.text(), "the reminder goes away once it's saved")

    visit(f"story/{toast}"); p.fill("#story", "Saturday mornings, in pajamas.")
    p.js("Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState")
    time.sleep(0.5)
    check(recipe(p, "Cinnamon Sugar Toast")["story"] == "Saturday mornings, in pajamas.", "a story is saved as soon as she leaves the app")

    visit("more/gift"); p.fill("#gift-to", "June"); p.fill("#gift-note", "For all the Sundays."); p.tap("text=Try it"); p.wait("document.querySelector('.parcel')")
    p.js("history.back()"); p.wait("document.querySelector('#gift-note')"); time.sleep(0.4)
    check(value("#gift-note") == "For all the Sundays." and value("#gift-to") == "June", "trying out a present keeps the note")

    visit("plan"); p.tap("text=Shopping list")
    p.fill("#buy", "2 lemons"); p.tap("[aria-label='Add it']"); p.fill("#buy", "olive"); p.tap(".aisle .tick")
    check(value("#buy") == "olive", "ticking something off keeps what she's typing")
    p.tap("text=Send the list") if "Send the list" in p.text() else None
    p.fill("#buy", "rice"); p.tap("[aria-label='Add it']"); p.tap("text=Empty it"); p.tap("dialog .btn.danger"); p.tap("text=Undo")
    check(len(book(p)["meta"]["shopping"]) == 2, "an emptied list can be brought back", str(book(p)["meta"]["shopping"]))

    p.js("import('./js/cook.js').then((c) => c.newTimerSheet())"); p.wait("document.querySelector('dialog [aria-label=\"Timer name\"]')")
    p.fill("[aria-label='Timer name']", "Oven"); p.tap("dialog .btn.primary"); time.sleep(0.4); p.tap(".timer-strip")
    ends = "JSON.parse(localStorage.getItem('handed-down:timers')).map((t) => [t.name, t.endAt])"
    was = p.js(ends); p.tap("text=Remove"); p.see("Oven timer removed"); p.shot(SHOTS / "61-timer-removed.png")
    check(p.js(ends) == [], "a timer can be removed"); p.tap("dialog .timer-gone button")
    check(p.js(ends) == was, "and put back with the same end time", str(p.js(ends)))
    p.tap("dialog .timer-tools .btn:last-child"); p.tap("text=Close")

    visit("paste"); p.fill("#paste-box", PASTED); p.tap("text=Sort it out"); p.tap(".check.ingredient li:nth-child(1) .check-text")
    p.fill("dialog textarea", "3 cups oat flour"); p.tap("text=Save this line"); time.sleep(0.8); back(p); p.see("Paste a recipe"); p.tap("text=Sort it out")
    check("3 cups oat flour" in p.text(), "going back to the pasted words keeps the lines she fixed")
    visit(""); p.tap("text=Throw away"); p.tap("dialog .btn.danger"); time.sleep(0.4); visit("paste")
    check(value("#paste-box") == "", "and throwing it away clears the box")

    visit("more/groups"); p.fill(".group-row input", "Suppers"); p.tap("text=Back"); time.sleep(0.5)
    check(book(p)["meta"]["groups"][0]["name"] == "Suppers", "a new group name is kept", str(book(p)["meta"]["groups"]))
    visit("more/pdf"); p.fill("#pdf-words", "For the kids"); p.tap("text=Back"); time.sleep(0.5)
    check(book(p)["meta"]["profile"]["dedication"] == "For the kids", "so are the words for the cover")
    check(not p.errors, "no errors on Pearl's phone", str(p.errors))
    p.quit()


def main():
    srv = Server()
    draw = Phone("artist")
    pics = pictures.make(draw, TMP)
    draw.quit()
    try:
        p = first_run(srv)
        p.home = srv.url
        add_by_hand(p, pics)
        scaling(p)
        paste(p)
        card(p, pics)
        finding(p)
        forgiving(p)
        cooking(p)
        turned_out(p, pics)
        unwrap(srv, extras(p))
        looks(p)
        nothing_lost(srv, pics)
        first_day(srv)
        said_aloud(srv)
        by_message(srv)
        new_day(srv)
        sideways(srv)
        q = sharing(p, srv, pics)
        check(not p.errors, "no errors on Ruby's phone", str(p.errors))
        check(not [u for u in p.requests + q.requests if not u.startswith((srv.url, "blob:", "data:", "about:"))], "nothing is ever sent to another website", str([u for u in p.requests if not u.startswith(srv.url)][:5]))
        r = backups(p, srv)
        r.home = srv.url
        cookbook(r, pics)
        offline(r, srv)
        check(not q.errors, "no errors on June's phone", str(q.errors))
        check(not [e for e in r.errors if "ERR_INTERNET_DISCONNECTED" not in e and "ERR_CONNECTION_REFUSED" not in e], "no errors on the replacement phone", str(r.errors))
    except Exception:
        traceback.print_exc()
        bad.append("stopped early")
        for x in list(Phone.everyone):
            try:
                x.shot(SHOTS / f"stopped-{x.name}.png")
                print(x.name, x.js("location.hash"), json.dumps(x.text()[:400]), x.errors)
            except Exception as e:  # noqa: BLE001
                print(x.name, e)
    finally:
        for x in list(Phone.everyone):
            x.quit()
        try:
            srv.stop()
        except Exception:  # noqa: BLE001
            pass
    print(f"\n{good} checks right, {len(bad)} wrong")
    for b in bad:
        print(" -", b)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
