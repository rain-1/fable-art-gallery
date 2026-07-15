#!/usr/bin/env python3
"""Pull every image out of the claude/* branches of claude-mythos-self-play.

Each branch is one 'run' — usually a triptych plus its prototypes, contact
sheets and scratch renders. We keep everything (River asked for all of it on
the walls) but tag each image so the gallery can hang finals prominently and
put the working material in a study wing.
"""
import json
import pathlib
import re
import subprocess

REPO = pathlib.Path("art/claude-mythos-self-play")
OUT = pathlib.Path("raw/mathworks")
IMG_RE = re.compile(r"\.(png|gif|jpg|jpeg)$", re.I)
DOC_RE = re.compile(r"\.(md|txt)$", re.I)

# path fragments that mark working material rather than a finished piece
SCRATCH = ("proto", "scratch", "wip", "variants", "variant", "test", "tmp")
SHEET = ("contact_sheet", "contactsheet", "grid")


def git(*args):
    return subprocess.run(
        ["git", "-C", str(REPO), *args], capture_output=True, text=True, check=True
    ).stdout


def classify(path: str) -> str:
    low = path.lower()
    if any(s in low for s in SHEET):
        return "sheet"
    if any(s in low for s in SCRATCH):
        return "study"
    if "hero" in low:
        return "hero"
    return "final"


def main():
    branches = [
        b.strip()
        for b in git("branch", "-r", "--format=%(refname:short)").splitlines()
        if b.strip().startswith("origin/claude/")
    ]
    runs = []
    for branch in branches:
        slug = branch.split("/")[-1]
        files = git("ls-tree", "-r", "--name-only", branch).splitlines()
        images = [f for f in files if IMG_RE.search(f)]
        if not images:
            continue

        # commit date of the branch tip = when the run happened
        date = git("log", "-1", "--format=%cs", branch).strip()
        subject = git("log", "-1", "--format=%s", branch).strip()

        dest = OUT / slug
        works = []
        for f in images:
            target = dest / f
            target.parent.mkdir(parents=True, exist_ok=True)
            blob = subprocess.run(
                ["git", "-C", str(REPO), "show", f"{branch}:{f}"],
                capture_output=True,
                check=True,
            ).stdout
            target.write_bytes(blob)
            works.append(
                {
                    "src": str(target.relative_to(OUT)),
                    "file": f,
                    "kind": classify(f),
                    "bytes": len(blob),
                }
            )

        # the run's own prose: README / IDEAS / STORY etc. inside its art dir
        docs = {}
        for f in files:
            if DOC_RE.search(f) and f != "README.md":
                try:
                    docs[f] = git("show", f"{branch}:{f}")[:20000]
                except subprocess.CalledProcessError:
                    pass

        runs.append(
            {
                "slug": slug,
                "branch": branch,
                "date": date,
                "commit_subject": subject,
                "works": works,
                "docs": docs,
            }
        )
        print(f"{slug:32s} {date}  {len(works):3d} images")

    runs.sort(key=lambda r: r["date"])
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "runs.json").write_text(json.dumps(runs, indent=2))
    total = sum(len(r["works"]) for r in runs)
    print(f"\n{len(runs)} runs, {total} images -> {OUT}")


if __name__ == "__main__":
    main()
