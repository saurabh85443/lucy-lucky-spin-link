'use strict';

const PRIZES = [
  '40% Bonus for 30 Min',
  '$50 On Chime',
  '$5 Game Credit',
  '$100 On Chime',
  '$5 Free Play',
  '$10 Free Play',
  '30% Bonus for 1 Hour',
];

// Poster wheel palette: every segment a different vivid color, like the
// owner's Lucy Lucky Spin poster (purple, gold, red, green, blue, pink, teal).
const SEGMENT_STYLES = [
  { fill: '#7b2dbe', text: '#ffffff', outline: 'rgba(46,0,84,0.65)' },
  { fill: '#f2b705', text: '#3a2403', outline: 'rgba(255,246,200,0.55)' },
  { fill: '#d90429', text: '#ffffff', outline: 'rgba(90,0,18,0.65)' },
  { fill: '#0a9d58', text: '#ffffff', outline: 'rgba(0,64,32,0.65)' },
  { fill: '#1565d8', text: '#ffffff', outline: 'rgba(0,32,92,0.65)' },
  { fill: '#e91e8c', text: '#ffffff', outline: 'rgba(92,0,52,0.65)' },
  { fill: '#00a676', text: '#ffffff', outline: 'rgba(0,64,48,0.65)' },
];

// Pick a segment style so neighbours (including last -> first wrap-around)
// never share a color, whatever the offer count (2-20).
function segmentStyle(index, count) {
  let style = SEGMENT_STYLES[index % SEGMENT_STYLES.length];
  if (index === count - 1 && count > 2) {
    const prev = SEGMENT_STYLES[(index - 1) % SEGMENT_STYLES.length];
    const first = SEGMENT_STYLES[0];
    if (style === prev || style === first) {
      style = SEGMENT_STYLES.find((s) => s !== prev && s !== first);
    }
  }
  return style;
}

// Wheel segments: active offers from /api/offers, defaults until loaded.
let prizes = PRIZES.slice();
const offersReady = loadOffers();

const wheelEl = document.getElementById('wheel');
const statusEl = document.getElementById('wheelStatus');
const errorEl = document.getElementById('error');
const unlockBtn = document.getElementById('unlockBtn');
const spinBtn = document.getElementById('spinBtn');
const nameInput = document.getElementById('name');
const codeInput = document.getElementById('code');
const modal = document.getElementById('resultModal');
const resultText = document.getElementById('resultText');

let wonPrize = null;
let playerName = '';
let usedCode = '';
let currentRotation = 0;
let spinning = false;

