/**
 * Cat Aowu Arcade — Audio Engine
 * - Built-in hilarious Web Audio API cat sound synthesizer (0 KB assets, instant load)
 * - Plug-and-play custom audio replacement: drop your own mp3/wav files into
 *   assets/audio/ and enable them in CUSTOM_AUDIO_CONFIG below.
 */

export const CUSTOM_AUDIO_CONFIG = {
  // Set any key to a relative path like './assets/audio/aowu_1.MP3' to override the synth!
  aowu_1: './assets/audio/aowu_1.MP3',
  aowu_2: './assets/audio/aowu_2.MP3',
  aowu_3: './assets/audio/aowu_3.MP3',
  nage: './assets/audio/nage.MP3',
  parry: './assets/audio/parry.MP3',
  block: null,
  hit: './assets/audio/hit.MP3',
  ko: './assets/audio/ko.MP3',
  win: null,
};

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.customBuffers = new Map();
    this.chargeOsc = null;
    this.chargeGain = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this._preloadCustomAudio();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  async _preloadCustomAudio() {
    for (const [key, url] of Object.entries(CUSTOM_AUDIO_CONFIG)) {
      if (!url) continue;
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const arr = await res.arrayBuffer();
        const buf = await this.ctx.decodeAudioData(arr);
        this.customBuffers.set(key, buf);
      } catch {
        // Fallback silently to synth if file missing
      }
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.stopChargeLoop();
    return this.muted;
  }

  _playCustom(key, volume = 0.8) {
    if (this.muted || !this.ctx) return false;
    const buf = this.customBuffers.get(key);
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = buf;
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
    return true;
  }

  uiClick() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.055);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  startChargeLoop() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopChargeLoop();

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);

    // Purr / growl vibrato
    lfo.frequency.setValueAtTime(26, now);
    lfoGain.gain.setValueAtTime(18, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.Q.setValueAtTime(3.2, now);

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.12);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    lfo.start(now);

    this.chargeOsc = { osc, lfo, filter };
    this.chargeGain = gain;
  }

  updateChargeLoop(ratio) {
    if (!this.chargeOsc || !this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const r = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
      this.chargeOsc.osc.frequency.setTargetAtTime(115 + r * 240, now, 0.04);
      this.chargeOsc.filter.frequency.setTargetAtTime(420 + r * 950, now, 0.04);
      this.chargeOsc.lfo.frequency.setTargetAtTime(24 + r * 18, now, 0.05);
      this.chargeGain.gain.setTargetAtTime(0.09 + r * 0.12, now, 0.04);
    } catch {
      // ignore audio scheduling errors on quirky audio devices
    }
  }

  stopChargeLoop() {
    if (this.chargeOsc && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.chargeGain.gain.cancelScheduledValues(now);
        this.chargeGain.gain.setTargetAtTime(0.0001, now, 0.02);
        this.chargeOsc.osc.stop(now + 0.06);
        this.chargeOsc.lfo.stop(now + 0.06);
      } catch {
        // already stopped
      }
    }
    this.chargeOsc = null;
    this.chargeGain = null;
  }

  // "AOWU!" sonic cat roar (level 1 = quick meow, 2 = big aowu, 3 = mega ultra aowu)
  playAowu(level = 1, pitchShift = 1.0) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const customKey = `aowu_${Math.min(3, Math.max(1, level))}`;
    if (this._playCustom(customKey, 0.85)) return;

    const now = ctx.currentTime;
    const dur = level === 1 ? 0.24 : level === 2 ? 0.42 : 0.65;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const formant = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc2.type = 'triangle';

    // "AO - WUUU" pitch contour
    const base = (level === 1 ? 390 : level === 2 ? 330 : 280) * pitchShift;
    const peak = (level === 1 ? 660 : level === 2 ? 780 : 920) * pitchShift;
    const tail = (level === 1 ? 290 : level === 2 ? 230 : 185) * pitchShift;

    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(peak, now + dur * 0.28);
    osc.frequency.exponentialRampToValueAtTime(tail, now + dur);

    osc2.frequency.setValueAtTime(base * 0.5, now);
    osc2.frequency.exponentialRampToValueAtTime(peak * 0.5, now + dur * 0.28);
    osc2.frequency.exponentialRampToValueAtTime(tail * 0.5, now + dur);

    // Wobbly cat-yowl vibrato
    lfo.frequency.setValueAtTime(level === 3 ? 28 : 18, now);
    lfoGain.gain.setValueAtTime(level === 3 ? 42 : 24, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    // Formant sweep ("a" -> "o" -> "u")
    formant.type = 'bandpass';
    formant.Q.setValueAtTime(3.6, now);
    formant.frequency.setValueAtTime(1250, now);
    formant.frequency.exponentialRampToValueAtTime(1650, now + dur * 0.22);
    formant.frequency.exponentialRampToValueAtTime(520, now + dur);

    const vol = level === 1 ? 0.22 : level === 2 ? 0.30 : 0.38;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.03);
    gain.gain.setValueAtTime(vol * 0.9, now + dur * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(formant);
    osc2.connect(formant);
    formant.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc2.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
    lfo.stop(now + dur + 0.02);
  }

  // "NAGE!" defensive posture sound
  playNage(pitchShift = 1.0) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this._playCustom('nage', 0.8)) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(310 * pitchShift, now);
    osc.frequency.exponentialRampToValueAtTime(480 * pitchShift, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(240 * pitchShift, now + 0.14);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920, now);
    filter.Q.setValueAtTime(2.5, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.16);
  }

  // Golden perfect parry!
  playParry() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this._playCustom('parry', 0.9)) return;

    const now = ctx.currentTime;
    const freqs = [880, 1320, 1760];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.12, now + 0.22);
      gain.gain.setValueAtTime(0.18 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  // Blocked hit thud
  playBlock() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this._playCustom('block', 0.8)) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.11);
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  // Hit impact + funny cat yelp
  playHit(level = 1) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this._playCustom('hit', 0.85)) return;

    const now = ctx.currentTime;
    // Impact punch
    const punch = ctx.createOscillator();
    const pGain = ctx.createGain();
    punch.type = 'square';
    punch.frequency.setValueAtTime(160 + level * 20, now);
    punch.frequency.exponentialRampToValueAtTime(48, now + 0.13);
    pGain.gain.setValueAtTime(0.18 + level * 0.04, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    punch.connect(pGain);
    pGain.connect(ctx.destination);
    punch.start(now);
    punch.stop(now + 0.16);

    // Short comical cat yelp
    const yelp = ctx.createOscillator();
    const yGain = ctx.createGain();
    yelp.type = 'sawtooth';
    yelp.frequency.setValueAtTime(680, now + 0.02);
    yelp.frequency.exponentialRampToValueAtTime(980, now + 0.07);
    yelp.frequency.exponentialRampToValueAtTime(420, now + 0.19);
    yGain.gain.setValueAtTime(0.09, now + 0.02);
    yGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    yelp.connect(yGain);
    yGain.connect(ctx.destination);
    yelp.start(now + 0.02);
    yelp.stop(now + 0.21);
  }

  playKO() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this._playCustom('ko', 0.9)) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.55);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  playWin() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this._playCustom('win', 0.85)) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.095;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }
}

export const sound = new SoundEngine();
