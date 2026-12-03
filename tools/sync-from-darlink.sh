#!/bin/bash
# Copy the Darlink app's frontend into this GitHub Pages site.
#
#   tools/sync-from-darlink.sh <path to the Darlink repo> [git ref, default: main]
#
# Takes the committed frontend/ of that ref (uncommitted edits are ignored), puts it at the
# root of this repo, and loads darlink-pages.js first in every HTML page so the app's /api
# calls go to the live server. Review with `git status`, then commit and push.
set -euo pipefail

SRC=${1:?usage: tools/sync-from-darlink.sh <path to Darlink repo> [ref]}
REF=${2:-main}
SITE=$(cd "$(dirname "$0")/.." && pwd)

git -C "$SRC" rev-parse --verify --quiet "$REF^{commit}" >/dev/null || { echo "unknown ref: $REF"; exit 1; }
COMMIT=$(git -C "$SRC" rev-parse --short "$REF^{commit}")

# Clear the previous copy, keep this repo's own files.
find "$SITE" -mindepth 1 -maxdepth 1 \
  ! -name .git ! -name tools ! -name README.md ! -name CNAME ! -name backend.json \
  -exec rm -rf {} +

# frontend/README.md (how to run it locally) and vercel.json do not apply here
git -C "$SRC" archive "$REF" frontend \
  | tar -x -C "$SITE" --strip-components=1 --exclude frontend/README.md --exclude frontend/vercel.json

cp "$SITE/tools/darlink-pages.js" "$SITE/darlink-pages.js"
touch "$SITE/.nojekyll"

python3 - "$SITE" "$REF" "$COMMIT" <<'PY'
import json, pathlib, re, sys, datetime
site, ref, commit = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
tag = '<script src="/darlink-pages.js?v=%s"></script>' % commit
head = re.compile(r"<head(\s[^>]*)?>", re.I)
count = 0
for page in site.rglob("*.html"):
    if ".git" in page.parts or "tools" in page.parts or "vendor" in page.parts:
        continue
    text = page.read_text(encoding="utf-8")
    text = re.sub(r'<script src="/darlink-pages\.js[^"]*"></script>', "", text)
    new, n = head.subn(lambda m: m.group(0) + tag, text, count=1)
    if n:
        page.write_text(new, encoding="utf-8")
        count += 1

redirect = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Darlink</title>
<meta http-equiv="refresh" content="0; url=/landing-v14.html">
<link rel="canonical" href="/landing-v14.html">
<script>location.replace("/landing-v14.html" + location.search + location.hash);</script>
</head>
<body><a href="/landing-v14.html">Darlink</a></body>
</html>
"""
(site / "index.html").write_text(redirect, encoding="utf-8")
# short paths the server's nginx used to offer
for path, target in (("v14", "/landing-v14.html"), ("app", "/app.html")):
    (site / path).mkdir(exist_ok=True)
    (site / path / "index.html").write_text(redirect.replace("/landing-v14.html", target), encoding="utf-8")
# unknown paths go to the app, like the server's `location / { return 302 /app.html; }`
(site / "404.html").write_text(redirect.replace("/landing-v14.html", "/app.html"), encoding="utf-8")

(site / "version.json").write_text(json.dumps({
    "source": "Darlink frontend",
    "ref": ref,
    "commit": commit,
    "synced": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
}, indent=2) + "\n", encoding="utf-8")
print(f"synced {ref} @ {commit}: loader added to {count} pages")
PY
