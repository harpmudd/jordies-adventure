/* Original music and sound effects, synthesised live with WebAudio. */
(function (root) {
  'use strict';
  let ac = null, master, musicBus, sfxBus, echo, noiseBuf;
  let song = null, songName = '', step = 0, nextT = 0, timer = null;
  let held = false, musicOn = true, sfxOn = true, hurry = false;

  const NAMES = { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
  function freq(n) {
    const m = /^([A-G][#b]?)(\d)$/.exec(n);
    return 440 * Math.pow(2, (NAMES[m[1]] + (+m[2] + 1) * 12 - 69) / 12);
  }
  /* melody strings: note:length, length in eighth notes, '-' is a rest */
  function melody(s) {
    const out = [];
    s.trim().split(/\s+/).forEach((tok) => {
      const [n, len] = tok.split(':');
      const l = +(len || 1);
      out.push(n === '-' ? null : { f: freq(n), l });
      for (let i = 1; i < l; i++) out.push(null);
    });
    return out;
  }
  const CHORDS = {
    C: ['C', 'E', 'G'], Dm: ['D', 'F', 'A'], Em: ['E', 'G', 'B'], F: ['F', 'A', 'C'], G: ['G', 'B', 'D'], Am: ['A', 'C', 'E'],
    D: ['D', 'F#', 'A'], Bm: ['B', 'D', 'F#'], A: ['A', 'C#', 'E'], Cm: ['C', 'Eb', 'G'], Ab: ['Ab', 'C', 'Eb'],
    Bb: ['Bb', 'D', 'F'], Fm: ['F', 'Ab', 'C'], E: ['E', 'Ab', 'B'], Gm: ['G', 'Bb', 'D'], Eb: ['Eb', 'G', 'Bb']
  };

  const SONGS = {
    title: { bpm: 92, bar: 8, lead: 'bell', drums: false,
      chords: 'D Bm G A D G A D',
      tune: 'F#5:3 A5 D6:2 A5:2  B5:3 A5 F#5:4  G5:2 B5:2 D6:2 B5:2  C#6:3 B5 A5:4  F#5:3 A5 D6:2 F#6:2  E6:2 D6:2 B5:2 G5:2  A5:2 C#6:2 E6:2 C#6:2  D6:6 -:2' },
    village: { bpm: 108, bar: 6, lead: 'flute', drums: false,
      chords: 'G C G D Em C D G',
      tune: 'B4:2 D5 G5:2 F#5  E5:3 G5:2 E5  D5:2 B4 G4:2 B4  A4:4 -:2  B4:2 E5 G5:2 B5  A5:2 G5 E5:3  F#5:2 E5 D5:2 A4  G4:4 -:2' },
    woods: { bpm: 116, bar: 8, lead: 'flute', drums: true,
      chords: 'Dm C Dm G Dm F C Dm',
      tune: 'D5 F5 A5:2 G5 F5 E5:2  C5 E5 G5:3 E5 C5:2  D5 F5 A5:2 C6 A5 G5:2  B4 D5 G5:2 D5:4  A5:3 G5 F5:2 D5:2  C5 F5 A5:2 C6:4  B5 G5 E5:2 G5 E5 C5:2  D5:6 -:2' },
    fields: { bpm: 138, bar: 8, lead: 'reed', drums: true,
      chords: 'F G F C Dm G C F',
      tune: 'A4 C5 F5:2 A5:2 G5 F5  G5:2 D5 B4 D5:4  A4 C5 F5:2 A5 C6 B5:2  G5:3 E5 C5:4  D5:2 F5 A5 D6:2 C6 A5  B5:2 G5 D5 G5:2 B5:2  C6 B5 G5 E5 C5:2 E5:2  F5:6 -:2' },
    cavern: { bpm: 84, bar: 8, lead: 'bell', drums: false,
      chords: 'Am F Am E Am Dm E Am',
      tune: 'E5:2 -:2 A5:2 B5 C6  A5:6 -:2  E5:2 -:2 C6:2 B5 A5  Ab5:6 -:2  A5 -  E5 - C5:2 E5:2  F5:4 D5:2 F5:2  E5:2 Ab5:2 B5:3 D6  C6:2 A5:4 -:2' },
    castle: { bpm: 126, bar: 8, lead: 'harpsi', drums: true,
      chords: 'Cm Ab Fm G Cm Eb G Cm',
      tune: 'C5 C5 Eb5 G5 C6:2 G5:2  Ab5 G5 Eb5 C5 Eb5:4  F5 F5 Ab5 C6 F6:2 C6:2  D6 B5 G5 D5 B4:4  C5 Eb5 G5 C6 Eb6:2 D6 C6  Bb5:2 G5 Eb5 G5:2 Bb5:2  B5 G5 D5 G5 B5 D6 F6 D6  C6:4 C5:2 -:2' }
  };
  /* Christmas title: "Deck the Halls", a traditional Welsh carol in the public domain */
  SONGS.noel = { bpm: 116, bar: 8, lead: 'bell', drums: false,
    chords: 'D D A D  D D A D  A D E A  D D G D',
    tune: 'A5:3 G5 F#5:2 E5:2  D5:2 E5:2 F#5:2 D5:2  E5 F#5 G5 E5 F#5:3 E5  D5:2 C#5:2 D5:4 ' +
          'A5:3 G5 F#5:2 E5:2  D5:2 E5:2 F#5:2 D5:2  E5 F#5 G5 E5 F#5:3 E5  D5:2 C#5:2 D5:4 ' +
          'E5:3 F#5 G5:2 E5:2  F#5:3 G5 A5:2 E5:2  F#5 Ab5 A5:2 B5 C#6 D6:2  C#6:2 B5:2 A5:4 ' +
          'A5:3 G5 F#5:2 E5:2  D5:2 E5:2 F#5:2 D5:2  B5 B5 B5 B5 A5:3 G5  F#5:2 E5:2 D5:4' };
  /* a second half for each land, so the tunes wear well */
  const MORE = {
    village: ['C D Bm Em C G A D', 'E5:2 G5 C6:2 B5  A5:3 F#5:2 D5  D5:2 F#5 B5:2 A5  G5:4 -:2  E5:2 C5 E5:2 G5  B5:2 G5 D5:3  C#5:2 E5 A5:2 G5  F#5:2 E5 D5:2 -'],
    woods: ['F C Dm Am Bb F C Dm', 'A5:2 F5 A5 C6:4  G5:2 E5 G5 C5:4  F5:2 D5 F5 A5:2 D6:2  C6:2 A5 E5 A5:4  Bb5:2 F5 D5 F5:2 Bb5:2  A5 G5 F5 A5 C6:4  G5 E5 C5 E5 G5:2 Bb5:2  A5:2 F5:2 D5:4'],
    fields: ['Bb F C F Dm Bb C F', 'D5 F5 Bb5:2 D6:2 C6 Bb5  C6:2 A5 F5 C5:4  E5 G5 C6:2 B5 C6 D6:2  C6:2 A5:2 F5:4  F5:2 A5 D6 F6:2 D6:2  D6 C6 Bb5 A5 Bb5:4  G5:2 E5 G5 C6:2 Bb5:2  A5:2 F5:2 F5:4'],
    cavern: ['F C Dm Am F Dm E Am', 'A5:4 C6:2 F5:2  G5:6 E5:2  F5:2 A5:2 D6:4  C6:2 B5:2 A5:4  C6:4 A5:2 F5:2  D5:2 F5:2 A5:4  Ab5:2 B5:2 E6:4  A5:6 -:2'],
    castle: ['Eb Bb Ab Eb Fm Cm G Cm', 'Eb5 Eb5 G5 Bb5 Eb6:2 Bb5:2  D6 Bb5 F5 D5 F5:4  C6 Ab5 Eb5 C5 Eb5:2 Ab5:2  G5 Bb5 Eb6 G6:2 Eb6 Bb5:2  F5:2 Ab5 C6 F6:4  Eb6 C6 G5 Eb5 G5:4  D5 G5 B5 D6 G6:2 F6:2  Eb6:2 C6:2 C6:4']
  };
  Object.entries(MORE).forEach(([k, v]) => { SONGS[k].chords += ' ' + v[0]; SONGS[k].tune += '  ' + v[1]; });
  Object.values(SONGS).forEach((s) => { s.notes = melody(s.tune); s.prog = s.chords.split(/\s+/); });
  /* from the 1st of December through Christmas Day sleigh bells ride along with the music (not in the cavern) */
  const XMAS = !!(root.Art && root.Art.xmas);

  function init() {
    if (ac) { if (!held && ac.state !== 'running') ac.resume(); return; }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    if (navigator.audioSession) navigator.audioSession.type = 'playback';   // iOS: play even with the ringer off
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.8;
    const comp = ac.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ac.destination);
    musicBus = ac.createGain();
    musicBus.gain.value = musicOn ? 0.5 : 0;
    musicBus.connect(master);
    sfxBus = ac.createGain();
    sfxBus.gain.value = sfxOn ? 0.7 : 0;
    sfxBus.connect(master);
    echo = ac.createDelay(1);
    echo.delayTime.value = 0.27;
    const fb = ac.createGain(), lp = ac.createBiquadFilter(), wet = ac.createGain();
    fb.gain.value = 0.34;
    lp.frequency.value = 2400;
    wet.gain.value = 0.28;
    echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(wet); wet.connect(musicBus);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    makeWind();
    ac.resume();
    timer = setInterval(schedule, 40);
    if (songName) { const n = songName; songName = ''; play(n); }
  }

  function tone(dest, type, f, t, dur, vol, attack, to) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }
  function noise(dest, t, dur, vol, hp) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf;
    f.type = 'highpass';
    f.frequency.value = hp;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  const LEADS = {
    flute(f, t, d) {
      const o = tone(musicBus, 'sine', f, t, d * 1.05, 0.2, 0.04);
      tone(echo, 'triangle', f, t, d, 0.05, 0.04);
      const lfo = ac.createOscillator(), depth = ac.createGain();
      lfo.frequency.value = 5.5;
      depth.gain.value = f * 0.006;
      lfo.connect(depth); depth.connect(o.frequency);
      lfo.start(t); lfo.stop(t + d * 1.1);
    },
    bell(f, t, d) {
      tone(musicBus, 'sine', f, t, d + 0.6, 0.17);
      tone(musicBus, 'sine', f * 2.76, t, 0.25, 0.04);
      tone(echo, 'sine', f, t, d + 0.3, 0.11);
    },
    reed(f, t, d) {
      tone(musicBus, 'square', f, t, d * 0.9, 0.035, 0.03);
      tone(musicBus, 'triangle', f * 1.004, t, d * 0.9, 0.12, 0.02);
      tone(echo, 'triangle', f, t, d * 0.6, 0.05);
    },
    harpsi(f, t, d) {
      tone(musicBus, 'sawtooth', f, t, Math.min(d, 0.45), 0.05, 0.008);
      tone(musicBus, 'square', f * 2, t, 0.14, 0.018, 0.006);
      tone(echo, 'triangle', f, t, d * 0.7, 0.06);
    }
  };

  /* quiet sounds of each place, scattered at random; they follow the Sounds switch */
  let amb = '', water = false, nextAmb = 0, wind = null;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function chirp(t, f, n, gap) { for (let i = 0; i < n; i++) tone(sfxBus, 'sine', f * rnd(0.95, 1.1), t + i * gap, 0.07, 0.025, 0.01, f * rnd(1.25, 1.6)); }
  const AMB = {
    village: (t) => { chirp(t, rnd(2000, 2800), 2 + (Math.random() * 2 | 0), 0.11); return rnd(2.5, 5); },
    woods: (t) => {
      if (Math.random() < 0.2) { tone(sfxBus, 'sine', 392, t, 0.3, 0.04, 0.05, 370); tone(sfxBus, 'sine', 330, t + 0.42, 0.45, 0.045, 0.05, 311); }   // an owl
      else chirp(t, rnd(2200, 3400), 3, 0.09);
      return rnd(1.8, 4);
    },
    fields: (t) => { if (Math.random() < 0.4) chirp(t, rnd(2600, 3600), 5, 0.07); return rnd(2, 4.5); },
    cavern: (t) => { const f = rnd(900, 1500); tone(sfxBus, 'sine', f, t, 0.09, 0.07, 0.004, f * 1.9); tone(echo, 'sine', f * 1.9, t + 0.05, 0.1, 0.05); return rnd(0.8, 2.6); },
    castle: (t) => { for (let i = 0; i < 3; i++) noise(sfxBus, t + rnd(0, 0.25), 0.015, rnd(0.02, 0.06), 2500); return rnd(0.15, 0.6); }
  };
  function atmosphere() {
    if (!ac) return;
    const t = ac.currentTime;
    if (wind) wind.gain.setTargetAtTime(sfxOn && amb === 'fields' ? 0.05 : sfxOn && water ? 0.07 : 0, t, 0.4);
    if (wind) wind.filter.frequency.setTargetAtTime(water ? 1400 : 320 + Math.sin(t * 0.7) * 140, t, 0.3);
    if (!AMB[amb] || !sfxOn || t < nextAmb) return;
    nextAmb = t + AMB[amb](t + 0.02);
  }
  function makeWind() {
    const src = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
    src.buffer = noiseBuf; src.loop = true;
    filter.type = 'bandpass'; filter.frequency.value = 400; filter.Q.value = 0.7;
    gain.gain.value = 0;
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start();
    wind = { gain: gain.gain, filter };
  }

  function schedule() {
    atmosphere();
    if (!ac || !song) return;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.06;
    const eighth = 60 / (song.bpm * (hurry ? 1.22 : 1)) / 2;
    while (nextT < ac.currentTime + 0.25) {
      const i = step % song.notes.length;
      const n = song.notes[i];
      if (n) LEADS[song.lead](n.f, nextT, n.l * eighth);
      const inBar = i % song.bar;
      const ch = CHORDS[song.prog[Math.floor(i / song.bar) % song.prog.length]];
      const half = song.bar / 2;
      if (inBar === 0 || inBar === half) tone(musicBus, 'triangle', freq(ch[inBar === 0 ? 0 : 2] + '2'), nextT, eighth * half * 0.92, 0.3, 0.015);
      tone(musicBus, 'triangle', freq(ch[inBar % 3] + (inBar % 6 < 3 ? '4' : '5')), nextT, eighth * 1.6, 0.045, 0.006);
      if (inBar === 0) ch.forEach((c) => tone(musicBus, 'sine', freq(c + '3'), nextT, eighth * song.bar, 0.045, eighth * 2));
      if (song.drums) {
        if (inBar === 0 || inBar === 4) tone(musicBus, 'sine', 130, nextT, 0.13, 0.3, 0.003, 45);
        if (inBar === 2 || inBar === 6) noise(musicBus, nextT, 0.09, 0.09, 1800);
        noise(musicBus, nextT, 0.03, inBar % 2 ? 0.035 : 0.018, 7000);
      }
      if (XMAS && songName !== 'cavern') {
        const v = inBar % 2 ? 0.018 : 0.034;
        for (let k = 0; k < 3; k++) noise(musicBus, nextT + k * 0.017, 0.07, v * (1 - k * 0.25), 6500);
        if (inBar % 2 === 0) { tone(musicBus, 'sine', 4186, nextT, 0.09, 0.008); tone(musicBus, 'sine', 5274, nextT + 0.01, 0.07, 0.006); }
      }
      nextT += eighth;
      step++;
    }
  }

  function play(name) {
    if (XMAS && name === 'title') name = 'noel';
    if (songName === name) return;
    songName = name;
    if (!ac) return;
    song = SONGS[name] || null;
    step = 0;
    nextT = ac.currentTime + 0.08;
  }
  function stop() { song = null; songName = ''; }

  function run(notes, dt, type, vol, len) {
    const t = ac.currentTime + 0.01;
    notes.split(' ').forEach((n, i) => { if (n !== '-') tone(sfxBus, type, freq(n), t + i * dt, len || dt * 2, vol); });
  }
  const SFX = {
    jump: (t) => tone(sfxBus, 'square', 260, t, 0.13, 0.07, 0.005, 520),
    leap: (t) => { tone(sfxBus, 'square', 300, t, 0.24, 0.08, 0.005, 900); noise(sfxBus, t, 0.2, 0.06, 3000); },
    land: (t) => noise(sfxBus, t, 0.07, 0.12, 500),
    points: () => run('E6 A6', 0.07, 'triangle', 0.16),
    die: (t) => { tone(sfxBus, 'triangle', 620, t, 0.45, 0.16, 0.005, 160); noise(sfxBus, t, 0.12, 0.08, 1500); run('- - - - - G4 E4 C4', 0.11, 'triangle', 0.2, 0.3); },
    over: () => run('G4 - E4 - C4 - Bb3 - C3', 0.17, 'triangle', 0.3, 0.45),
    newland: () => run('C5 E5 G5 C6 - G5 C6', 0.09, 'square', 0.08, 0.22),
    rescue: () => run('D5 F#5 A5 D6 - A5 D6 F#6 - E6 F#6 A6', 0.13, 'triangle', 0.24, 0.5),
    respawn: () => run('C5 G5', 0.09, 'sine', 0.18, 0.2),
    low: (t) => tone(sfxBus, 'square', 880, t, 0.08, 0.06),
    treat: () => run('B5 E6', 0.06, 'sine', 0.14, 0.16),
    step: (t) => noise(sfxBus, t, 0.035, 0.05, 900),
    hawk: (t) => { tone(sfxBus, 'sawtooth', 1500, t, 0.28, 0.035, 0.03, 900); tone(sfxBus, 'sawtooth', 1350, t + 0.3, 0.2, 0.025, 0.02, 1000); },
    bat: (t) => { for (let i = 0; i < 3; i++) tone(sfxBus, 'square', 2600, t + i * 0.07, 0.04, 0.02, 0.004, 3600); },
    spider: (t) => { tone(sfxBus, 'sine', 620, t, 0.14, 0.09, 0.01, 280); tone(sfxBus, 'sine', 300, t + 0.14, 0.18, 0.06, 0.01, 520); },
    squirrel: (t) => { for (let i = 0; i < 9; i++) { const at = t + i * 0.055 + (i > 4 ? 0.12 : 0); tone(sfxBus, 'square', 1500 + (i % 3) * 220, at, 0.035, 0.03, 0.003, 950); noise(sfxBus, at, 0.02, 0.04, 3500); } },
    giggle: (t) => { for (let i = 0; i < 5; i++) tone(sfxBus, 'triangle', 880 + (i % 2) * 180 + i * 30, t + i * 0.1, 0.08, 0.09, 0.008, 1250 + i * 40); },
    blip: (t) => tone(sfxBus, 'triangle', 660, t, 0.08, 0.15, 0.004, 990)
  };
  function sfx(name) { if (ac && SFX[name]) SFX[name](ac.currentTime + 0.005); }

  root.Sound = {
    init, play, stop, sfx,
    ambience(name, stream) { amb = name; water = !!stream; },
    setMusic(on) { musicOn = on; if (musicBus) musicBus.gain.value = on ? 0.5 : 0; },
    setSfx(on) { sfxOn = on; if (sfxBus) sfxBus.gain.value = on ? 0.7 : 0; },
    setHurry(h) { hurry = h; },
    suspend() { held = true; if (ac) ac.suspend(); },   // stays quiet through taps until resume()
    resume() { held = false; if (ac) ac.resume(); }
  };
})(this);

