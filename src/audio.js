// The sound of the building.
//
// Nothing here is a sample. Every sound is synthesised in the Web Audio graph:
// the air in the room, the reverb tail (an impulse response generated from
// shaped noise), the footsteps under you, the small events that make a room
// feel occupied. Each wing gets its own acoustic, and they cross-fade as you
// walk between them.
//
// The gallery is silent until the visitor clicks Enter — browsers require a
// gesture before audio, and a gallery that makes noise at you unbidden is rude.

import { mulberry32 } from './noise.js';

const rnd = mulberry32(20260713);

// ---------------------------------------------------------------- primitives

/** A buffer of white noise, long enough to loop without an obvious period. */
function noiseBuffer(ctx, seconds = 4) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1;
  return buf;
}

/**
 * An impulse response, built rather than recorded: noise under an exponential
 * decay, with the high frequencies dying faster than the low ones (which is
 * what large stone rooms actually do to sound).
 *
 * @param seconds  reverb time — the size of the room
 * @param decay    how fast it dies; lower is more cavernous
 * @param damp     0..1 — how much the air eats the treble
 */
function impulseResponse(ctx, seconds, decay = 2.6, damp = 0.35) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    // a one-pole lowpass whose cutoff falls over the tail = treble dies first
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const env = Math.pow(1 - t, decay);
      const white = rnd() * 2 - 1;
      const a = 1 - damp * t; // filter opens less and less as the tail decays
      lp += a * (white - lp);
      d[i] = lp * env;
    }
    // a couple of early reflections give the room a size you can hear
    const early = [0.011, 0.019, 0.031, 0.047];
    for (const ms of early) {
      const k = Math.floor(ms * ctx.sampleRate);
      if (k < n) d[k] += (rnd() * 0.5 + 0.3) * (ch ? -1 : 1);
    }
  }
  return buf;
}

// ------------------------------------------------------------------- acoustics
//
// Each wing is a different room to be in, acoustically as well as visually.
//
//   air      the bed: filtered noise. cutoff/gain give the room its "hiss".
//   drone    a low, barely-there tonal centre.
//   reverb   size and decay of the space.
//   floor    what your shoes do to it.
//   events   the sparse things that happen in a room that is being kept.

const ACOUSTICS = {
  rotunda: {
    // a big cold marble hall: long bright reverb, a hum of air moving in a dome
    air: { cutoff: 620, q: 0.7, gain: 0.020, sweep: 0.02 },
    drone: [{ f: 55, g: 0.010 }, { f: 82.5, g: 0.005 }],
    reverb: { seconds: 4.2, decay: 2.2, damp: 0.25, wet: 0.34 },
    floor: 'marble',
    events: [
      { kind: 'door', every: [40, 90], gain: 0.05 },
      { kind: 'murmur', every: [16, 40], gain: 0.05 },
    ],
  },

  line: {
    // a quiet white room. almost nothing: ventilation, and the sound of paper
    air: { cutoff: 900, q: 0.6, gain: 0.014, sweep: 0.05 },
    drone: [{ f: 110, g: 0.003 }],
    reverb: { seconds: 2.4, decay: 2.8, damp: 0.4, wet: 0.26 },
    floor: 'marble',
    events: [{ kind: 'paper', every: [22, 60], gain: 0.03 }],
  },

  atelier: {
    // a warm timber chart room: a fire-ish crackle, a clock, the creak of wood
    air: { cutoff: 380, q: 0.8, gain: 0.022, sweep: 0.03 },
    drone: [{ f: 65, g: 0.012 }, { f: 97.5, g: 0.006 }],
    reverb: { seconds: 1.5, decay: 3.4, damp: 0.62, wet: 0.18 },
    floor: 'wood',
    events: [
      { kind: 'tick', every: [1.0, 1.0], gain: 0.030 }, // the clock, steady
      { kind: 'creak', every: [12, 34], gain: 0.05 },
    ],
  },

  eink: {
    // a hard clinical print room: fluorescent hum, and the click of a screen
    // refreshing — the actual sound an e-ink panel makes
    air: { cutoff: 1500, q: 1.2, gain: 0.011, sweep: 0.0 },
    drone: [{ f: 100, g: 0.014 }, { f: 200, g: 0.005 }], // mains hum + harmonic
    reverb: { seconds: 1.1, decay: 3.6, damp: 0.3, wet: 0.20 },
    floor: 'stone',
    events: [{ kind: 'refresh', every: [5, 13], gain: 0.05 }],
  },

  math: {
    // the Long Room: enormous, dark, and nearly empty. sub-bass and distance.
    air: { cutoff: 300, q: 0.6, gain: 0.020, sweep: 0.015 },
    drone: [
      { f: 36.7, g: 0.020 },
      { f: 55, g: 0.009 },
      { f: 73.4, g: 0.004 },
    ],
    reverb: { seconds: 6.5, decay: 1.7, damp: 0.2, wet: 0.42 },
    floor: 'stone',
    events: [
      { kind: 'toll', every: [30, 80], gain: 0.05 },
      { kind: 'drip', every: [18, 50], gain: 0.03 },
    ],
  },
};

