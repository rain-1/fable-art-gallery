# The Fable Gallery — build tasks.
#
# The gallery's code lives in git; its heavy art does not (see .gitignore).
#   make art        rebuild all art + the manifest from the artists' sources
#   make art-pack   bundle the runtime art assets into a zip to ship with a clone
#
# The art pack holds exactly what a fresh clone is missing at runtime — the
# built manifest and the images. Unzip it at the repo root to restore them.

ART_PACK  ?= art-pack.zip
ART_FILES := public/manifest.json public/art

.PHONY: help art art-pack

help:
	@echo "make art       rebuild all art + manifest from the artists' sources (needs raw/ + Pillow)"
	@echo "make art-pack  bundle runtime art assets into $(ART_PACK)"

art:
	npm run art

art-pack:
	@command -v zip >/dev/null || { echo "error: 'zip' not found — install it (apt install zip)"; exit 1; }
	@test -f public/manifest.json || { echo "error: public/manifest.json missing — run 'make art' first"; exit 1; }
	@test -d public/art           || { echo "error: public/art/ missing — run 'make art' first"; exit 1; }
	@rm -f "$(ART_PACK)"
	zip -r -q "$(ART_PACK)" $(ART_FILES)
	@echo "wrote $(ART_PACK) ($$(du -h "$(ART_PACK)" | cut -f1)) — unzip at the repo root to restore"
