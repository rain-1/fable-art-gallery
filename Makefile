# The Fable Gallery — build tasks.
#
# The gallery's code lives in git; its heavy art does not (see .gitignore).
#   make art          rebuild all art + the manifest from the artists' sources
#   make art-pack     bundle the runtime art assets into a zip to ship with a clone
#   make art-unpack   restore the art assets from that zip into a fresh clone
#
# The art pack holds exactly what a fresh clone is missing at runtime — the
# built manifest and the images — with repo-root-relative paths, so unpacking
# drops them straight back into public/.

ART_PACK  ?= art-pack.zip
ART_FILES := public/manifest.json public/art

.PHONY: help art art-pack art-unpack

help:
	@echo "make art          rebuild all art + manifest from the artists' sources (needs raw/ + Pillow)"
	@echo "make art-pack     bundle runtime art assets into $(ART_PACK)"
	@echo "make art-unpack   restore runtime art assets from $(ART_PACK)"

art:
	npm run art

art-pack:
	@command -v zip >/dev/null || { echo "error: 'zip' not found — install it (apt install zip)"; exit 1; }
	@test -f public/manifest.json || { echo "error: public/manifest.json missing — run 'make art' first"; exit 1; }
	@test -d public/art           || { echo "error: public/art/ missing — run 'make art' first"; exit 1; }
	@rm -f "$(ART_PACK)"
	zip -r -q "$(ART_PACK)" $(ART_FILES)
	@echo "wrote $(ART_PACK) ($$(du -h "$(ART_PACK)" | cut -f1)) — 'make art-unpack' (or unzip at the repo root) to restore"

art-unpack:
	@command -v unzip >/dev/null || { echo "error: 'unzip' not found — install it (apt install unzip)"; exit 1; }
	@test -f "$(ART_PACK)" || { echo "error: $(ART_PACK) not found — put the art pack here or run 'make art-pack'"; exit 1; }
	unzip -q -o "$(ART_PACK)"
	@echo "unpacked $(ART_PACK) -> $(ART_FILES)"