function polar(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function loadOffers() {
  try {
    const res = await fetch('/api/offers');
    const data = await res.json().catch(() => ({}));
    const offers = Array.isArray(data.offers)
      ? data.offers.filter((o) => typeof o === 'string' && o.trim()).slice(0, 20)
      : [];
    if (offers.length >= 2) {
      prizes = offers;
      buildWheel();
    }
  } catch {
    /* keep the default prizes */
  }
}

function buildWheel() {
  const size = 440;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2;
  const seg = 360 / prizes.length;
  const fontSize = prizes.length <= 7 ? 21 : prizes.length <= 10 ? 17 : prizes.length <= 14 ? 14 : 12;
  const lineHeight = fontSize + 3;
  const maxLine = prizes.length <= 7 ? 11 : prizes.length <= 12 ? 9 : 7;
  let parts = '';

  prizes.forEach((prize, i) => {
    const start = i * seg;
    const end = start + seg;
    const [x1, y1] = polar(cx, cy, r, start);
    const [x2, y2] = polar(cx, cy, r, end);
    const style = segmentStyle(i, prizes.length);
    parts += `<path d="M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z" fill="${style.fill}" stroke="#d4af37" stroke-width="2.5"/>`;

    const mid = start + seg / 2;
    const [tx, ty] = polar(cx, cy, r * 0.68, mid);
    const words = prize.split(' ');
    const lines = [];
    let line = '';
    words.forEach((word) => {
      if ((line + ' ' + word).trim().length > maxLine && line) {
        lines.push(line);
        line = word;
      } else {
        line = (line + ' ' + word).trim();
      }
    });
    if (line) lines.push(line);
    const tspans = lines
      .map((text, idx) => `<tspan x="0" dy="${idx === 0 ? -(lines.length - 1) * (lineHeight / 2) : lineHeight}">${escapeXml(text)}</tspan>`)
      .join('');
    const giftY = ((lines.length - 1) * lineHeight) / 2 + fontSize * 1.25;
    const giftSize = Math.round(fontSize * 1.15);
    parts += `<g transform="translate(${tx} ${ty}) rotate(${mid})"><text text-anchor="middle" font-family="Georgia, serif" font-weight="bold" font-size="${fontSize}" fill="${style.text}" stroke="${style.outline}" stroke-width="3" paint-order="stroke" stroke-linejoin="round" style="text-shadow:0 1px 3px rgba(0,0,0,0.45)">${tspans}</text><text x="0" y="${giftY}" text-anchor="middle" font-size="${giftSize}" aria-hidden="true">🎁</text></g>`;
  });

  const sheen = `<defs><radialGradient id="wheelSheen" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffffff" stop-opacity="0.16"/><stop offset="55%" stop-color="#ffffff" stop-opacity="0"/><stop offset="100%" stop-color="#000000" stop-opacity="0.30"/></radialGradient></defs><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#wheelSheen)" pointer-events="none"/>`;
  wheelEl.innerHTML = `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="Prize wheel with ${escapeXml(prizes.join(', '))}">${parts}${sheen}</svg>`;
}

function showError(message) {
  errorEl.textContent = message;
  errorEl.hidden = !message;
}

async function unlock() {
  showError('');
  const name = nameInput.value.trim();
  const code = codeInput.value.trim().toUpperCase();
  if (!name) return showError('Please enter your name.');
  if (!code) return showError('Please enter your access code.');

  unlockBtn.disabled = true;
  unlockBtn.textContent = 'CHECKING…';
  try {
    const res = await fetch('/api/redeem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');

    await Promise.race([
      offersReady,
      new Promise((resolve) => { window.setTimeout(resolve, 3000); }),
    ]);
    wonPrize = data.prize;
    if (wonPrize && !prizes.includes(wonPrize)) {
      // Offer was deactivated/deleted after this code was issued:
      // temporarily add it so the wheel can land on the real prize.
      prizes = prizes.concat(wonPrize);
      buildWheel();
    }
    playerName = data.name;
    usedCode = data.code;
    wheelEl.classList.remove('locked');
    document.getElementById('lockIcon').textContent = '👑';
    statusEl.textContent = `🎄 Good luck, ${playerName}! Your Christmas wheel is unlocked — press SPIN NOW.`;
    spinBtn.disabled = false;
    unlockBtn.textContent = 'SPIN UNLOCKED ✓';
    nameInput.disabled = true;
    codeInput.disabled = true;
    spinBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (err) {
    showError(err.message);
    unlockBtn.disabled = false;
    unlockBtn.textContent = 'UNLOCK MY SPIN';
  }
}

function spin() {
  if (!wonPrize || spinning) return;
  spinning = true;
  spinBtn.disabled = true;
  spinBtn.textContent = 'SPINNING…';

  const index = Math.max(0, prizes.indexOf(wonPrize));
  const seg = 360 / prizes.length;
  const center = index * seg + seg / 2;
  const jitter = (Math.random() - 0.5) * seg * 0.55;
  const targetMod = ((360 - center + jitter) % 360 + 360) % 360;
  const currentMod = ((currentRotation % 360) + 360) % 360;
  const delta = ((targetMod - currentMod) % 360 + 360) % 360;
  const totalDegrees = 360 * 6 + delta;
  currentRotation += totalDegrees;
  wheelEl.style.transform = `rotate(${currentRotation}deg)`;
  if (window.llSpinSound) window.llSpinSound.spinStart(totalDegrees, seg);

  window.setTimeout(() => {
    spinning = false;
    spinBtn.textContent = 'SPIN USED';
    statusEl.textContent = `🎄🎁 Merry Christmas, ${playerName}! You won: ${wonPrize}`;
    resultText.innerHTML =
      `🎅 Merry Christmas, <strong>${escapeXml(playerName)}</strong>! You won<br><strong style="font-size:1.35rem;color:#f6e27a">${escapeXml(wonPrize)}</strong>` +
      `<br><br>Your code: <strong>${escapeXml(usedCode)}</strong><br><br>📸 <strong>Take a screenshot of this winning screen</strong> and send it to our <strong>Lucy Lynn Official</strong> page on Messenger to claim your reward. 🎁`;
    modal.hidden = false;
    if (window.llSpinSound) window.llSpinSound.winChime();
  }, 5700);
}

unlockBtn.addEventListener('click', unlock);
spinBtn.addEventListener('click', spin);
document.getElementById('closeModal').addEventListener('click', () => {
  modal.hidden = true;
});
[ nameInput, codeInput ].forEach((input) => {
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') unlock();
  });
});


