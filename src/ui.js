// Everything the visitor reads: the hover plaque, the inspect view (full
// resolution plus the artist's own words), and the directory that lets you jump
// to any exhibition without walking the length of the Long Room.

const $ = (s) => document.querySelector(s);

export class UI {
  constructor({ art, onTeleport, onInspectOpen, onInspectClose }) {
    this.art = art;
    this.onTeleport = onTeleport;
    this.onInspectOpen = onInspectOpen;
    this.onInspectClose = onInspectClose;

    this.hover = $('#hover');
    this.hoverTitle = $('#hover .t');
    this.hoverBy = $('#hover .a');
    this.reticle = $('#reticle');
    this.zoneEl = $('#zone');
    this.inspect = $('#inspect');
    this.plate = $('#plate');
    this.img = $('#plate img');
    this.spin = $('#plate .spin');
    this.panel = $('#panel');
    this.map = $('#map');

    this.open = false;
    this.mapOpen = false;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.current = null;
    this._zoneTimer = null;

    $('#close').addEventListener('click', () => this.closeInspect());

    // click the plate to zoom in; drag to pan around a 4096px render
    this.plate.addEventListener('click', (e) => {
      if (e.target.id === 'close' || this._dragged) return;
      this.zoom = this.zoom > 1 ? 1 : 2.6;
      if (this.zoom === 1) this.pan = { x: 0, y: 0 };
      this._applyTransform();
    });

    let dragging = false;
    let last = null;
    this.plate.addEventListener('pointerdown', (e) => {
      if (this.zoom === 1) return;
      dragging = true;
      this._dragged = false;
      last = { x: e.clientX, y: e.clientY };
      this.plate.setPointerCapture(e.pointerId);
    });
    this.plate.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      this._dragged = true;
      this.pan.x += e.clientX - last.x;
      this.pan.y += e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      this._applyTransform();
    });
    const stop = () => {
      dragging = false;
      setTimeout(() => (this._dragged = false), 0);
    };
    this.plate.addEventListener('pointerup', stop);
    this.plate.addEventListener('pointercancel', stop);
    this.plate.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom = Math.max(1, Math.min(6, this.zoom * (e.deltaY < 0 ? 1.18 : 0.85)));
        if (this.zoom === 1) this.pan = { x: 0, y: 0 };
        this._applyTransform();
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.open) this.closeInspect();
      else if (e.code === 'Escape' && this.mapOpen) this.toggleMap(false);
      else if (e.code === 'KeyM' && !this.open) this.toggleMap(!this.mapOpen);
    });
  }

  _applyTransform() {
    this.img.style.transform = `translate(${this.pan.x}px, ${this.pan.y}px) scale(${this.zoom})`;
    this.plate.classList.toggle('zoomed', this.zoom > 1);
  }

  // -------------------------------------------------------------- hovering
  setHover(art) {
    if (!art) {
      this.hover.classList.remove('on');
      this.reticle.classList.remove('hot');
      return;
    }
    this.hoverTitle.textContent = art.work.title;
    const year = (art.work.year || '').slice(0, 10);
    this.hoverBy.textContent = `${art.work.artist}${year ? `, ${year}` : ''}`;
    this.hover.classList.add('on');
    this.reticle.classList.add('hot');
  }

  /** The banner that names the room you have just walked into. */
  setZone(zoneName, roomName) {
    const z = this.zoneEl.querySelector('.z');
    const r = this.zoneEl.querySelector('.r');
    if (z.textContent === zoneName && r.textContent === roomName) return;
    z.textContent = zoneName;
    r.textContent = roomName || '';
    this.zoneEl.classList.add('on');
    clearTimeout(this._zoneTimer);
    this._zoneTimer = setTimeout(() => this.zoneEl.classList.remove('on'), 4200);
  }

  // --------------------------------------------------------------- inspect
  async openInspect(art) {
    if (this.open) return;
    this.open = true;
    this.current = art;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this._applyTransform();

    const w = art.work;
    this.inspect.classList.add('on');
    this.plate.classList.toggle('pixel', art.zone === 'eink');
    this.onInspectOpen?.();

    // show what we already have (the wall texture or the preview) immediately,
    // then swap in full resolution when it arrives
    this.img.src = w.img.wall;
    this.spin.style.display = 'block';

    // A work's own statement and its exhibition's are both worth reading, and in
    // the Long Room the exhibition note is often the richer of the two — it is
    // where Claude Fable describes the whole triptych and what was verified. Show
    // the piece's words first, then the room's, rather than picking one.
    const statement = demarkdown((w.statement || '').trim());
    const exhibition = demarkdown(art.group?.statement?.trim() || '');
    const showExhibition = exhibition && exhibition !== statement;

    const px = `${w.w} × ${w.h}`;
    const kindWord = {
      hero: 'principal work',
      final: 'finished work',
      study: 'study / working render',
      sheet: 'contact sheet',
    }[w.kind] || w.kind;

    this.panel.innerHTML = `
      <div class="num">${art.group?.title ? esc(art.group.title) : ''}</div>
      <h2>${esc(w.title)}</h2>
      <div class="by">${esc(w.artist)}${w.year ? `, ${esc(String(w.year).slice(0, 10))}` : ''}</div>
      <div class="meta">
        <span>${px} px</span>
        <span>${esc(kindWord)}</span>
        ${w.animated ? '<span>animated</span>' : ''}
      </div>
      <div class="body">${
        statement
          ? esc(statement)
          : showExhibition
            ? ''
            : '<em>No statement was written for this piece. It was made, and kept.</em>'
      }</div>
      ${
        showExhibition
          ? `<div class="exhibition">
               <h3>${esc(art.group.title)}</h3>
               <div class="body">${esc(exhibition)}</div>
             </div>`
          : ''
      }
      <div class="links">
        <a href="${w.img.orig}" target="_blank" rel="noopener">View the original file</a>
        ${
          w.source
            ? `<a href="${w.source}" target="_blank" rel="noopener">The script that made it</a>`
            : ''
        }
      </div>
    `;

    try {
      await this.art.loadFull(art);
      if (this.current === art) this.img.src = w.img.full;
    } catch {
      /* the wall texture is already showing; nothing to do */
    }
    this.spin.style.display = 'none';
  }

  closeInspect() {
    if (!this.open) return;
    this.open = false;
    this.current = null;
    this.inspect.classList.remove('on');
    this.onInspectClose?.();
  }

  // ------------------------------------------------------------- directory
  buildMap(zones, rooms) {
    const wings = $('#wings');
    wings.innerHTML = '';
    for (const zone of zones) {
      const wing = document.createElement('div');
      wing.className = 'wing';
      const count = zone.groups.reduce((n, g) => n + g.works.length, 0);
      wing.innerHTML = `<h3>${esc(zone.name)} <span>${esc(zone.artist)} · ${count} works</span></h3>`;

      const grid = document.createElement('div');
      grid.className = 'rooms';
      for (const group of zone.groups) {
        const room = rooms.find((r) => r.id === group.id);
        if (!room) continue;
        const btn = document.createElement('button');
        btn.innerHTML = `<span class="n">${esc(roomName(group))}</span>
          <span class="c">${group.works.length} works${group.date ? ` · ${esc(group.date)}` : ''}</span>`;
        btn.addEventListener('click', () => {
          this.toggleMap(false);
          this.onTeleport(room);
        });
        grid.appendChild(btn);
      }
      wing.appendChild(grid);
      wings.appendChild(wing);
    }
  }

  toggleMap(on) {
    this.mapOpen = on;
    this.map.classList.toggle('on', on);
    if (on) this.onInspectOpen?.();
    else this.onInspectClose?.();
  }
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
  );
}

/**
 * A room's name for the directory.
 *
 * The e-ink rooms are named from the artist's own run-log headings, which are
 * diary entries rather than titles ("day 2. Conjunction day. (No run on Jul 8 —
 * schedule started Jul 7…"). Take the first sentence and let the rest go.
 */
function roomName(group) {
  const t = demarkdown(group.title || '').trim();
  const first = t.split(/(?<=\.)\s+/)[0] || t;
  const clean = first.replace(/\s*\([^)]*$/, '').replace(/[.,;:—-]\s*$/, '').trim();
  return (clean.length > 3 ? clean : t).slice(0, 60);
}

/**
 * The Long Room's statements come out of a markdown memory file, so they arrive
 * carrying **bold** and `code` marks. Strip them — a wall label should not show
 * its own punctuation.
 */
function demarkdown(s) {
  return String(s)
    .replace(/\*\*(.+?)\*\*/gs, '$1')
    .replace(/`([^`]+)`/gs, '$1')
    .replace(/\*(?!\s)(.+?)(?<!\s)\*/gs, '$1')
    .replace(/[*`]/g, ''); // any stragglers: unmatched marks left by truncation
}
