"""Builds the Firefox and Chrome packages from extension/ into dist/."""
import json, os, shutil, zipfile
import cairosvg
root = os.path.dirname(os.path.abspath(__file__)); src = f"{root}/extension"; out = f"{root}/dist/chrome"
m = json.load(open(f"{src}/manifest.json")); v = m["version"]
shutil.rmtree(out, ignore_errors=True); shutil.copytree(src, out)
os.remove(f"{out}/icons/icon.svg")
for n in (16, 32, 48, 128):
    cairosvg.svg2png(url=f"{src}/icons/icon.svg", write_to=f"{out}/icons/{n}.png", output_width=n, output_height=n)
icons = {str(n): f"icons/{n}.png" for n in (16, 32, 48, 128)}
c = {
    "manifest_version": 3, "name": m["name"], "version": v, "description": "__MSG_storeDescription__",
    "default_locale": "en", "minimum_chrome_version": "116", "icons": icons,
    "permissions": ["storage"], "host_permissions": [p for p in m["permissions"] if p.startswith("https")],
    "background": {"service_worker": "worker.js"}, "content_scripts": m["content_scripts"], "options_ui": m["options_ui"],
    "action": {"default_title": m["browser_action"]["default_title"], "default_icon": icons, "default_popup": "popup.html"},
}
json.dump(c, open(f"{out}/manifest.json", "w"), indent=2)
open(f"{out}/worker.js", "w").write('"use strict";\nimportScripts("core.js", "background.js");\n')
# Chrome allows 132 characters for the description
for l in os.listdir(f"{out}/_locales"):
    p = f"{out}/_locales/{l}/messages.json"; d = json.load(open(p))
    d["storeDescription"] = {"message": d["extDescription"]["message"].split(". ")[0] + "."}
    assert len(d["storeDescription"]["message"]) <= 132, (l, len(d["storeDescription"]["message"]))
    json.dump(d, open(p, "w"), ensure_ascii=False, indent=2)
def pack(folder, target):
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
        for d, _, fs in os.walk(folder):
            for f in sorted(fs): z.write(f"{d}/{f}", os.path.relpath(f"{d}/{f}", folder))
os.makedirs(f"{root}/dist", exist_ok=True)
pack(src, f"{root}/dist/lidl-firefox-{v}.zip"); pack(src, f"{root}/dist/lidl-firefox-{v}-unsigned.xpi")
pack(out, f"{root}/dist/lidl-chrome-{v}.zip")