/* ---------------- Christmas music: "Jingle Bells" ----------------
 * Public-domain melody arranged for WebAudio — no audio files.
 * Bright music-box melody over warm chord pads, soft bass, gentle
 * arpeggios and sleigh-bell shaker, with a touch of generated reverb.
 * Browsers block sound before the first user gesture, so we try on
 * load and otherwise start on the first tap/click/keypress.
 * The 🔔/🔇 button mutes/unmutes; the choice is kept for this session.
 */
(function christmasMusic() {
  const toggleBtn = document.getElementById('musicToggle');
  if (!toggleBtn) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    toggleBtn.hidden = true;
    return;
  }

  // Chorus of "Jingle Bells": [note, beats], bright C5-G5 register.
  const NOTE = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99 };
  const MELODY = [
    ['E', 1], ['E', 1], ['E', 2],
    ['E', 1], ['E', 1], ['E', 2],
    ['E', 1], ['G', 1], ['C', 1.5], ['D', 0.5], ['E', 4],
    ['F', 1], ['F', 1], ['F', 1.5], ['F', 0.5],
    ['F', 1], ['E', 1], ['E', 1], ['E', 1],
    ['E', 1], ['D', 1], ['D', 1], ['E', 1], ['D', 2], ['G', 2],
    ['E', 1], ['E', 1], ['E', 2],
    ['E', 1], ['E', 1], ['E', 2],
    ['E', 1], ['G', 1], ['C', 1.5], ['D', 0.5], ['E', 4],
    ['F', 1], ['F', 1], ['F', 1.5], ['F', 0.5],
    ['F', 1], ['E', 1], ['E', 1], ['E', 1],
    ['G', 1], ['G', 1], ['F', 1], ['D', 1], ['C', 4],
  ];
  const BEAT_SECONDS = 0.38; // lively sleigh tempo
  const LOOP_PAUSE_MS = 1800;
  const MUSIC_LEVEL = 0.42; // pleasant background level (via compressor)
  const DUCK_LEVEL = 0.12; // while the wheel spins

  // Harmony for the 16 bars of the chorus: [startBeat, chord, beats].
  // C major: mostly C, with F and G/G7 where the melody calls for it.
  const CHORDS = {
    C: { bass: 130.81, tones: [261.63, 329.63, 392.0] }, // C3 | C4 E4 G4
    F: { bass: 174.61, tones: [174.61, 220.0, 261.63] }, // F3 | F3 A3 C4
    G: { bass: 196.0, tones: [196.0, 246.94, 293.66] }, // G3 | G3 B3 D4
    G7: { bass: 196.0, tones: [246.94, 293.66, 349.23] }, // G3 | B3 D4 F4
  };
  const HARMONY = [
    [0, 'C', 4], [4, 'C', 4], [8, 'C', 4], [12, 'C', 4],
    [16, 'F', 4], [20, 'F', 2], [22, 'C', 2], [24, 'G', 4], [28, 'G7', 4],
    [32, 'C', 4], [36, 'C', 4], [40, 'C', 4], [44, 'C', 4],
    [48, 'F', 4], [52, 'F', 2], [54, 'C', 2], [56, 'G7', 4], [60, 'C', 4],
  ];
  const TOTAL_BEATS = 64;

  let ctx = null;
  let master = null;
  let reverbSend = null;
  let noiseBuffer = null;
  let sfxGain = null;
  let sfxNodes = [];
  let sfxActive = false;
  let loopTimer = null;
  let scheduled = [];
  let playing = false;
  let muted = false;
  try {
    muted = window.sessionStorage.getItem('ll-music-muted') === '1';
  } catch {
    muted = false;
  }

  function updateToggle() {
    toggleBtn.textContent = muted ? '🔇' : '🔔';
    toggleBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
    toggleBtn.setAttribute(
      'aria-label',
      muted ? 'Turn Christmas music on' : 'Turn Christmas music off'
    );
  }

  function ensureContext() {
    if (!ctx) {
      ctx = new AudioCtx();
      // Gentle compressor keeps the full arrangement smooth, no clipping.
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -20;
      compressor.knee.value = 24;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.01;
      compressor.release.value = 0.24;
      compressor.connect(ctx.destination);

      master = ctx.createGain();
      master.gain.value = MUSIC_LEVEL;
      master.connect(compressor);

      // Generated hall reverb: stereo noise impulse with smooth decay.
      const seconds = 1.9;
      const impulse = ctx.createBuffer(
        2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
      for (let ch = 0; ch < 2; ch += 1) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < data.length; i += 1) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.6);
        }
      }
      const reverb = ctx.createConvolver();
      reverb.buffer = impulse;
      const wet = ctx.createGain();
      wet.gain.value = 0.32;
      reverb.connect(wet);
      wet.connect(master);
      reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.5;
      reverbSend.connect(reverb);

      // Shared white-noise buffer for sleigh bells / whoosh.
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const noise = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noise.length; i += 1) noise[i] = Math.random() * 2 - 1;

      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.5;
      sfxGain.connect(compressor);
    }
    return ctx;
  }

  // Music-box bell: sine fundamental, soft harmonics and a faint
  // inharmonic partial for that glockenspiel sparkle, long smooth decay.
  function bell(freq, startAt, beats, dest, level) {
    const ringSeconds = Math.max(1.25, beats * BEAT_SECONDS * 2.1);
    const out = ctx.createGain();
    out.gain.value = level || 1;
    out.connect(dest || master);
    if (!dest) out.connect(reverbSend); // melody gets the hall glow
    [[1, 0.5], [2, 0.17], [3, 0.055], [4.16, 0.028]].forEach(
      ([multiple, peak]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq * multiple;
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(peak, startAt + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + ringSeconds);
        osc.connect(gain);
        gain.connect(out);
        osc.start(startAt);
        osc.stop(startAt + ringSeconds + 0.05);
        scheduled.push(osc);
      }
    );
  }

  // Warm chord pad: detuned triangle pairs through a soft lowpass.
  function pad(tones, startAt, beats) {
    const seconds = beats * BEAT_SECONDS;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.4;
    filter.connect(master);
    filter.connect(reverbSend);
    tones.forEach((freq) => {
      [-5, 5].forEach((cents) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        osc.detune.value = cents;
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.045, startAt + 0.14);
        gain.gain.setValueAtTime(0.045, startAt + Math.max(0.14, seconds - 0.18));
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + seconds + 0.12);
        osc.connect(gain);
        gain.connect(filter);
        osc.start(startAt);
        osc.stop(startAt + seconds + 0.2);
        scheduled.push(osc);
      });
    });
  }

  // Soft round bass on each chord change, with a gentle fifth bounce.
  function bass(freq, startAt, beats) {
    const seconds = beats * BEAT_SECONDS;
    [[freq, startAt, 0.16], [freq * 1.5, startAt + seconds / 2, 0.08]].forEach(
      ([f, at, peak]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(peak, at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds / 2 + 0.15);
        osc.connect(gain);
        gain.connect(master);
        osc.start(at);
        osc.stop(at + seconds / 2 + 0.25);
        scheduled.push(osc);
      }
    );
  }

  // Very soft sleigh-bell shaker: tiny highpassed noise ticks,
  // accented on the beat, lighter on the offbeat.
  function sleighBell(startAt, peak) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(peak, startAt + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.09);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    gain.connect(reverbSend);
    source.start(startAt, Math.random() * 0.5);
    source.stop(startAt + 0.12);
    scheduled.push(source);
  }

  function scheduleLoop() {
    if (!playing || muted || !ctx || ctx.state !== 'running') return;
    scheduled = [];
    const startAt = ctx.currentTime + 0.08;
    const beatAt = (beat) => startAt + beat * BEAT_SECONDS;

    // Melody (music box).
    let beat = 0;
    MELODY.forEach(([note, beats]) => {
      bell(NOTE[note], beatAt(beat), beats);
      beat += beats;
    });

    // Accompaniment: pad + bass + quiet arpeggio per chord.
    HARMONY.forEach(([startBeat, name, beats]) => {
      const chord = CHORDS[name];
      pad(chord.tones, beatAt(startBeat), beats);
      bass(chord.bass, beatAt(startBeat), beats);
      const pattern = [0, 1, 2, 1];
      for (let i = 0; i < beats * 2; i += 1) {
        const tone = chord.tones[pattern[i % pattern.length]] * 2;
        bell(tone, beatAt(startBeat + i * 0.5), 0.5, null, 0.16);
      }
    });

    // Sleigh bells on every beat and offbeat.
    for (let b = 0; b < TOTAL_BEATS; b += 1) {
      sleighBell(beatAt(b), b % 2 === 0 ? 0.055 : 0.04);
      sleighBell(beatAt(b + 0.5), 0.022);
    }

    const loopMs = (beatAt(TOTAL_BEATS) - ctx.currentTime) * 1000 + LOOP_PAUSE_MS;
    window.clearTimeout(loopTimer);
    loopTimer = window.setTimeout(scheduleLoop, loopMs);
  }

  function stopSound() {
    window.clearTimeout(loopTimer);
    loopTimer = null;
    scheduled.forEach((osc) => {
      try { osc.stop(); } catch { /* already stopped */ }
    });
    scheduled = [];
  }

  async function start() {
    if (muted || playing) return;
    ensureContext();
    try {
      await ctx.resume();
    } catch {
      return; // still blocked; the first-gesture listener will retry
    }
    if (ctx.state !== 'running' || muted || playing) return;
    playing = true;
    scheduleLoop();
  }

  function pause() {
    playing = false;
    stopSound();
    stopSfx();
    if (ctx && ctx.state === 'running' && !sfxActive) ctx.suspend().catch(() => {});
  }

  function stopSfx() {
    sfxNodes.forEach((node) => {
      try { node.stop(); } catch { /* already stopped */ }
    });
    sfxNodes = [];
    sfxActive = false;
    if (master && ctx) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(MUSIC_LEVEL, ctx.currentTime, 0.1);
    }
  }

  /* ---- spin sound effects, synced to the CSS wheel transition ----
   * styles.css: .wheel { transition: transform 5.5s cubic-bezier(0.12, 0.8, 0.08, 1) }
   * A tick sounds each time a segment boundary passes the pointer, i.e.
   * every `seg` degrees of rotation. Inverting the cubic-bezier easing
   * gives the exact time each boundary crosses, so ticks start fast and
   * slow down exactly with the wheel. */
  const SPIN_SECONDS = 5.5;
  const BEZIER = [0.12, 0.8, 0.08, 1];
  function bezierAt(t, a, b) {
    const u = 1 - t;
    return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
  }
  function timeForProgress(progress) {
    // progress = eased fraction of rotation; find time fraction x with y(x)=progress
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 40; i += 1) {
      const mid = (lo + hi) / 2;
      if (bezierAt(mid, BEZIER[1], BEZIER[3]) < progress) lo = mid;
      else hi = mid;
    }
    return bezierAt((lo + hi) / 2, BEZIER[0], BEZIER[2]);
  }

  function tick(at, strength) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400;
    filter.Q.value = 6;
    osc.type = 'square';
    osc.frequency.setValueAtTime(2100, at);
    osc.frequency.exponentialRampToValueAtTime(1100, at + 0.028);
    const peak = 0.05 + 0.16 * strength;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(sfxGain);
    osc.start(at);
    osc.stop(at + 0.06);
    sfxNodes.push(osc);
  }

  function whoosh(at) {
    const seconds = 0.7;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(350, at);
    filter.frequency.exponentialRampToValueAtTime(1900, at + 0.32);
    filter.frequency.exponentialRampToValueAtTime(500, at + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.14, at + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(sfxGain);
    source.start(at);
    source.stop(at + seconds + 0.05);
    sfxNodes.push(source);
  }

  async function spinStart(totalDegrees, segDegrees) {
    if (muted) return;
    ensureContext();
    try { await ctx.resume(); } catch { return; }
    if (ctx.state !== 'running' || muted) return;
    stopSfx();
    sfxActive = true;
    const reduced = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Duck the background music while the wheel spins.
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(DUCK_LEVEL, ctx.currentTime, 0.08);
    master.gain.setTargetAtTime(MUSIC_LEVEL, ctx.currentTime + SPIN_SECONDS + 0.3, 0.25);
    const startAt = ctx.currentTime + 0.02;
    whoosh(startAt);
    if (!reduced && segDegrees > 0) {
      const tickCount = Math.floor(totalDegrees / segDegrees);
      let lastAt = -1;
      for (let k = 1; k <= tickCount; k += 1) {
        const progress = (k * segDegrees) / totalDegrees;
        const at = startAt + timeForProgress(progress) * SPIN_SECONDS;
        if (at - lastAt < 0.032) continue; // merge impossibly fast early ticks
        // Strength follows wheel speed: strong while fast, gentle at the end.
        const strength = Math.max(0.15, Math.min(1, 1.15 - progress * 1.25));
        tick(at, strength);
        lastAt = at;
      }
    }
    window.setTimeout(() => { sfxActive = false; sfxNodes = []; },
      (SPIN_SECONDS + 0.6) * 1000);
  }

  function winChime() {
    if (muted || !ctx || ctx.state !== 'running') return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]; // C E G C E G
    const startAt = ctx.currentTime + 0.03;
    notes.forEach((freq, i) => bell(freq, startAt + i * 0.13, 1.6, sfxGain));
    bell(2093.0, startAt + notes.length * 0.13, 2.4, sfxGain); // sparkle top note
  }

  window.llSpinSound = { spinStart, winChime };

  // First user gesture anywhere (except the toggle itself) starts music
  // if autoplay was blocked. Listeners stay until music is playing.
  function onFirstGesture(event) {
    if (event.target && event.target.closest && event.target.closest('#musicToggle')) return;
    if (!muted && !playing) start();
  }
  window.addEventListener('pointerdown', onFirstGesture, { passive: true });
  window.addEventListener('touchstart', onFirstGesture, { passive: true });
  window.addEventListener('keydown', onFirstGesture);

  toggleBtn.addEventListener('click', () => {
    muted = !muted;
    try {
      window.sessionStorage.setItem('ll-music-muted', muted ? '1' : '0');
    } catch {
      /* session storage unavailable; keep choice in memory */
    }
    updateToggle();
    if (muted) pause();
    else start(); // the tap itself is the gesture browsers require
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (playing) pause();
    } else if (!muted) {
      start();
    }
  });

  updateToggle();
  if (!muted) start(); // try autoplay; falls back to first gesture
})();

buildWheel();
