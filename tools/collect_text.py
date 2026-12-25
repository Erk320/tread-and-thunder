"""Collects every text of the game in game/text/strings.csv, so it can be translated in one place.
The English text itself is the key. Existing translations are kept. Run from the project folder:  python tools/collect_text.py [--check]"""
import csv
import glob
import json
import re
import sys

FILE = "game/text/strings.csv"
found = {}


def add(t):
    if t and re.search("[A-Za-z]{2}", t):
        found[t] = True


for f in sorted(glob.glob("game/*.gd")):
    s = open(f, encoding="utf8").read()
    for m in re.finditer(r'\btr_?\("((?:[^"\\]|\\.)*)"', s):
        add(m[1])
    for m in re.finditer(r"^const (?:HINTS|LESSON_KEYS|LESSON_PAD) := \{[\s\S]*?\}", s, re.M):
        for t in re.findall(r'"((?:[^"\\]|\\.)*)"', m[0]):
            add(t)
    if f.endswith(("menu.gd", "hud.gd")):  # lists whose entries go through tr() later
        for m in re.finditer(r"^const (?:MULTI|STREAK|LEVEL_NAMES|LEVEL_TEXT|AWARDS|ALARMS|USES|GO_LINES|FREE_LINES|EVENT_NAMES|FOUND|AWAKE|WORKING|GATES|SPECIAL|HARDNESS|TIERS|UPGRADES)\b.*$|^\s+for l in \[\[[\s\S]*?\]\]:", s, re.M):
            for t in re.findall(r'"((?:[^"\\]|\\.)*)"', m[0]):
                add(t)
        for m in re.finditer(r"^const CREDITS := [\s\S]*?\]\]", s, re.M):
            for t in re.findall(r'"((?:[^"\\]|\\.)*)"', m[0]):
                add(t)
        for t in re.findall(r'"(%d(?:th|st|nd|rd))"', s):
            found[t] = True
data = lambda n: json.load(open(f"game/data/{n}.json", encoding="utf8"))
tanks = data("tanks")
for t in tanks["tanks"].values():
    for k in ("name", "desc", "abilityName"):
        add(t.get(k))
for t in tanks["ability_text"].values():
    add(t)
for t in [*tanks["roles"].values(), tanks["role_tips"], data("frontline")["zone_perks"]]:
    for v in t.values():
        add(v)
for t in tanks["skins"]:
    add(t["name"]); add(t.get("from"))
progress = data("progress")
for t in progress["ranks"]:
    add(t)
for look in progress["looks"].values():
    add(look["name"])
    for o in look["options"]:
        add(o[0])
for m in data("missions")["missions"]:
    for k in ("name", "brief", "teaches"):
        add(m.get(k))
    add(m["bonus"].get("text"))
    for s in m["steps"]:
        add(s["goal"])
    for who, text in [l for s in m["steps"] for l in s.get("say", [])] + m.get("end", []):
        add(who); add(text)
for t in data("items")["powerups"].values():
    add(t["name"]); add(t["desc"])
lines = data("bots")["lines"]
for k, v in lines.items():
    for t in (v.values() if isinstance(v, dict) else v):
        add(t)
for f in sorted(glob.glob("game/data/maps/*.json")):
    m = json.load(open(f, encoding="utf8"))
    add(m["name"]); add(m["blurb"])
    for z in m.get("zones", []):
        add(z["n"])
    for p in m.get("pois", []):
        add(p["name"])
surv, runs = data("survival"), data("runs")
for t in [*surv["machines"].values(), *runs["machines"].values()]:
    add(t["name"]); add(t.get("tip"))
for t in [*surv["waves"], *surv["late_wave_themes"], *surv["rarity"].values()]:
    add(t["n"])
for t in surv["modules"].values():
    add(t["name"])
    for v in t["text"]:
        add(v)
for t in [*surv["synergies"], *surv["armory"].values()]:
    add(t["n"]); add(t["d"])
    for v in t.get("lv", []):
        add(v)
for t in runs["abilities"].values():
    add(t["name"]); add(t["text"])
    for v in t.values():
        if isinstance(v, list):
            for w in v:
                if isinstance(w, str):
                    add(w)
for t in runs["bosses"]["returns"].values():
    add(t["name"]); add(t["tip"])
for t in [*runs["events"].values(), *runs["prototypes"].values()]:
    for k in ("name", "alarm", "go", "over", "hint", "won", "lost", "text"):
        add(t.get(k))

old, head = {}, ["keys", "en"]
try:
    rows = list(csv.reader(open(FILE, encoding="utf8", newline="")))
    head = rows[0]
    old = {r[0]: r for r in rows[1:]}
except FileNotFoundError:
    pass
missing = [t for t in found if t not in old]
if "--check" in sys.argv:
    print("texts missing in strings.csv:", missing or "none")
    sys.exit(bool(missing))
with open(FILE, "w", encoding="utf8", newline="") as f:
    w = csv.writer(f, lineterminator="\n")
    w.writerow(head)
    for t in found:
        w.writerow(old.get(t) or [t, t] + [""] * (len(head) - 2))
print(len(found), "texts,", len(missing), "new")
