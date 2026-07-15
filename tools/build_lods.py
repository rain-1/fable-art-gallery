#!/usr/bin/env python3
"""Turn each original into a level-of-detail set the gallery can stream.

  tiny  32px  — inlined into the manifest as a base64 data URI. Every frame in
                the building can show one immediately, for free, at load.
  wall  1024  — what you see hanging on the wall from across the room.
  full  2560  — loaded only when you step up to inspect a piece.
  orig         — the untouched original, offered as a download link.

Pixel art (the e-ink screens) is resized with NEAREST so it stays crisp.
"""
import base64
import io
import json
import pathlib
import shutil
import sys
from concurrent.futures import ProcessPoolExecutor

from PIL import Image

Image.MAX_IMAGE_PIXELS = None

PUB = pathlib.Path("public")
ART = PUB / "art"
TINY, WALL, FULL = 32, 1024, 2560


def fit(im, cap):
    w, h = im.size
    if max(w, h) <= cap:
        return im.copy()
    s = cap / max(w, h)
    return im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)


def one(job):
    src, rel, pixel_art = job["file"], job["src"], job["pixel"]
    src = pathlib.Path(src)
    rel = pathlib.Path(rel)
    stem = rel.with_suffix("")

    out_wall = ART / f"{stem}.wall.webp"
    out_full = ART / f"{stem}.full.webp"
    out_orig = ART / rel
    out_wall.parent.mkdir(parents=True, exist_ok=True)

    with Image.open(src) as im:
        # GIFs: use the first frame for the wall, keep the animation as the original
        animated = getattr(im, "n_frames", 1) > 1
        im.seek(0)
        im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") and not pixel_art else "RGB")
        if im.mode == "RGBA":
            bg = Image.new("RGB", im.size, (255, 255, 255))
            bg.paste(im, mask=im.split()[-1])
            im = bg
        w, h = im.size

        resample = Image.NEAREST if pixel_art else Image.LANCZOS

        if pixel_art:
            # upscale the tiny e-ink screens so they carry a big wall panel crisply
            k = max(1, WALL // max(w, h))
            wall = im.resize((w * k, h * k), Image.NEAREST) if k > 1 else im.copy()
            full = im.resize((w * k * 2, h * k * 2), Image.NEAREST) if k > 1 else im.copy()
        else:
            wall = fit(im, WALL)
            full = fit(im, FULL)

        wall.save(out_wall, "WEBP", quality=88, method=4)
        full.save(out_full, "WEBP", quality=90, method=4)

        t = im.resize((TINY, max(1, round(TINY * h / w))) if w >= h
                      else (max(1, round(TINY * w / h)), TINY), resample)
        buf = io.BytesIO()
        t.save(buf, "WEBP", quality=60)
        tiny = "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()

    if not out_orig.exists():
        shutil.copy2(src, out_orig)

    return {
        "src": str(rel),
        "w": w,
        "h": h,
        "wall": str(out_wall.relative_to(PUB)),
        "full": str(out_full.relative_to(PUB)),
        "orig": str(out_orig.relative_to(PUB)),
        "tiny": tiny,
        "animated": animated,
    }


def main():
    man = json.loads((PUB / "manifest.build.json").read_text())

    jobs = []
    for z in man["zones"]:
        pixel = z["theme"] == "eink"
        for g in z["groups"]:
            for w in g["works"]:
                jobs.append({"file": w["_file"], "src": w["src"], "pixel": pixel})

    print(f"building LODs for {len(jobs)} works ...")
    results = {}
    with ProcessPoolExecutor() as ex:
        for i, r in enumerate(ex.map(one, jobs, chunksize=4), 1):
            results[r["src"]] = r
            if i % 40 == 0:
                print(f"  {i}/{len(jobs)}")

    # fold the LOD info back into the manifest and drop the build-only fields
    for z in man["zones"]:
        for g in z["groups"]:
            for w in g["works"]:
                r = results[w["src"]]
                w["img"] = {
                    "tiny": r["tiny"],
                    "wall": r["wall"],
                    "full": r["full"],
                    "orig": r["orig"],
                }
                w["w"], w["h"] = r["w"], r["h"]
                w["aspect"] = round(r["w"] / r["h"], 4)
                if r["animated"]:
                    w["animated"] = True

                # keep the generating script beside its render, as the artist does
                if w.get("_code") and w.get("source"):
                    dst = ART / w["source"]
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(w["_code"], dst)
                    w["source"] = str(dst.relative_to(PUB))

                for k in ("_file", "_code", "src"):
                    w.pop(k, None)

    (PUB / "manifest.json").write_text(json.dumps(man, separators=(",", ":"), default=str))
    kb = (PUB / "manifest.json").stat().st_size / 1024
    print(f"\nmanifest.json  {kb:.0f} KB   ({len(jobs)} works)")


if __name__ == "__main__":
    sys.exit(main())
