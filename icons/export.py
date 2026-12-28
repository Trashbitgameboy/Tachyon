#!/usr/bin/env python3
"""Exportiert icon.svg als icon-16/32/48/128.png mit transparentem Hintergrund.

Nutzt das installierte Chrome oder Edge, weitere Pakete sind nicht nötig:
    python3 icons/export.py [Pfad zum Browser]
"""
import base64, json, pathlib, re, shutil, subprocess, sys, tempfile

SIZES = (16, 32, 48, 128)
HERE = pathlib.Path(__file__).resolve().parent
BROWSERS = (
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "google-chrome", "chromium", "microsoft-edge",
)
browser = next((path for path in (*sys.argv[1:2], *BROWSERS) if shutil.which(path)), None)
if not browser:
    sys.exit("Kein Chrome oder Edge gefunden. Pfad bitte als Argument angeben.")

svg = base64.b64encode((HERE / "icon.svg").read_bytes()).decode()
page = """<body><script>
const image = new Image();
image.onload = () => {
  document.body.dataset.png = SIZES.map(size => {
    const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
    canvas.getContext("2d").drawImage(image, 0, 0, size, size);
    return canvas.toDataURL().split(",")[1];
  }).join(" ");
};
image.src = "data:image/svg+xml;base64,SVG";
</script>""".replace("SIZES", json.dumps(SIZES)).replace("SVG", svg)

folder = tempfile.mkdtemp()
try:
    file = pathlib.Path(folder, "icon.html")
    file.write_text(page, encoding="utf-8")
    html = subprocess.run([browser, "--headless", "--disable-gpu", f"--user-data-dir={folder}/profile",
                           "--virtual-time-budget=3000", "--dump-dom", file.as_uri()],
                          capture_output=True, text=True, timeout=60).stdout
finally:
    shutil.rmtree(folder, ignore_errors=True)
found = re.search(r'data-png="([^"]+)"', html)
if not found:
    sys.exit("Der Browser hat keine Bilder geliefert.")
for size, data in zip(SIZES, found[1].split()):
    target = HERE / f"icon-{size}.png"
    target.write_bytes(base64.b64decode(data))
    print(target.name)
