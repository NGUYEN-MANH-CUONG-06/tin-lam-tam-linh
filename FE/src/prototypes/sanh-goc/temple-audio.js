const MUTE_STORAGE_KEY = 'tltl-sanh-muted-v1';
const AMBIENT_STORAGE_KEY = 'tltl-sanh-ambient-v1';

/**
 * Hệ thống âm thanh Chánh Điện 3D:
 * - Nhạc thiền nền thanh tịnh (/audio/somnium.mp3) + tiếng gió rừng trúc dịu nhẹ
 * - Chuông thiền bước qua Cổng Tam Quan (/audio/meditation-bowl.mp3)
 * - Đại Hồng Chung trầm hùng (/audio/zen-temple-bell-huge.mp3 & /audio/zen-temple-bell.mp3)
 * - Tiếng gõ mõ gỗ trầm ấm rõ nét (Web Audio dual-cavity formant + compressor)
 * - Tiếng lắc ống xăm tre & tiếng nảy quẻ xăm linh ứng
 * - Chuông khánh nhẹ khi dâng hương lên lư đồng
 */
export function createTempleAudio() {
  let muted = false;
  let ambientEnabled = true;

  try {
    muted = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    const storedAmbient = localStorage.getItem(AMBIENT_STORAGE_KEY);
    if (storedAmbient !== null) {
      ambientEnabled = storedAmbient !== '0';
    }
  } catch {
    // Private browsing keeps default sound ON.
  }

  let context = null;
  let masterGain = null;
  let ambientNodes = null;
  let noiseBuffer = null;
  let disposed = false;
  let bgmStarted = false;
  let sceneReady = false;
  let fortuneRevealTimer = 0;
  const timers = new Set();

  function createMediaClip(src, volume, loop = false) {
    try {
      const saveData = Boolean(
        typeof navigator !== 'undefined' && navigator.connection?.saveData
      );
      const el = new Audio(src);
      el.preload = saveData ? 'none' : 'metadata';
      el.loop = loop;
      el.volume = volume;
      return el;
    } catch {
      return null;
    }
  }

  let bgmAudio = null;
  const greatBellAudio = createMediaClip('/audio/zen-temple-bell-huge.mp3', 0.92, false);
  const clearBellAudio = createMediaClip('/audio/zen-temple-bell.mp3', 0.78, false);
  const bowlAudio = createMediaClip('/audio/meditation-bowl.mp3', 0.68, false);

  function scheduleTimeout(fn, delayMs) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, delayMs);
    timers.add(id);
    return id;
  }

  function ensureContext() {
    if (disposed) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!context) {
      try {
        context = new AudioCtx();
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 18;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.2;

        masterGain = context.createGain();
        masterGain.gain.value = muted ? 0 : 1;
        masterGain.connect(compressor);
        compressor.connect(context.destination);
      } catch {
        context = null;
        return null;
      }
    }
    return context;
  }

  function withRunningContext(fn) {
    if (muted || disposed) return;
    const ctx = ensureContext();
    if (!ctx) return;

    if (ctx.state === 'running') {
      fn(ctx);
    } else {
      ctx.resume()
        .then(() => {
          if (!muted && !disposed) fn(ctx);
        })
        .catch(() => {});
    }
  }

  function getNoiseBuffer(ctx) {
    if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
      return noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 2.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    noiseBuffer = buffer;
    return buffer;
  }

  function syncBgm(forceLoad = false) {
    if (disposed) return;
    const shouldPlay = !muted && ambientEnabled && !document.hidden;
    if (!bgmAudio && shouldPlay && (sceneReady || forceLoad)) {
      bgmAudio = createMediaClip('/audio/somnium.mp3', 0.38, true);
    }
    if (!bgmAudio) return;
    bgmAudio.muted = muted;

    if (!shouldPlay) {
      if (!bgmAudio.paused) bgmAudio.pause();
      return;
    }

    if (bgmAudio.paused) {
      const playPromise = bgmAudio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            bgmStarted = true;
          })
          .catch(() => {
            // Trình duyệt chờ thao tác chạm/click đầu tiên của người dùng để phát nhạc nền
            bgmStarted = false;
          });
      }
    }
  }

  function syncAmbient() {
    if (disposed) return;
    syncBgm();

    const shouldPlay = !muted && ambientEnabled && !document.hidden;
    if (!shouldPlay) {
      if (ambientNodes && context) {
        const now = context.currentTime;
        ambientNodes.gain.gain.cancelScheduledValues(now);
        ambientNodes.gain.gain.setTargetAtTime(0.0001, now, 0.25);
      }
      return;
    }

    const ctx = ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    if (!ambientNodes) {
      const source = ctx.createBufferSource();
      source.buffer = getNoiseBuffer(ctx);
      source.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 480;
      lowpass.Q.value = 0.75;

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 115;

      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.12;
      lfoDepth.gain.value = 165;
      lfo.connect(lfoDepth);
      lfoDepth.connect(lowpass.frequency);

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(masterGain);

      source.start();
      lfo.start();
      ambientNodes = { source, lfo, gain };
    }

    const now = ctx.currentTime;
    ambientNodes.gain.gain.cancelScheduledValues(now);
    ambientNodes.gain.gain.setTargetAtTime(0.065, now, 0.7);
  }

  function unlock() {
    if (disposed) return;
    syncBgm();
    const ctx = ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended' && !muted) {
      ctx.resume()
        .then(() => syncAmbient())
        .catch(() => {});
    } else {
      syncAmbient();
    }
  }

  function playSynthesizedBell(volumeScale = 1) {
    withRunningContext((ctx) => {
      const start = ctx.currentTime;
      const tones = [
        [196, 0.18 * volumeScale, 6.6],
        [294.8, 0.095 * volumeScale, 5.4],
        [392.6, 0.065 * volumeScale, 4.6],
        [531.5, 0.032 * volumeScale, 3.2],
        [788, 0.016 * volumeScale, 2.2]
      ];

      for (const [frequency, volume, duration] of tones) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(frequency, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(volume, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(start);
        osc.stop(start + duration + 0.08);
      }
    });
  }

  function playEntranceBell() {
    if (muted || disposed) return;
    unlock();

    if (bowlAudio) {
      try {
        bowlAudio.currentTime = 0;
        bowlAudio.muted = muted;
        bowlAudio.volume = 0.68;
        const p = bowlAudio.play();
        if (p !== undefined) {
          p.catch(() => playSynthesizedBell(0.95));
        }
        return;
      } catch {
        // Fallback below
      }
    }
    playSynthesizedBell(0.95);
  }

  function playGreatBell() {
    if (muted || disposed) return;
    unlock();

    let played = false;
    let synthFallbackTriggered = false;
    const triggerSynthFallback = () => {
      if (synthFallbackTriggered) return;
      synthFallbackTriggered = true;
      playSynthesizedBell(1.25);
    };

    for (const clip of [greatBellAudio, clearBellAudio]) {
      if (!clip) continue;
      try {
        clip.currentTime = 0;
        clip.muted = muted;
        const p = clip.play();
        played = true;
        if (p !== undefined) {
          p.catch(triggerSynthFallback);
        }
      } catch {
        // Ignore
      }
    }

    if (!played) {
      triggerSynthFallback();
    }
  }

  /**
   * Tiếng gõ mõ gỗ trầm ấm rõ nét ("Cốc!"), khớp chính xác khung hình dùi chạm mõ.
   */
  function playWoodenFishStrike(ctx, atTime) {
    if (muted || disposed) return;
    const start = Math.max(ctx.currentTime, atTime ?? ctx.currentTime);

    const partials = [
      { type: 'sine', f0: 610, f1: 566, amp: 0.68, decay: 0.27 },
      { type: 'triangle', f0: 915, f1: 870, amp: 0.32, decay: 0.14 },
      { type: 'sine', f0: 322, f1: 302, amp: 0.30, decay: 0.20 }
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(p.f0, start);
      osc.frequency.exponentialRampToValueAtTime(p.f1, start + 0.045);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(p.amp, start + 0.0035);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + p.decay);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(start);
      osc.stop(start + p.decay + 0.04);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(1460, start);
    bandpass.Q.value = 3.2;

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.0001, start);
    clickGain.gain.linearRampToValueAtTime(0.52, start + 0.002);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.032);

    noise.connect(bandpass);
    bandpass.connect(clickGain);
    clickGain.connect(masterGain);
    noise.start(start, 0.1, 0.06);
    noise.stop(start + 0.045);
  }

  function playWoodenFish({ impactDelayMs = 295 } = {}) {
    unlock();
    withRunningContext((ctx) => {
      playWoodenFishStrike(ctx, ctx.currentTime + impactDelayMs / 1000);
    });
  }

  function playBambooGrain(ctx, start, pitchScale = 1, strength = 1) {
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1760 * pitchScale, start);
    filter.Q.value = 6.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.36 * strength, start + 0.0025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.048);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    noise.start(start, (start * 0.37) % 1.6, 0.07);
    noise.stop(start + 0.06);

    const stickTone = ctx.createOscillator();
    const toneGain = ctx.createGain();
    stickTone.type = 'triangle';
    stickTone.frequency.setValueAtTime(1340 * pitchScale, start);
    stickTone.frequency.exponentialRampToValueAtTime(980 * pitchScale, start + 0.028);

    toneGain.gain.setValueAtTime(0.0001, start);
    toneGain.gain.linearRampToValueAtTime(0.14 * strength, start + 0.002);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.038);

    stickTone.connect(toneGain);
    toneGain.connect(masterGain);
    stickTone.start(start);
    stickTone.stop(start + 0.045);
  }

  function playFortuneShake({ onStickRevealed } = {}) {
    if (fortuneRevealTimer) {
      clearTimeout(fortuneRevealTimer);
      timers.delete(fortuneRevealTimer);
      fortuneRevealTimer = 0;
    }
    if (typeof onStickRevealed === 'function') {
      fortuneRevealTimer = scheduleTimeout(() => {
        fortuneRevealTimer = 0;
        onStickRevealed();
      }, 1780);
    }
    unlock();
    withRunningContext((ctx) => {
      const base = ctx.currentTime;
      const hitOffsets = [
        0.16, 0.27, 0.37, 0.48, 0.58, 0.69,
        0.80, 0.92, 1.04, 1.17, 1.31, 1.46
      ];
      hitOffsets.forEach((offset, index) => {
        const envelope = Math.sin(((index + 1) / (hitOffsets.length + 1)) * Math.PI);
        const pitch = 0.88 + ((index * 7) % 5) * 0.07;
        playBambooGrain(ctx, base + offset, pitch, 0.65 + envelope * 0.55);
      });

      const revealAt = base + 1.76;
      playBambooGrain(ctx, revealAt, 1.24, 1.1);
      for (const [freq, amp, dur] of [[528, 0.14, 2.4], [1056, 0.065, 1.6]]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, revealAt);
        gain.gain.setValueAtTime(0.0001, revealAt);
        gain.gain.linearRampToValueAtTime(amp, revealAt + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, revealAt + dur);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(revealAt);
        osc.stop(revealAt + dur + 0.05);
      }
    });
  }

  function playIncenseChime() {
    if (muted || disposed) return;
    unlock();

    if (bowlAudio) {
      try {
        bowlAudio.currentTime = 0;
        bowlAudio.muted = muted;
        bowlAudio.volume = 0.55;
        bowlAudio.play().catch(() => {});
      } catch {
        // Ignore
      }
    }

    withRunningContext((ctx) => {
      const start = ctx.currentTime;
      for (const [freq, amp, dur] of [[432, 0.12, 3.2], [864, 0.05, 2.2], [648, 0.038, 2.6]]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(amp, start + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(start);
        osc.stop(start + dur + 0.06);
      }
    });
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    } catch {}

    for (const clip of [bgmAudio, greatBellAudio, clearBellAudio, bowlAudio]) {
      if (!clip) continue;
      clip.muted = muted;
      if (muted && !clip.paused) clip.pause();
    }

    if (masterGain && context) {
      const now = context.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.05);
    }

    if (!muted) {
      unlock();
    } else {
      syncAmbient();
    }
    return muted;
  }

  function toggleMuted() {
    return setMuted(!muted);
  }

  function setAmbientEnabled(nextEnabled) {
    ambientEnabled = Boolean(nextEnabled);
    try {
      localStorage.setItem(AMBIENT_STORAGE_KEY, ambientEnabled ? '1' : '0');
    } catch {}
    if (ambientEnabled && !muted) {
      unlock();
    } else {
      syncAmbient();
    }
    return ambientEnabled;
  }

  function onVisibilityChange() {
    if (!context && !bgmAudio) return;
    if (document.hidden) {
      if (bgmAudio && !bgmAudio.paused) bgmAudio.pause();
      if (context?.state === 'running') {
        context.suspend().catch(() => {});
      }
    } else if (!muted) {
      syncBgm();
      if (context?.state === 'suspended') {
        context.resume().then(() => syncAmbient()).catch(() => {});
      } else {
        syncAmbient();
      }
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange);

  function dispose() {
    if (disposed) return;
    disposed = true;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    fortuneRevealTimer = 0;
    for (const id of timers) clearTimeout(id);
    timers.clear();

    for (const clip of [bgmAudio, greatBellAudio, clearBellAudio, bowlAudio]) {
      if (!clip) continue;
      try {
        clip.pause();
        clip.removeAttribute('src');
      } catch {}
    }

    try {
      ambientNodes?.source?.stop();
      ambientNodes?.lfo?.stop();
    } catch {}
    ambientNodes = null;

    if (context) {
      context.close().catch(() => {});
      context = null;
      masterGain = null;
    }
  }

  function markSceneReady() {
    sceneReady = true;
    syncBgm();
  }

  return {
    unlock,
    markSceneReady,
    playEntranceBell,
    playGreatBell,
    playWoodenFish,
    playFortuneShake,
    playIncenseChime,
    isMuted: () => muted,
    isAmbientEnabled: () => ambientEnabled,
    isBgmPlaying: () => Boolean(bgmStarted && bgmAudio && !bgmAudio.paused),
    setMuted,
    toggleMuted,
    setAmbientEnabled,
    dispose
  };
}
