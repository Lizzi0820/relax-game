export class RepairAudio {
  constructor() {
    this.context = null;
    this.muted = false;
    this.radioPlaying = false;
    this.nextWipeAt = 0;
    this.melodyTimer = null;
    this.nextNoteAt = 0;
    this.noteIndex = 0;
  }

  async unlock() {
    if (!this.context) this.buildGraph();
    if (!this.context) return false;
    if (this.context.state === 'suspended') {
      try { await this.context.resume(); } catch { return false; }
    }
    return this.context.state === 'running';
  }

  buildGraph() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    const context = new AudioContextClass();
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.62;
    this.master.connect(context.destination);

    this.noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = this.noiseBuffer.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const white = Math.random() * 2 - 1;
      previous = previous * 0.35 + white * 0.65;
      samples[i] = previous * 0.72;
    }

    this.staticSource = context.createBufferSource();
    this.staticSource.buffer = this.noiseBuffer;
    this.staticSource.loop = true;
    this.staticFilter = context.createBiquadFilter();
    this.staticFilter.type = 'bandpass';
    this.staticFilter.frequency.value = 1600;
    this.staticFilter.Q.value = 0.65;
    this.staticGain = context.createGain();
    this.staticGain.gain.value = 0;
    this.staticSource.connect(this.staticFilter).connect(this.staticGain).connect(this.master);
    this.staticSource.start();

    this.musicFilter = context.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 600;
    this.musicGain = context.createGain();
    this.musicGain.gain.value = 0;
    this.musicFilter.connect(this.musicGain).connect(this.master);
  }

  async startRadio() {
    if (!(await this.unlock()) || this.radioPlaying) return;
    this.radioPlaying = true;
    this.nextNoteAt = this.context.currentTime + 0.05;
    this.scheduleMelody();
    this.melodyTimer = window.setInterval(() => this.scheduleMelody(), 180);
  }

  scheduleMelody() {
    if (!this.radioPlaying || !this.context) return;
    const notes = [0, 7, 4, 9, 7, 2, 4, 0, -3, 2, 0, 7, 4, 2, 0, -5];
    const base = 220;
    while (this.nextNoteAt < this.context.currentTime + 0.5) {
      const semitone = notes[this.noteIndex % notes.length];
      const frequency = base * 2 ** (semitone / 12);
      this.pluck(frequency, this.nextNoteAt, this.noteIndex % 4 === 0 ? 0.09 : 0.065);
      if (this.noteIndex % 4 === 0) this.pluck(frequency / 2, this.nextNoteAt, 0.035, 1.8);
      this.noteIndex += 1;
      this.nextNoteAt += this.noteIndex % 4 === 0 ? 0.52 : 0.43;
    }
  }

  pluck(frequency, startAt, volume, duration = 1.25) {
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, startAt);
    envelope.gain.setValueAtTime(0.0001, startAt);
    envelope.gain.exponentialRampToValueAtTime(volume, startAt + 0.035);
    envelope.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(envelope).connect(this.musicFilter);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.05);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
  }

  setTuning(clarity) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const amount = Math.max(0, Math.min(1, clarity));
    this.staticGain.gain.setTargetAtTime(0.012 + 0.19 * (1 - amount) ** 1.4, now, 0.045);
    this.musicGain.gain.setTargetAtTime(0.05 + 0.68 * amount ** 1.5, now, 0.055);
    this.musicFilter.frequency.setTargetAtTime(450 + amount * 2700, now, 0.06);
    this.staticFilter.frequency.setTargetAtTime(700 + amount * 1700, now, 0.06);
  }

  wipe(kind, speed = 0.5) {
    if (!this.context || this.context.state !== 'running' || this.muted) return;
    const now = this.context.currentTime;
    if (now < this.nextWipeAt) return;
    this.nextWipeAt = now + 0.07;

    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const envelope = this.context.createGain();
    source.buffer = this.noiseBuffer;
    source.playbackRate.value = 0.75 + Math.min(1, speed) * 0.65;
    filter.type = kind === 'rust' ? 'bandpass' : 'lowpass';
    filter.frequency.value = kind === 'rust' ? 1900 + speed * 700 : 620 + speed * 380;
    filter.Q.value = kind === 'rust' ? 0.8 : 0.5;
    const volume = kind === 'rust' ? 0.09 : 0.065;
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(volume, now + 0.018);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    source.connect(filter).connect(envelope).connect(this.master);
    source.start(now, Math.random());
    source.stop(now + 0.14);
    source.onended = () => { source.disconnect(); filter.disconnect(); envelope.disconnect(); };
  }

  detail(kind = 'dust') {
    if (!this.context || this.context.state !== 'running' || this.muted) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(kind === 'rust' ? 520 : 760, now);
    oscillator.frequency.exponentialRampToValueAtTime(kind === 'rust' ? 390 : 620, now + 0.09);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(kind === 'rust' ? 0.038 : 0.026, now + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    oscillator.connect(envelope).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.13);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
  }

  install() {
    if (!this.context || this.context.state !== 'running' || this.muted) return;
    const now = this.context.currentTime;
    [145, 92].forEach((frequency, index) => {
      const oscillator = this.context.createOscillator();
      const envelope = this.context.createGain();
      const start = now + index * 0.075;
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.65, start + 0.09);
      envelope.gain.setValueAtTime(0.11, start);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
      oscillator.connect(envelope).connect(this.master);
      oscillator.start(start);
      oscillator.stop(start + 0.12);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
    });
  }

  complete() {
    if (!this.context || this.context.state !== 'running' || this.muted) return;
    const now = this.context.currentTime;
    [261.63, 329.63, 392].forEach((frequency, index) => {
      const oscillator = this.context.createOscillator();
      const envelope = this.context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      const start = now + index * 0.12;
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(0.07, start + 0.08);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + 1.6);
      oscillator.connect(envelope).connect(this.master);
      oscillator.start(start);
      oscillator.stop(start + 1.7);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
    });
  }

  setMuted(muted) {
    this.muted = muted;
    if (!this.context) return;
    this.master.gain.setTargetAtTime(muted ? 0 : 0.62, this.context.currentTime, 0.03);
  }

  stopRadio() {
    this.radioPlaying = false;
    if (this.melodyTimer) window.clearInterval(this.melodyTimer);
    this.melodyTimer = null;
    if (!this.context) return;
    const now = this.context.currentTime;
    this.staticGain.gain.setTargetAtTime(0, now, 0.04);
    this.musicGain.gain.setTargetAtTime(0, now, 0.04);
  }

  suspend() {
    if (this.context?.state === 'running') this.context.suspend();
  }

  resume() {
    if (this.context?.state === 'suspended') this.context.resume().catch(() => {});
  }
}
