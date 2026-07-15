#!/usr/bin/env python3
"""Recover the story behind each day's five pictures.

memory.md is rewritten and pruned by the artist every run, so no single version
of it holds the whole run log. We walk every version in every branch's history
and keep the fullest surviving entry for each day.

Titles come from the day's generate.py, whose functions are named after the
pieces (image1_amanogawa -> "Amanogawa"); the memory entry supplies the prose.
"""
import json
import pathlib
import re
import subprocess

REPO = pathlib.Path("art/e-ink-pictures")
RAW = pathlib.Path("raw/eink")


def git(*args):
    return subprocess.run(
        ["git", "-C", str(REPO), *args], capture_output=True, text=True, check=True
    ).stdout


def harvest_memory():
    """Best (longest) run-log entry per date, across all versions of memory.md."""
    best = {}
    revs = git("log", "--all", "--format=%H", "--", "memory.md").split()
    for rev in revs:
        try:
            txt = git("show", f"{rev}:memory.md")
        except subprocess.CalledProcessError:
            continue
        for m in re.finditer(
            r"^###\s*(\d{4}-\d{2}-\d{2})\s*[—-]*\s*(.*?)$\n(.*?)(?=^###|\Z)",
            txt,
            re.S | re.M,
        ):
            date, heading, body = m.group(1), m.group(2).strip(), m.group(3).strip()
            entry = {"heading": heading, "body": body}
            if date not in best or len(body) > len(best[date]["body"]):
                best[date] = entry
    return best


TITLE_RE = re.compile(r"^def\s+image(\d)_([a-z0-9_]+)\s*\(", re.M)
# The batch scripts (one run drawing a whole week ahead) carry a DAYS table:
#   "2026-07-14": [d14_supermoon, d14_truchet, d14_almanac, ...]
DAYS_RE = re.compile(r'"(\d{4}-\d{2}-\d{2})"\s*:\s*\[([^\]]+)\]')

# a few names are abbreviations that deserve their proper form on a wall label
FIXUPS = {
    "Jfk": "JFK",
    "Saturnv": "Saturn V",
    "Sts": "STS",
    "Tenprint": "10 PRINT",
    "Milkyway": "Milky Way",
    "Rainwindow": "Rain Window",
    "Konchikichin": "Konchikichin",
}


def prettify(name: str) -> str:
    pretty = re.sub(r"^(?:image\d|d\d+)_", "", name).replace("_", " ").strip()
    pretty = re.sub(r"\b([a-z])", lambda m: m.group(1).upper(), pretty)
    return FIXUPS.get(pretty, pretty)


def titles_from_script(path: pathlib.Path, date: str):
    """{ '1': 'Amanogawa', ... } from the generator's own function names."""
    if not path.exists():
        return {}
    src = path.read_text(errors="replace")

    # batch scripts: look this date up in the DAYS table
    for d, body in DAYS_RE.findall(src):
        if d != date:
            continue
        names = [n.strip() for n in body.split(",") if n.strip()]
        return {str(i): prettify(n) for i, n in enumerate(names, 1)}

    # single-day scripts: image1_amanogawa(), image2_hitomezashi(), …
    return {num: prettify(name) for num, name in TITLE_RE.findall(src)}


def main():
    memory = harvest_memory()
    days = sorted(p for p in RAW.iterdir() if re.match(r"\d{4}-\d{2}-\d{2}$", p.name))

    out = []
    for day in days:
        date = day.name
        mem = memory.get(date, {"heading": "", "body": ""})
        scripted = titles_from_script(day / "generate.py", date)

        # the run log sometimes numbers the five pieces with bold titles
        numbered = {}
        for pm in re.finditer(r"^(\d)\.\s*\*\*(.+?)\*\*\s*[—-]?\s*(.*?)$", mem["body"], re.M):
            numbered[pm.group(1)] = (pm.group(2).strip(), pm.group(3).strip())

        pieces = []
        for i in range(1, 6):
            k = str(i)
            if k in numbered:
                title, note = numbered[k]
            else:
                title = scripted.get(k, f"№{i}")
                note = ""
            pieces.append({"n": k, "title": title, "note": note})

        # if the day has no per-piece notes, the day's own prose is the statement
        intro = re.split(r"^\d\.\s*\*\*", mem["body"], flags=re.M)[0].strip()
        out.append(
            {
                "date": date,
                "heading": mem["heading"],
                "intro": intro,
                "pieces": pieces,
                "has_titles": any(p["title"] != f"№{p['n']}" for p in pieces),
            }
        )
        got = sum(1 for p in pieces if not p["title"].startswith("№"))
        print(f"  {date}  {got}/5 titled  {mem['heading'][:48]}")

    (RAW / "notes.json").write_text(json.dumps(out, indent=1))
    print(f"\n{len(out)} days -> raw/eink/notes.json")


if __name__ == "__main__":
    main()