// what a footstep sounds like on each surface
const SURFACES = {
  marble: { f: 2400, q: 2.2, decay: 0.13, gain: 0.10, body: 190 },
  stone: { f: 1700, q: 1.8, decay: 0.16, gain: 0.09, body: 150 },
  wood: { f: 900, q: 1.2, decay: 0.20, gain: 0.10, body: 110 },
  rug: { f: 500, q: 0.8, decay: 0.09, gain: 0.04, body: 80 },
};

export class Audio {
  constructor() {
    this.ctx = null;
    this.zones = {};
    this.current = null;
    this.enabled = false;
    this.muted = false;
    this.stepPhase = 0;
    this.lastStep = 0;
  }

  /** Must be called from a user gesture (the Enter click). */
  start() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(ctx.destination);

    // a gentle limiter, so a footstep on top of a toll never clips
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    comp.connect(this.master);
    this.bus = comp;

    this.noise = noiseBuffer(ctx, 5);

    // build one acoustic per wing, all running, all silent but one
    for (const [id, spec] of Object.entries(ACOUSTICS)) {
      this.zones[id] = this._buildZone(spec);
    }

    this.setZone('rotunda', 0);
    this.enabled = true;

    // fade the building in, rather than switching it on
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, ctx.currentTime, 1.2);

    this._schedule();
  }

  _buildZone(spec) {
    const ctx = this.ctx;

    const out = ctx.createGain();
    out.gain.value = 0;

    // --- the room's reverb, from a generated impulse response
    const conv = ctx.createConvolver();
    conv.buffer = impulseResponse(
      ctx,
      spec.reverb.seconds,
      spec.reverb.decay,
      spec.reverb.damp
    );
    const wet = ctx.createGain();
    wet.gain.value = spec.reverb.wet;
    const dry = ctx.createGain();
    dry.gain.value = 1 - spec.reverb.wet * 0.5;

    // everything in the room goes through this
    const roomIn = ctx.createGain();
    roomIn.connect(dry).connect(out);
    roomIn.connect(conv).connect(wet).connect(out);
    out.connect(this.bus);

    // --- the air: looping noise through a resonant lowpass, slowly breathing
    const air = ctx.createBufferSource();
    air.buffer = this.noise;
    air.loop = true;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.value = spec.air.cutoff;
    airFilter.Q.value = spec.air.q;
    const airGain = ctx.createGain();
    airGain.gain.value = spec.air.gain;
    air.connect(airFilter).connect(airGain).connect(roomIn);
    air.start();

    // a very slow LFO on the cutoff — rooms are never perfectly static
    if (spec.air.sweep > 0) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.03 + rnd() * 0.04;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = spec.air.cutoff * spec.air.sweep * 6;
      lfo.connect(lfoGain).connect(airFilter.frequency);
      lfo.start();
    }

    // --- the drone: the room's tonal centre, felt more than heard
    for (const d of spec.drone) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = d.f;
      const g = ctx.createGain();
      g.gain.value = d.g;

      // detune slightly over time so two instances never phase-lock
      const drift = ctx.createOscillator();
      drift.frequency.value = 0.05 + rnd() * 0.08;
      const driftGain = ctx.createGain();
      driftGain.gain.value = 0.4;
      drift.connect(driftGain).connect(osc.detune);
      drift.start();

      osc.connect(g).connect(roomIn);
      osc.start();
    }

    return { spec, out, roomIn, nextEvent: {} };
  }

  /** Cross-fade to a wing's acoustic. */
  setZone(id, fade = 2.5) {
    if (!this.enabled || !this.zones[id] || this.current === id) return;
    const t = this.ctx.currentTime;
    for (const [zid, z] of Object.entries(this.zones)) {
      z.out.gain.setTargetAtTime(zid === id ? 1 : 0, t, Math.max(0.05, fade / 3));
    }
    this.current = id;
  }

  mute(on) {
    this.muted = on;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.15);
  }

  // ------------------------------------------------------------------ events

  /** A short percussive noise burst — the basis of most small sounds. */
  _burst(zone, { f, q, decay, gain, type = 'bandpass', delay = 0 }) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + rnd() * 0.5;
    // start somewhere random in the noise so no two bursts are identical
    const offset = rnd() * (this.noise.duration - decay - 0.05);

    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = f;
    filt.Q.value = q;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);

    src.connect(filt).connect(g).connect(zone.roomIn);
    src.start(t, Math.max(0, offset), decay + 0.05);
    src.stop(t + decay + 0.05);
  }

  /** A struck tone — bells, ticks, the toll in the Long Room. */
  _tone(zone, { f, decay, gain, type = 'sine', delay = 0, detune = 0 }) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f;
    osc.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(g).connect(zone.roomIn);
    osc.start(t);
    osc.stop(t + decay + 0.02);
  }

  _event(zone, kind, gain) {
    switch (kind) {
      case 'door': // a door closing somewhere else in the building
        this._burst(zone, { f: 160, q: 1.0, decay: 0.35, gain: gain * 0.9, type: 'lowpass' });
        this._burst(zone, { f: 900, q: 2, decay: 0.06, gain: gain * 0.3, delay: 0.01 });
        break;

      case 'murmur': // people, two rooms away, indistinct
        this._burst(zone, { f: 380 + rnd() * 220, q: 3.5, decay: 1.1 + rnd(), gain: gain * 0.5, type: 'bandpass' });
        break;

      case 'paper': // a page turning, a sheet moving
        this._burst(zone, { f: 3200, q: 0.9, decay: 0.11, gain: gain * 0.5, type: 'highpass' });
        this._burst(zone, { f: 2600, q: 1.2, decay: 0.07, gain: gain * 0.35, delay: 0.09 });
        break;

      case 'tick': // the clock in the chart room
        this._burst(zone, { f: 2000, q: 6, decay: 0.028, gain: gain * 0.7 });
        this._burst(zone, { f: 5200, q: 8, decay: 0.012, gain: gain * 0.4 });
        break;

      case 'creak': // timber, settling
        {
          const f = 220 + rnd() * 260;
          const ctx = this.ctx;
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          const t = ctx.currentTime;
          const dur = 0.5 + rnd() * 0.7;
          osc.frequency.setValueAtTime(f, t);
          osc.frequency.linearRampToValueAtTime(f * (1.1 + rnd() * 0.5), t + dur);
          const filt = ctx.createBiquadFilter();
          filt.type = 'bandpass';
          filt.frequency.value = f * 3;
          filt.Q.value = 7;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(gain * 0.35, t + dur * 0.4);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          osc.connect(filt).connect(g).connect(zone.roomIn);
          osc.start(t);
          osc.stop(t + dur + 0.02);
        }
        break;

      case 'refresh': // an e-ink panel repainting itself: a dry electrostatic tick
        for (let i = 0; i < 3; i++) {
          this._burst(zone, {
            f: 4200 + rnd() * 2500,
            q: 3,
            decay: 0.02,
            gain: gain * (0.5 - i * 0.12),
            delay: i * (0.035 + rnd() * 0.03),
          });
        }
        break;

      case 'toll': // something very large and very far away, in the dark
        {
          const f = 48 + rnd() * 20;
          this._tone(zone, { f, decay: 7, gain: gain * 0.8 });
          this._tone(zone, { f: f * 2.76, decay: 4.5, gain: gain * 0.18, detune: 6 });
          this._tone(zone, { f: f * 5.4, decay: 2.4, gain: gain * 0.06 });
        }
        break;

      case 'drip':
        this._tone(zone, { f: 900 + rnd() * 900, decay: 0.16, gain: gain * 0.35 });
        break;
    }
  }

  /** Keep each room's sparse events coming, without a timer per event. */
  _schedule() {
    const tick = () => {
      if (!this.enabled) return;
      const now = this.ctx.currentTime;
      const z = this.zones[this.current];
      if (z && !this.muted) {
        for (const ev of z.spec.events ?? []) {
          const next = z.nextEvent[ev.kind] ?? now + ev.every[0] * rnd();
          if (now >= next) {
            this._event(z, ev.kind, ev.gain);
            const [lo, hi] = ev.every;
            z.nextEvent[ev.kind] = now + lo + rnd() * (hi - lo);
          } else {
            z.nextEvent[ev.kind] = next;
          }
        }
      }
      setTimeout(tick, 180);
    };
    tick();
  }

  // --------------------------------------------------------------- footsteps

  /**
   * Called every frame with how fast the visitor is moving. Steps are spaced by
   * distance walked, not by time, so they speed up when you do and stop dead
   * when you stop.
   */
  footsteps(speed, dt, surface = 'marble') {
    if (!this.enabled || this.muted || !this.current) return;
    if (speed < 0.4) {
      this.stepPhase = 0.72; // land the next step almost immediately on moving off
      return;
    }
    const stride = 0.78; // metres per step
    this.stepPhase += (speed * dt) / stride;
    if (this.stepPhase < 1) return;
    this.stepPhase -= 1;

    const z = this.zones[this.current];
    if (!z) return;

    const s = SURFACES[surface] ?? SURFACES.marble;
    // heel: a filtered click. body: a low thud. slight variation every step.
    const v = 0.8 + rnd() * 0.4;
    this._burst(z, { f: s.f * (0.9 + rnd() * 0.2), q: s.q, decay: s.decay, gain: s.gain * v });
    this._burst(z, {
      f: s.body,
      q: 0.9,
      decay: s.decay * 1.4,
      gain: s.gain * 0.5 * v,
      type: 'lowpass',
    });
  }

  /** The surface the current wing's floor is made of. */
  surfaceOf(zoneId) {
    return ACOUSTICS[zoneId]?.floor ?? 'marble';
  }
}

/** Map a zone's visual theme to its acoustic. */
export const themeToAcoustic = (theme) => (ACOUSTICS[theme] ? theme : 'rotunda');
