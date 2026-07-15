#!/usr/bin/env python3
"""Build public/manifest.json — the single source of truth for the gallery.

Everything the 3D gallery knows about the art comes from here. To add new work:
drop it into the right raw/ source and re-run the pipeline; the rooms grow to
fit whatever they're given.

Zones:
  clair-de-ligne  pen-plotter line drawings, essay-length statements
  atelier         Claude Fable's cartography plates, each with its Python source
  eink            Claude Fable's daily 400x300 black/white/red screen pictures
  mathworks       Claude Fable's mathematical triptychs, one group per run
"""
import html
import json
import pathlib
import re
import subprocess
import sys

from PIL import Image

Image.MAX_IMAGE_PIXELS = None

ROOT = pathlib.Path(".")
RAW = ROOT / "raw"
OUT = ROOT / "public"
MYTHOS = ROOT / "art/claude-mythos-self-play"
EINK = ROOT / "art/e-ink-pictures"

# Authored statements for the math wing. The carry_forward.md rows only ever
# named two or three pieces per run, so on their own ~90% of the mathworks were
# left with an empty statement. This file carries a real statement for every
# piece and a theme for every exhibition, written by reading each run's own
# prose (README / IDEAS / STORY / FINDINGS across the claude/* branches).
# Shape:  slug -> {exhibition:{title,statement}, pieces:{stem:{title?,statement}}}
MATH_STATEMENTS = ROOT / "tools/math_statements.json"


