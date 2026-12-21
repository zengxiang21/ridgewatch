// Sound made from nothing: a Web Audio engine drone that follows the throttle, wind over the
// wings, and short chimes for rings, warnings and the crash. The context starts on the first
// input (browsers refuse it earlier) and nothing here needs an audio file.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engine = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function start() {
    if (ctx) return;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);

    // Engine: a sawtooth through a low-pass, its pitch and loudness following the throttle.
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 62;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start();
    engine = { osc, filter };
    engineGain = gain;

    // Wind: a loop of noise through a band-pass, louder the faster the plane.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    source.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    source.start();
  }

  function blip(frequency, duration, type = 'sine', volume = 0.2) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  function burst(duration, volume) {
    if (!ctx || muted) return;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  return {
    /** Called on the first key or click: the browser only allows sound after one. */
    unlock() {
      start();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    mute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** Every frame: the engine and the wind follow the plane. */
    update(plane) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const rpm = 0.3 + plane.throttle * 0.7;
      engine.osc.frequency.setTargetAtTime(52 + rpm * 74 + plane.speed * 0.12, t, 0.08);
      engine.filter.frequency.setTargetAtTime(320 + rpm * 760, t, 0.1);
      engineGain.gain.setTargetAtTime(plane.alive ? 0.035 + plane.throttle * 0.06 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(0.015 + Math.min(plane.speed, 130) * 0.0011, t, 0.2);
    },
    ring() {
      blip(880, 0.18, 'sine', 0.18);
      setTimeout(() => blip(1320, 0.22, 'sine', 0.14), 90);
    },
    lock() {
      blip(660, 0.12, 'square', 0.08);
    },
    warn() {
      blip(180, 0.14, 'square', 0.09);
    },
    touchdown() {
      burst(0.25, 0.35);
    },
    crash() {
      burst(1.1, 0.7);
      blip(70, 0.8, 'sawtooth', 0.25);
    },
    complete() {
      [660, 880, 1100].forEach((freq, i) => setTimeout(() => blip(freq, 0.3, 'triangle', 0.16), i * 140));
    },
    fail() {
      [330, 260, 180].forEach((freq, i) => setTimeout(() => blip(freq, 0.4, 'triangle', 0.16), i * 170));
    },
  };
}
