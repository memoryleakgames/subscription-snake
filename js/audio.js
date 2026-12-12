// Sound effects, synthesized live with the Web Audio API (no sound files).
// Mostly monophonic phone beeps, plus a cash register, hold music and a declined buzz.
(function () {
  "use strict";

  const S = (window.SubSnake = window.SubSnake || {});
  const VOLUME = 0.4;

  class Sound {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.level = 1; // the shared Volume setting; 1 is the default
      this.holdTimer = null;
    }

    // Browsers only allow audio after a user action, so call this from a tap/click/keypress.
    // iPhone needs extra care: the context must be created and resumed inside the tap, a short
    // silent sound "wakes" the speaker, and it can drop back to "suspended"/"interrupted" later
    // (calls, app switching), so this runs on every tap.
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        // Safari 16.4+: play as media, so the ring/silent switch doesn't mute the game.
        try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) { /* older browsers */ }
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : VOLUME * this.level;
        this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== "running") {
        this.ctx.resume().catch(() => {});
        const src = this.ctx.createBufferSource();
        src.buffer = this.ctx.createBuffer(1, 1, 22050);
        src.connect(this.ctx.destination);
        src.start(0);
      }
    }

    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.setTargetAtTime(m ? 0 : VOLUME * this.level, this.ctx.currentTime, 0.01);
    }
    setVolume(v) { // 0 to 1; the default 0.8 plays as designed
      this.level = v / 0.8;
      this.setMuted(this.muted);
    }

    get ready() {
      return this.ctx && !this.muted;
    }

    tone({ freq, to, dur = 0.1, type = "square", vol = 0.1, delay = 0 }) {
      if (!this.ready) return;
      const t = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
      g.gain.setValueAtTime(vol, t + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.05);
    }

    noise({ dur = 0.2, vol = 0.15, filter = "bandpass", from = 3000, to = 1000, delay = 0 }) {
      if (!this.ready) return;
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = filter;
      f.frequency.setValueAtTime(from, t);
      f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t, Math.random() * 0.5);
      src.stop(t + dur + 0.05);
    }

    seq(notes, step, opts) {
      notes.forEach((f, i) => { if (f) this.tone(Object.assign({ freq: f, dur: step * 0.9, delay: i * step }, opts)); });
    }

    // Eating a subscription: the classic two-beep chirp.
    eat(trial) {
      this.tone({ freq: 1320, dur: 0.05, vol: 0.08 });
      this.tone({ freq: trial ? 2093 : 1760, dur: 0.07, vol: 0.08, delay: 0.05 });
    }
    turn() {
      this.tone({ freq: 2400, dur: 0.012, vol: 0.025 });
    }
    // Paycheque: cash-register ka-ching.
    payday() {
      this.noise({ dur: 0.06, vol: 0.2, filter: "highpass", from: 4000, to: 3000 });
      this.tone({ freq: 2637, dur: 0.35, type: "triangle", vol: 0.12, delay: 0.06 });
      this.tone({ freq: 3520, dur: 0.45, type: "sine", vol: 0.08, delay: 0.09 });
    }
    // One subscription charging on billing day.
    charge(i) {
      const f = Math.max(220, 880 - i * 30);
      this.tone({ freq: f, to: f * 0.7, dur: 0.07, vol: 0.06, delay: i * 0.07 });
    }
    billingDay() {
      this.seq([784, 0, 784], 0.08, { vol: 0.06, type: "triangle" });
    }
    // A free trial just turned into a real charge.
    converted() {
      this.seq([660, 622, 587, 554], 0.12, { vol: 0.07, type: "triangle" });
    }
    priceUpdate() {
      this.seq([523, 659, 784, 1047, 1047], 0.09, { vol: 0.07 });
    }
    lost() {
      this.tone({ freq: 400, to: 200, dur: 0.25, type: "triangle", vol: 0.08 });
    }
    click() {
      this.tone({ freq: 1800, dur: 0.02, vol: 0.05 });
    }
    windowOpen() {
      this.tone({ freq: 988, dur: 0.06, type: "triangle", vol: 0.09 });
      this.tone({ freq: 1319, dur: 0.08, type: "triangle", vol: 0.09, delay: 0.06 });
    }
    cancelled() {
      this.seq([523, 659, 784, 1047], 0.07, { vol: 0.08 });
      this.noise({ dur: 0.15, vol: 0.08, filter: "highpass", from: 5000, to: 2000, delay: 0.28 });
    }
    deal() {
      this.seq([784, 659], 0.1, { vol: 0.07, type: "triangle" });
    }
    // Tinny hold music: loops a little tune until holdStop().
    holdStart() {
      this.holdStop();
      const tune = [659, 784, 880, 784, 659, 587, 523, 587];
      let i = 0;
      const play = () => { this.tone({ freq: tune[i++ % tune.length], dur: 0.2, type: "sine", vol: 0.06 }); };
      play();
      this.holdTimer = setInterval(play, 250);
    }
    holdStop() {
      if (this.holdTimer) clearInterval(this.holdTimer);
      this.holdTimer = null;
    }
    countdown(last) {
      this.tone({ freq: last ? 1760 : 880, dur: last ? 0.2 : 0.08, vol: 0.08 });
    }
    start() {
      this.seq([1047, 1319, 1568, 2093], 0.07, { vol: 0.07 });
    }
    declined() {
      this.tone({ freq: 180, dur: 0.25, type: "sawtooth", vol: 0.12 });
      this.tone({ freq: 140, dur: 0.45, type: "sawtooth", vol: 0.12, delay: 0.28 });
    }
    crash() {
      this.noise({ dur: 0.3, vol: 0.2, filter: "lowpass", from: 2000, to: 100 });
      this.seq([392, 330, 262, 196], 0.12, { vol: 0.09 });
    }
  }

  S.sound = new Sound();
})();