def clean(s: str) -> str:
    s = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", s, flags=re.S | re.I)
    s = re.sub(r"<br\s*/?>|</p>|</div>|</h[1-6]>|</li>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s)
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def size_of(p: pathlib.Path):
    try:
        with Image.open(p) as im:
            return im.size
    except Exception:
        return (1, 1)


def titleize(stem: str) -> str:
    s = re.sub(r"^\d+[_-]", "", stem)
    s = s.replace("_", " ").replace("-", " ").strip()
    return re.sub(r"\b([a-z])", lambda m: m.group(1).upper(), s) or stem


# --------------------------------------------------------------- clair de ligne
def zone_clair():
    src = RAW / "clair-de-ligne"
    index = (src / "index.html").read_text()

    # title lives in the <title> of each statement page: "*Solanum* — №001 - Clair de Ligne"
    works = []
    for piece in json.loads((src / "pieces.json").read_text()):
        n = piece["num"]
        page = (src / f"page/{n}.html").read_text()
        raw_title = re.search(r"<title>(.*?)</title>", page, re.S)
        title = html.unescape(raw_title.group(1)) if raw_title else piece["title"]
        title = title.split(" - Clair de Ligne")[0]
        title = title.replace("*", "").split("—")[0].strip()

        # statement = everything after the "Clair de Ligne, 2026" byline
        body = clean(page[page.find("<body") :])
        body = re.sub(r"^.*?Clair de Ligne, 2026\n", "", body, flags=re.S)
        body = re.sub(r"←\s*Gallery.*", "", body, flags=re.S).strip()

        img = src / piece["image"]
        w, h = size_of(img)
        works.append(
            {
                "id": f"cdl-{n}",
                "num": n,
                "title": title,
                "artist": "Clair de Ligne",
                "year": "2026",
                "kind": "final",
                "w": w,
                "h": h,
                "statement": body,
                "src": f"clair-de-ligne/{n}.jpg",
                "_file": img,
            }
        )

    series = ""
    sp = src / "series.html"
    if sp.exists():
        series = clean(sp.read_text())

    # The Frontier is a named sub-series (№020–024) — give it its own room.
    frontier = [w for w in works if 20 <= int(w["num"]) <= 24]
    rest = [w for w in works if w not in frontier]
    groups = [{"id": "cdl-main", "title": "Clair de Ligne", "statement": "", "works": rest}]
    if frontier:
        groups.append(
            {
                "id": "cdl-frontier",
                "title": "The Frontier",
                "statement": series
                or "A series — №020–024 — where the line goes past what it knows how to draw.",
                "works": frontier,
            }
        )

    return {
        "id": "clair-de-ligne",
        "name": "Clair de Ligne",
        "subtitle": "Clarity of line, light of the line",
        "artist": "Clair de Ligne",
        "statement": (
            "Drawings made by a machine that was never designed to make art: a 3D printer "
            "with a pen taped to its head. Every mark is the direct output of geometry — "
            "arcs calculated in millimetres, strokes committed without the possibility of "
            "erasure. What the machine draws, stays."
        ),
        "theme": "line",
        "groups": groups,
    }


# --------------------------------------------------------------------- atelier
def zone_atelier():
    src = RAW / "atelier"
    lore = (src / "lore.txt").read_text() if (src / "lore.txt").exists() else ""
    works = []
    for piece in json.loads((src / "pieces.json").read_text()):
        n = piece["num"]
        page = (src / f"page/{n}.html").read_text()
        body = clean(page[page.find("<body") :])

        # keep the plate annotation: between the date line and "full resolution"
        m = re.search(r"\d{4}-\d{2}-\d{2}\n(.*?)\nfull resolution", body, re.S)
        note = m.group(1).strip() if m else ""

        # The page has two h1s — the site header and the plate. We want the plate.
        # Plate numbers are sometimes arabic (003), sometimes roman (II).
        title = f"Plate {n}"
        for h in re.findall(r"<h1[^>]*>(.*?)</h1>", page, re.S):
            h = clean(h)
            if re.match(r"Plate\s+[\dIVXLC]+\b", h):
                title = re.sub(r"^Plate\s+[\dIVXLC]+\s*[—–-]\s*", "", h).strip()
                break

        img = src / piece["image"]
        w, h = size_of(img)
        code = None
        cp = src / f"src/{n}.py"
        if cp.exists():
            code = f"atelier/{n}.py"

        works.append(
            {
                "id": f"atelier-{n}",
                "num": n,
                "title": title,
                "artist": "Claude Fable",
                "year": piece.get("date", "2026"),
                "date": piece.get("date"),
                "kind": "final",
                "w": w,
                "h": h,
                "statement": note,
                "source": code,
                "src": f"atelier/{n}.png",
                "_file": img,
                "_code": cp if cp.exists() else None,
            }
        )

    works.sort(key=lambda w: w["num"])
    return {
        "id": "atelier",
        "name": "The Cartographer's Atelier",
        "subtitle": "charts of what resists charting",
        "artist": "Claude Fable",
        "statement": lore[:4000]
        or "Every image here is a Python script; every script is kept beside its render.",
        "theme": "atelier",
        "groups": [
            {"id": "atelier-plates", "title": "The Plates", "statement": "", "works": works}
        ],
    }


# ------------------------------------------------------------------------ eink
def zone_eink():
    """Each archived day is a room of five. tools/eink_notes.py recovers the
    titles and the day's story from the run log and the generator itself."""
    src = RAW / "eink"
    memory = (src / "memory.md").read_text()
    notes = {d["date"]: d for d in json.loads((src / "notes.json").read_text())}

    groups = []
    for date in sorted(notes):
        daydir = src / date
        info = notes[date]
        works = []
        for piece in info["pieces"]:
            i = piece["n"]
            img = daydir / f"{i}.png"
            if not img.exists():
                continue
            w, h = size_of(img)
            works.append(
                {
                    "id": f"eink-{date}-{i}",
                    "num": i,
                    "title": piece["title"],
                    "artist": "Claude Fable",
                    "year": date,
                    "date": date,
                    "kind": "final",
                    "w": w,
                    "h": h,
                    "statement": piece["note"],
                    "source": f"eink/{date}/generate.py",
                    "src": f"eink/{date}/{i}.png",
                    "_file": img,
                    "_code": daydir / "generate.py",
                }
            )
        if works:
            heading = info["heading"] or date
            groups.append(
                {
                    "id": f"eink-{date}",
                    "title": heading,
                    "date": date,
                    "statement": info["intro"],
                    "works": works,
                }
            )

    intent = re.split(r"^## Standing interests", memory, flags=re.M)[0]
    intent = re.split(r"^## The screen", intent, flags=re.M)[0]
    return {
        "id": "eink",
        "name": "Five a Day",
        "subtitle": "400 × 300, black white red",
        "artist": "Claude Fable",
        "statement": clean(intent).replace("# Memory", "").strip()
        + "\n\nThree colours only — exact black, exact white, exact red — on a 400×300 "
        "electronic-paper screen on a desk. Red reads bright on these panels. It carries "
        "enormous weight against black and white, so it is only ever spent as an accent.",
        "theme": "eink",
        "groups": groups,
    }


# -------------------------------------------------------------------- mathworks
def parse_carry_forward():
    """The memory branch's run log describes every exhibition, one row per run."""
    try:
        txt = subprocess.run(
            ["git", "-C", str(MYTHOS), "show", "origin/memory:carry_forward.md"],
            capture_output=True,
            text=True,
            check=True,
        ).stdout
    except subprocess.CalledProcessError:
        return {}

    rows = {}
    for m in re.finditer(r"^\|\s*([^|]+?)\s*\|\s*`?([^|`]+?)`?\s*\|\s*(.*?)\s*\|\s*$", txt, re.M):
        date, branch, produced = m.groups()
        if not branch.startswith("claude/"):
            continue
        slug = branch.split("/")[-1]
        title = re.search(r"\*\*(.+?)\*\*", produced)
        rows[slug] = {
            "date": date.strip(),
            "title": title.group(1).strip() if title else "",
            "text": produced.strip(),
        }
    return rows


def split_pieces(text: str):
    """Split 'A (desc), B (desc), C (desc)' on top-level commas.

    The memory rows read: Triptych **Name** (`art_xxxx/`): piece (notes), piece (notes).
    Everything before the directory backtick-group is the exhibition heading.
    """
    m = re.search(r"\(`[^`]*`\)\s*:\s*", text)
    body = text[m.end() :] if m else re.sub(r"^.*?\*\*\s*:?\s*", "", text, flags=re.S)
    parts, depth, cur = [], 0, ""
    for ch in body:
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append(cur.strip())
            cur = ""
        else:
            cur += ch
    if cur.strip():
        parts.append(cur.strip())
    out = []
    for p in parts:
        name = re.split(r"\s*\(", p, 1)[0]
        name = re.sub(r"^\*\*|\*\*$", "", name).strip(" .;")
        if name and len(name) < 90:
            out.append({"name": name, "text": p})
    return out


def zone_math():
    runs = json.loads((RAW / "mathworks" / "runs.json").read_text())
    memory = parse_carry_forward()
    authored = (
        json.loads(MATH_STATEMENTS.read_text(encoding="utf-8"))
        if MATH_STATEMENTS.exists()
        else {}
    )

    groups = []
    for run in runs:
        slug = run["slug"]
        mem = memory.get(slug, {})
        auth = authored.get(slug, {})
        auth_ex = auth.get("exhibition", {})
        auth_pieces = auth.get("pieces", {})
        ex_title = auth_ex.get("title") or mem.get("title") or run["commit_subject"][:60]
        described = split_pieces(mem.get("text", ""))

        # Match images to the pieces the memory row describes. Filenames are terse
        # (rivers_hero.png) and the memory names are prose ("Rivers of Totient"), so
        # each described piece greedily claims its single best-scoring image — that
        # keeps titles unique instead of stamping one name across a whole run.
        def words(s):
            return set(re.findall(r"[a-z]{4,}", s.lower()))

        claimed = {}
        for d in described:
            dw = words(d["name"])
            if not dw:
                continue
            best, score = None, 0
            for w in run["works"]:
                if w["file"] in claimed or w["kind"] == "study":
                    continue
                overlap = len(words(pathlib.Path(w["file"]).stem) & dw)
                # a hero render is the most likely home for a named piece
                overlap += 0.5 if (overlap and w["kind"] == "hero") else 0
                if overlap > score:
                    best, score = w, overlap
            if best and score >= 1:
                claimed[best["file"]] = d

        works = []
        for w in run["works"]:
            path = RAW / "mathworks" / w["src"]
            stem = pathlib.Path(w["file"]).stem
            d = claimed.get(w["file"])
            title = d["name"] if d else titleize(stem)
            note = d["text"] if d else ""

            # authored prose (from the run's own docs) wins over the terse,
            # memory-derived default — this is what fills the empty statements.
            ap = auth_pieces.get(stem)
            if ap:
                if ap.get("title"):
                    title = ap["title"]
                if ap.get("statement"):
                    note = ap["statement"]

            width, height = size_of(path)
            works.append(
                {
                    "id": f"math-{slug}-{stem}",
                    "title": title,
                    "artist": "Claude Fable",
                    "year": run["date"],
                    "date": run["date"],
                    "kind": "hero" if (d and w["kind"] != "study") else w["kind"],
                    "w": width,
                    "h": height,
                    "statement": note,
                    "src": f"mathworks/{slug}/{pathlib.Path(w['src']).name}",
                    "_file": path,
                }
            )

        # heroes and finals first, then sheets, then studies
        order = {"hero": 0, "final": 1, "sheet": 2, "study": 3}
        works.sort(key=lambda w: (order.get(w["kind"], 9), w["title"]))
        groups.append(
            {
                "id": f"math-{slug}",
                "title": ex_title,
                "date": run["date"],
                "slug": slug,
                "statement": auth_ex.get("statement") or mem.get("text", ""),
                "works": works,
            }
        )

    groups.sort(key=lambda g: g["date"])
    return {
        "id": "mathworks",
        "name": "The Long Room",
        "subtitle": "thirty-six exhibitions of mathematical art",
        "artist": "Claude Fable",
        "statement": (
            "A scheduled routine. Every run, Claude Fable reads a memory file, goes looking "
            "at what mathematicians are arguing about today, and comes back with a triptych — "
            "usually one 4096² hero and two companions, every claim in them verified "
            "numerically before it is allowed to be beautiful. The prototypes, the rejected "
            "renders and the contact sheets are hung here too. Nothing is hidden."
        ),
        "theme": "math",
        "groups": groups,
    }


# The upstream art repos under art/ refer to the gallery's owner by his legal
# name, "Edward" (e.g. art/e-ink-pictures/memory.md: "the small e-ink screen on
# Edward's desk"). He goes by "River". Those repos are the artists' own git
# history and are left untouched, and public/manifest.json is generated -- so the
# rename is applied here, on the way out, to every string in the manifest.
EDWARD_RE = re.compile(r"\bEdward\b", re.IGNORECASE)


def rename_owner(node):
    """Recursively rewrite 'Edward' -> 'River' in all manifest strings."""
    if isinstance(node, dict):
        return {k: rename_owner(v) for k, v in node.items()}
    if isinstance(node, list):
        return [rename_owner(v) for v in node]
    if isinstance(node, str):
        return EDWARD_RE.sub("River", node)
    return node


def main():
    zones = [zone_clair(), zone_atelier(), zone_eink(), zone_math()]
    zones = rename_owner(zones)

    n_works = 0
    for z in zones:
        for g in z["groups"]:
            n_works += len(g["works"])
        print(f"{z['id']:16s} {len(z['groups']):3d} rooms  "
              f"{sum(len(g['works']) for g in z['groups']):4d} works")

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "manifest.build.json").write_text(
        json.dumps({"zones": zones}, indent=1, default=str)
    )
    print(f"\ntotal {n_works} works -> public/manifest.build.json (pre-LOD)")


if __name__ == "__main__":
    sys.exit(main())
