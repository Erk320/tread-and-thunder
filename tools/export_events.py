"""Makes the pictures of the battlefield events with the web version's drawing kit.
Run from the project folder:  python tools/export_events.py   then open http://127.0.0.1:8765/ in a browser and wait until the title says "done".
Only listens on this computer, and only writes to game/art/events, the ground pictures of the Frontline map and the "events" part of game/data/art.json."""
import http.server
import json
import re

GAME = "game/"
ALLOWED = re.compile(r"art/(events/[a-z0-9_]+\.png|ground/frontline_\d_\d\.webp)")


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
    return s.replace("</body>", "<script>addEventListener('load', () => setTimeout(async () => { __TT.App.frame = () => {}; __TT.inside(await (await fetch('/events-art.js')).text()); }, 900));</script></body>")


class Server(http.server.BaseHTTPRequestHandler):
    def reply(self, code, body=b"", kind="text/plain"):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/":
            self.reply(200, page().encode(), "text/html; charset=utf-8")
        elif self.path == "/events-art.js":
            self.reply(200, open("web-version/tools/events-art.js", "rb").read(), "text/javascript; charset=utf-8")
        elif re.fullmatch(r"/ground/frontline_\d_\d\.webp", self.path):
            self.reply(200, open(GAME + "art" + self.path, "rb").read(), "image/webp")
        else:
            self.reply(404)

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        if self.path == "/meta":
            f = GAME + "data/art.json"
            j = json.load(open(f, encoding="utf8"))
            j["events"] = json.loads(body)
            json.dump(j, open(f, "w", encoding="utf8", newline="\n"), indent=1, ensure_ascii=False)
            return self.reply(200)
        name = self.path[len("/save/"):]
        if not self.path.startswith("/save/") or not ALLOWED.fullmatch(name):
            return self.reply(403)
        open(GAME + name, "wb").write(body)
        self.reply(200)

    def log_message(self, *a):
        pass


print("open http://127.0.0.1:8765/")
http.server.HTTPServer(("127.0.0.1", 8765), Server).serve_forever()
