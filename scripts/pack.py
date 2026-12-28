#!/usr/bin/env python3
"""Baut eine saubere, Chrome-Web-Store- und Edge-Add-ons-fertige ZIP-Datei in dist/.

manifest.json liegt direkt im Wurzelverzeichnis der ZIP; Entwicklungsdateien
(tests/, demo/, assets/, README, Skripte) werden ausgeschlossen.

Aufruf:
    python3 scripts/pack.py [Ausgabepfad]
"""
import json, pathlib, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
INCLUDE = (
    "manifest.json",
    "history.html",
    "app.js",
    "background.js",
    "db.js",
    "i18n.js",
    "safe.js",
    "settings.js",
    "tree.js",
    "wrapped.js",
    "style.css",
    "skins.css",
    "_locales",
    "fonts",
    "icons/icon-16.png",
    "icons/icon-32.png",
    "icons/icon-48.png",
    "icons/icon-128.png",
)

manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
version = manifest["version"]
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist" / f"tachyon-{version}.zip"
out.parent.mkdir(parents=True, exist_ok=True)

files = []
for rel in INCLUDE:
    path = ROOT / rel
    if not path.exists():
        sys.exit(f"Fehlende Datei: {rel}")
    if path.is_dir():
        files.extend(sorted(p for p in path.rglob("*") if p.is_file() and p.name != ".DS_Store"))
    else:
        files.append(path)

with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for path in files:
        zf.write(path, path.relative_to(ROOT).as_posix())

print(f"{out.relative_to(ROOT) if out.is_relative_to(ROOT) else out} ({len(files)} Dateien, {out.stat().st_size:,} Bytes)")
