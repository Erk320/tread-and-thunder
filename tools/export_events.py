"""Makes the pictures of the events with the web version's drawing kit.
Run from the project folder, then open http://127.0.0.1:8765/ in a browser and wait until the title says "done".
  python tools/export_events.py       the Frontline events: game/art/events, that map's ground and the "events" part of game/data/art.json
  python tools/export_events.py run   the Survival runs: game/art/run, the new machines and the "run" part of art.json   (add ?only=kite,lever to the address for a few)
  python tools/export_events.py maps  the seven maps for free for all and team deathmatch: grounds, three landscapes, and the things that can be used   (?only=dunes or pics or themes)
Only listens on this computer, and only writes to those places."""
import http.server
import json
import re
import os
import sys

RUN = "run" in sys.argv
MAPS = "maps" in sys.argv
IDS = "dunes|frost|foundry|monsoon|switchyard|breakwater|glasshouse"
GAME = "game/"
NEW = "stowaway|stormcaller|kite|lurker|burrower|railguard|engine|wagon|warden|basilisk|generator|mirror|truck|post|nest|bastion|colossus"
ALLOWED = re.compile(rf"art/(arena/[a-z0-9_]+\.png|structs/fountain_2x2_0(_n)?\.png|themes/(yard|harbour|garden)/[a-z0-9_]+\.(png|webp)|ground/({IDS})_[a-z0-9_]+\.(png|webp))" if MAPS else rf"art/(run/[a-z0-9_]+\.png|machines/({NEW})/[a-z0-9_]+\.png)" if RUN else r"art/(events/[a-z0-9_]+\.png|ground/frontline_\d_\d\.webp)")


def page():
    s = open("web-version/dist/tread-and-thunder.html", encoding="utf8").read()

    def patch(a, b):
        nonlocal s
        assert s.count(a) == 1, (s.count(a), a)
        s = s.replace(a, b)
    patch("drop() { this.C = this.nx = this.ny = this.nz = this.ao = null; }", "drop() {}")
    patch("    c.uw = this.uw; c.uh = this.uh;\n    return c;\n  }\n  drop()", "    c.uw = this.uw; c.uh = this.uh; c.sculpt = this;\n    return c;\n  }\n  drop()")
    patch("window.__TT = {", "function drawPlaneReady() { const c = makeCanvas(8, 8).getContext('2d'); drawPlane(c, 0, 0, 0); }\nwindow.__TT = { inside: (code) => eval(code),")
    # buildings in world.bare throw no shadow
    patch("  const steps = Math.ceil(maxH / Q), sm =", "  for (const s of w.bare || []) for (let y = s.ty * CT; y < (s.ty + s.h) * CT; y++) for (let x = s.tx * CT; x < (s.tx + s.w) * CT; x++) HF[y * GW + x] = 0;\n  const steps = Math.ceil(maxH / Q), sm =")
    patch("const ao = clamp(1 - dWall[i] * Q / 26, 0, 1);", "const ao = (w.bare || []).some((s) => x > s.tx * CT - 8 && x < (s.tx + s.w) * CT + 8 && y > s.ty * CT - 8 && y < (s.ty + s.h) * CT + 8) ? 0 : clamp(1 - dWall[i] * Q / 26, 0, 1);")
    return s.replace("</body>", "<script>addEventListener('load', () => setTimeout(async () => { __TT.App.frame = () => {}; __TT.inside(await (await fetch('/events-art.js' + location.search)).text()); }, 900));</script></body>")


class Server(http.server.BaseHTTPRequestHandler):
    def reply(self, code, body=b"", kind="text/plain"):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] == "/":
            self.reply(200, page().encode(), "text/html; charset=utf-8")
        elif self.path.split("?")[0] == "/events-art.js":
            self.reply(200, open("web-version/tools/maps-art.js" if MAPS else "web-version/tools/run-art.js" if RUN else "web-version/tools/events-art.js", "rb").read(), "text/javascript; charset=utf-8")
        elif MAPS and re.fullmatch(rf"/maps/({IDS})\.json", self.path):
            self.reply(200, open(GAME + "data" + self.path, "rb").read(), "application/json")
        elif re.fullmatch(r"/ground/frontline_\d_\d\.webp", self.path):
            self.reply(200, open(GAME + "art" + self.path, "rb").read(), "image/webp")
        else:
            self.reply(404)

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        if self.path == "/meta":
            f = GAME + "data/art.json"
            j = json.load(open(f, encoding="utf8"))
            new = json.loads(body)
            if MAPS:
                j.setdefault("arena", {})["note"] = "things on the maps that can be used, made by tools/export_events.py maps"
                for k in ("arena", "structs", "plants", "ground"):
                    j[k].update(new[k])
                t = json.load(open(GAME + "data/themes.json", encoding="utf8"))
                t.update(new["themes"])
                json.dump(t, open(GAME + "data/themes.json", "w", encoding="utf8", newline="\n"), indent=1, ensure_ascii=False)
            elif RUN:  # pictures that were not made this time keep their old line
                j.setdefault("run", {})["note"] = "pictures of the Survival runs, made by tools/export_events.py run"
                j["run"].update(new["run"])
                j["machines"].update(new["machines"])
            else:
                j["events"] = new
            json.dump(j, open(f, "w", encoding="utf8", newline="\n"), indent=1, ensure_ascii=False)
            return self.reply(200)
        name = self.path[len("/save/"):]
        if not self.path.startswith("/save/") or not ALLOWED.fullmatch(name):
            return self.reply(403)
        os.makedirs(os.path.dirname(GAME + name), exist_ok=True)
        open(GAME + name, "wb").write(body)
        self.reply(200)

    def log_message(self, *a):
        pass


print("open http://127.0.0.1:8765/")
http.server.HTTPServer(("127.0.0.1", 8765), Server).serve_forever()
