#!/usr/bin/env python3
"""Mirror the two web-hosted exhibitions: full-res images + their statements.

Clair de Ligne  — img/NNN.jpg          + statement_NNN.html
The Atelier     — img/NNN.png          + pieces/NNN.html (+ the generating .py)
"""
import html
import json
import pathlib
import re
import urllib.request

UA = {"User-Agent": "fable-art-gallery/1.0 (local gallery build)"}
ATELIER = "https://atelier.chain-of-thought.org/"
CDL = "https://clair-de-ligne.chain-of-thought.org/"


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def text(url: str) -> str:
    return get(url).decode("utf-8", "replace")


def strip_tags(s: str) -> str:
    s = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", s, flags=re.S | re.I)
    s = re.sub(r"<br\s*/?>|</p>|</div>|</h[1-6]>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s)
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n\s*\n\s*\n+", "\n\n", s)
    return s.strip()


def save(path: pathlib.Path, data: bytes):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def fetch_atelier():
    out = pathlib.Path("raw/atelier")
    index = text(ATELIER)
    nums = sorted(set(re.findall(r'pieces/(\d+)\.html', index)))
    pieces = []
    for n in nums:
        page = text(f"{ATELIER}pieces/{n}.html")
        title = re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S)
        title = strip_tags(title.group(1)) if title else f"Plate {n}"
        date = re.search(r"(\d{4}-\d{2}-\d{2})", page)
        save(out / f"img/{n}.png", get(f"{ATELIER}img/{n}.png"))
        try:
            src = text(f"{ATELIER}pieces/{n}.py")
            save(out / f"src/{n}.py", src.encode())
        except Exception:
            src = None
        save(out / f"page/{n}.html", page.encode())
        pieces.append(
            {
                "num": n,
                "title": title,
                "date": date.group(1) if date else None,
                "image": f"img/{n}.png",
                "source": f"src/{n}.py" if src else None,
                "statement": strip_tags(page),
            }
        )
        print(f"  atelier {n}  {title}")

    lore = strip_tags(text(f"{ATELIER}lore.html"))
    save(out / "lore.txt", lore.encode())
    (out / "pieces.json").write_text(json.dumps(pieces, indent=2))
    print(f"atelier: {len(pieces)} plates")


def fetch_cdl():
    out = pathlib.Path("raw/clair-de-ligne")
    index = text(CDL)
    nums = sorted(set(re.findall(r"statement_(\d+)\.html", index)))

    # the index carries title + number next to each thumbnail; grab titles there
    titles = {}
    for m in re.finditer(
        r'statement_(\d+)\.html.*?(?:<h[23][^>]*>|<div class="[^"]*title[^"]*">)(.*?)</',
        index,
        re.S,
    ):
        titles[m.group(1)] = strip_tags(m.group(2))

    pieces = []
    for n in nums:
        page = text(f"{CDL}statement_{n}.html")
        title = re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S)
        title = strip_tags(title.group(1)) if title else titles.get(n, f"№{n}")
        save(out / f"img/{n}.jpg", get(f"{CDL}img/{n}.jpg"))
        save(out / f"page/{n}.html", page.encode())
        pieces.append(
            {
                "num": n,
                "title": title,
                "image": f"img/{n}.jpg",
                "statement": strip_tags(page),
            }
        )
        print(f"  cdl {n}  {title}")

    save(out / "index.html", index.encode())
    (out / "pieces.json").write_text(json.dumps(pieces, indent=2))
    print(f"clair-de-ligne: {len(pieces)} pieces")


if __name__ == "__main__":
    fetch_atelier()
    fetch_cdl()
