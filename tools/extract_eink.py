#!/usr/bin/env python3
"""Collect every day of e-ink pictures.

The daily routine pushes each run to its own claude/* branch, so `main` only
ever shows one day. The whole archive is spread across the branches — we walk
all of them, take the newest version of every archive/DATE/, and take the
richest memory.md we can find (it carries the run log, which is where the
pictures get their titles).
"""
import json
import pathlib
import re
import subprocess

REPO = pathlib.Path("art/e-ink-pictures")
OUT = pathlib.Path("raw/eink")


def git(*args, binary=False):
    r = subprocess.run(
        ["git", "-C", str(REPO), *args],
        capture_output=True,
        check=True,
    )
    return r.stdout if binary else r.stdout.decode("utf-8", "replace")


def main():
    branches = [
        b.strip()
        for b in git("branch", "-r", "--format=%(refname:short)").splitlines()
        if b.strip() and "HEAD" not in b
    ]
    print(f"{len(branches)} branches")

    # date -> (commit_time, branch, files)
    days = {}
    memory_best = ("", 0)

    for branch in branches:
        files = git("ls-tree", "-r", "--name-only", branch).splitlines()
        when = git("log", "-1", "--format=%ct", branch).strip()
        when = int(when) if when.isdigit() else 0

        # the fullest memory.md wins — it has the most days of run log in it
        if "memory.md" in files:
            mem = git("show", f"{branch}:memory.md")
            if len(mem) > memory_best[1]:
                memory_best = (mem, len(mem))

        for f in files:
            m = re.match(r"archive/(\d{4}-\d{2}-\d{2})/", f)
            if not m:
                continue
            date = m.group(1)
            prev = days.get(date)
            if prev is None or when > prev["when"]:
                days[date] = {"when": when, "branch": branch, "files": []}
            if when >= days[date]["when"]:
                days[date]["files"].append(f)

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "memory.md").write_text(memory_best[0])

    total = 0
    for date in sorted(days):
        info = days[date]
        for f in info["files"]:
            data = git("show", f"{info['branch']}:{f}", binary=True)
            dst = OUT / f.replace("archive/", "")
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(data)
            if f.endswith(".png"):
                total += 1
        n = sum(1 for f in info["files"] if f.endswith(".png"))
        print(f"  {date}  {n} pictures   ({info['branch'].split('/')[-1]})")

    print(f"\n{len(days)} days, {total} pictures -> {OUT}")
    print(f"memory.md: {memory_best[1]} bytes")


if __name__ == "__main__":
    main()
