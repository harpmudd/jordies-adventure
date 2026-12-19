/* Original music and sound effects, synthesised live with WebAudio.
   Each land has its own tune in two halves (A and B), played through a little arrangement: the tune comes round
   several times, each time on a different instrument, with harmony, a different accompaniment or the drums in,
   so a long stay in one place never sounds like the same loop. */
(function (root) {
  'use strict';
  let ac = null, master, musicBus, sfxBus, echo, room, noiseBuf, waves;
  const MUSIC_VOL = 0.5, SFX_VOL = 0.7;
  let song = null, songName = '', pass = 0, pos = 0, nextT = 0, timer = null;
  let held = false, musicOn = true, sfxOn = true, hurry = false;

  const NAMES = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  const midiOf = (n) => { const m = /^([A-G][#b]?)(\d)$/.exec(n); return NAMES[m[1]] + (+m[2] + 1) * 12; };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const freq = (n) => hz(midiOf(n));
  /* melody strings: note:length, length in eighth notes, '-' is a rest */
  function melody(s) {
    const out = [];
    s.trim().split(/\s+/).forEach((tok) => {
      const [n, len] = tok.split(':');
      const l = +(len || 1);
      out.push(n === '-' ? null : { m: midiOf(n), l });
      for (let i = 1; i < l; i++) out.push(null);
    });
    return out;
  }
  const CHORDS = {
    C: ['C', 'E', 'G'], Dm: ['D', 'F', 'A'], Em: ['E', 'G', 'B'], F: ['F', 'A', 'C'], G: ['G', 'B', 'D'], Am: ['A', 'C', 'E'],
    D: ['D', 'F#', 'A'], Bm: ['B', 'D', 'F#'], A: ['A', 'C#', 'E'], Cm: ['C', 'Eb', 'G'], Ab: ['Ab', 'C', 'Eb'],
    Bb: ['Bb', 'D', 'F'], Fm: ['F', 'Ab', 'C'], E: ['E', 'G#', 'B'], Gm: ['G', 'Bb', 'D'], Eb: ['Eb', 'G', 'Bb']
  };
  // the chord's notes as pitch classes, root first
  const pcs = (name) => CHORDS[name].map((n) => NAMES[n]);

  /* ---------- the tunes ---------- */
  const SONGS = {
    // Jordie's theme: a lullaby on celesta and harp
    title: { bpm: 88, bar: 8,
      parts: {
        A: { chords: 'D Bm G A D Bm A D',
          tune: 'A4:2 D5:2 F#5:3 E5  D5:2 B4:2 A4:4  B4:2 D5:2 G5:3 F#5  E5:6 -:2  A4:2 D5:2 F#5:3 A5  B5:2 A5:2 F#5:2 D5:2  E5:2 G5:2 F#5:2 E5:2  D5:6 -:2' },
        B: { chords: 'D Em A D G D A D',
          tune: 'F#5:3 G5 A5:2 F#5:2  G5:3 F#5 E5:4  E5:3 F#5 G5:2 E5:2  F#5:3 E5 D5:4  B4:2 D5:2 G5:2 B5:2  A5:3 G5 F#5:4  E5:2 F#5:2 G5:2 C#5:2  D5:6 -:2' }
      },
      passes: [
        { part: 'A', lead: 'celesta', comp: 'harpArp', bass: 'long' },
        { part: 'A', lead: 'flute', harm: 'celesta', comp: 'harpArp', bass: 'long', pad: 1 },
        { part: 'B', lead: 'celesta', oct: 1, comp: 'harpArp', bass: 'long', pad: 1 },
        { part: 'A', lead: 'harp', oct: 1, comp: 'pad', bass: 'long' }
      ] },
    // Acorn Hollow: a lilting village dance in six-eight, on a musette accordion with plucked bass
    village: { bpm: 100, bar: 6,
      parts: {
        A: { chords: 'G C C D G C D G',
          tune: 'D5:2 G5 B5:2 A5  G5:2 E5 D5:3  E5:2 G5 C6:2 B5  A5:5 -  D5:2 G5 B5:2 A5  G5 A5 B5 C6:2 E5  D5:2 F#5 A5:2 C6  B5:3 G5:3' },
        B: { chords: 'Em Am D G Em C D G',
          tune: 'E5:2 F#5 G5:2 E5  C5:2 D5 E5:3  D5:2 E5 F#5:2 D5  B4:3 D5:3  E5:2 G5 B5:2 G5  A5:2 G5 E5:3  F#5:2 E5 D5:2 A4  G4:3 -:3' }
      },
      passes: [
        { part: 'A', lead: 'musette', comp: 'waltz', bass: 'pizz' },
        { part: 'A', lead: 'flute', harm: 'musette', comp: 'waltz', bass: 'pizz', drums: 'tap' },
        { part: 'B', lead: 'musette', comp: 'waltzArp', bass: 'pizz', drums: 'tap' },
        { part: 'A', lead: 'harp', oct: 1, comp: 'waltz', bass: 'pizz' },
        { part: 'B', lead: 'flute', harm: 'harp', comp: 'waltzArp', bass: 'pizz', drums: 'tap' }
      ] },
    // The Whisperwood: a Dorian air on a wooden flute, harp rippling underneath, a frame drum on the way
    woods: { bpm: 110, bar: 8,
      parts: {
        A: { chords: 'Dm C F G Dm C Am Dm',
          tune: 'D5:3 E5 F5:2 A5:2  G5:3 F5 E5:2 C5:2  D5:2 F5:2 A5:2 C6:2  G5:2 A5:2 B5:4  A5:3 G5 F5:2 D5:2  E5:3 F5 G5:2 E5:2  F5:2 E5:2 D5:2 C5:2  D5:6 -:2' },
        B: { chords: 'F C Dm Am F C G Dm',
          tune: 'A5:2 C6:2 D6:3 C6  A5:2 G5:2 E5:4  F5:2 A5:2 G5:2 F5:2  E5:6 -:2  D6:2 C6:2 A5:3 G5  A5:2 G5:2 F5:2 E5:2  D5:2 F5:2 E5:2 B4:2  D5:6 -:2' }
      },
      passes: [
        { part: 'A', lead: 'flute', comp: 'harpArp', bass: 'drone' },
        { part: 'A', lead: 'flute', harm: 'harp', comp: 'harpArp', bass: 'root5', drums: 'frame' },
        { part: 'B', lead: 'reed', comp: 'strum', bass: 'root5', drums: 'frame', pad: 1 },
        { part: 'A', lead: 'harp', oct: 1, canon: 'flute', comp: 'pad', bass: 'drone' },
        { part: 'B', lead: 'flute', harm: 'reed', comp: 'harpArp', bass: 'root5', drums: 'frame' }
      ] },
    // Windy Downs: a bright, skipping tune on clarinet and marimba, with a tambourine
    fields: { bpm: 132, bar: 8,
      parts: {
        A: { chords: 'F C F C F Bb C F',
          tune: 'C5 F5 A5:2 G5 F5 A5:2  G5 E5 C5:2 D5 E5 G5:2  F5 A5 C6:2 Bb5 A5 G5:2  G5:3 F5 E5:2 C5:2  C5 F5 A5:2 G5 F5 A5:2  Bb5 A5 G5:2 D6:2 Bb5:2  A5 G5 F5 A5 G5:2 E5:2  F5:4 -:4' },
        B: { chords: 'Bb F C Dm Bb F C F',
          tune: 'D6:2 C6 A5 Bb5:2 A5 G5  A5:2 G5 F5 G5:4  C6:2 Bb5 G5 A5:2 G5 F5  E5:2 F5 G5 A5:4  D6:2 C6 A5 Bb5:2 A5 G5  A5:2 C6 A5 F5:4  G5:2 A5 Bb5 E5:2 G5:2  F5:6 -:2' }
      },
      passes: [
        { part: 'A', lead: 'reed', comp: 'bounce', bass: 'root5', drums: 'skip' },
        { part: 'A', lead: 'marimba', oct: 1, comp: 'bounce', bass: 'walk', drums: 'skip' },
        { part: 'B', lead: 'reed', harm: 'marimba', comp: 'strum', bass: 'walk', drums: 'skip' },
        { part: 'A', lead: 'flute', oct: 1, harm: 'reed', comp: 'bounce', bass: 'root5', drums: 'skipFull' },
        { part: 'B', lead: 'marimba', oct: 1, comp: 'strum', bass: 'walk', drums: 'skipFull' }
      ] },
    // Glimmer Deep: a slow, glittering kalimba tune over a low hum, with drips in the dark
    cavern: { bpm: 80, bar: 8,
      parts: {
        A: { chords: 'Am Em F E Am Dm E Am',
          tune: 'E5:2 A5:2 B5:2 C6:2  B5:4 G5:4  A5:2 C6:2 E6:2 D6:2  B5:6 -:2  E5:2 A5:2 B5:2 C6:2  D6:3 C6 B5:2 A5:2  G#5:2 B5:2 E6:2 D6:2  C6:2 B5:2 A5:4' },
        B: { chords: 'F C Dm E Am G E Am',
          tune: 'C6:3 B5 A5:2 E5:2  G5:4 E5:4  A5:3 G5 F5:2 D5:2  E5:6 -:2  C6:3 D6 E6:2 C6:2  B5:3 C6 D6:2 B5:2  A5:2 G#5:2 B5:2 E5:2  A5:6 -:2' }
      },
      passes: [
        { part: 'A', lead: 'kalimba', comp: 'glass', bass: 'hum', drums: 'drip' },
        { part: 'A', lead: 'celesta', canon: 'kalimba', comp: 'glass', bass: 'hum', pad: 1, drums: 'drip' },
        { part: 'B', lead: 'kalimba', harm: 'celesta', comp: 'pad', bass: 'hum', drums: 'drip' },
        { part: 'B', lead: 'flute', comp: 'glass', bass: 'hum', pad: 1, drums: 'drip' }
      ] },
    // The Squirrel Keep: a pompous little march for a very vain King, harpsichord, brass and timpani
    castle: { bpm: 120, bar: 8,
      parts: {
        A: { chords: 'Cm Ab Fm G Cm Fm G Cm',
          tune: 'G4 C5 Eb5 G5 C6:2 G5:2  Ab5:2 G5 F5 Eb5:2 C5:2  F5 Ab5 C6 Ab5 F5:2 D5:2  G5:2 B4 D5 G5:4  C5 Eb5 G5 C6 Eb6:2 D6 C6  Bb5:2 Ab5 G5 Ab5:2 F5:2  D5 F5 Ab5 B5 D6:2 B5:2  C6:4 C5:2 -:2' },
        B: { chords: 'Eb Fm Bb Eb Ab Cm G Cm',
          tune: 'Eb5:2 G5 Bb5 Eb6:2 Bb5:2  Ab5:2 C6 Ab5 F5:4  Bb5:2 D6 F6 Bb5:2 F5:2  Eb5:2 G5 Bb5 Eb6:4  C6:2 Eb6 C6 Ab5:2 F5:2  G5:2 Bb5 G5 Eb5:2 C5:2  D5 F5 Ab5 B5 D6 F6 D6 B5  C6:4 G5:2 C5:2' }
      },
      passes: [
        { part: 'A', lead: 'harpsi', comp: 'march', bass: 'brass', drums: 'march' },
        { part: 'A', lead: 'brassLead', harm: 'harpsi', comp: 'march', bass: 'brass', drums: 'marchFull' },
        { part: 'B', lead: 'harpsi', oct: 1, comp: 'march', bass: 'brass', drums: 'march' },
        { part: 'B', lead: 'reed', harm: 'harpsi', comp: 'pad', bass: 'brass', drums: 'marchFull' }
      ] },
    /* Christmas title: "Deck the Halls", a traditional Welsh carol in the public domain */
    noel: { bpm: 116, bar: 8,
      parts: {
        A: { chords: 'D D A D D D A D',
          tune: 'A5:3 G5 F#5:2 E5:2  D5:2 E5:2 F#5:2 D5:2  E5 F#5 G5 E5 F#5:3 E5  D5:2 C#5:2 D5:4 ' +
                'A5:3 G5 F#5:2 E5:2  D5:2 E5:2 F#5:2 D5:2  E5 F#5 G5 E5 F#5:3 E5  D5:2 C#5:2 D5:4' },
        B: { chords: 'A D E A D D G D',
          tune: 'E5:3 F#5 G5:2 E5:2  F#5:3 G5 A5:2 E5:2  F#5 G#5 A5:2 B5 C#6 D6:2  C#6:2 B5:2 A5:4 ' +
                'A5:3 G5 F#5:2 E5:2  D5:2 E5:2 F#5:2 D5:2  B5 B5 B5 B5 A5:3 G5  F#5:2 E5:2 D5:4' }
      },
      passes: [
        { part: 'A', lead: 'celesta', comp: 'harpArp', bass: 'root5' },
        { part: 'B', lead: 'celesta', harm: 'harp', comp: 'harpArp', bass: 'root5', drums: 'tapFour' },
        { part: 'A', lead: 'flute', harm: 'celesta', comp: 'pad', bass: 'root5', drums: 'tapFour' },
        { part: 'B', lead: 'harp', oct: 1, comp: 'harpArp', bass: 'root5' }
      ] }
  };
  Object.values(SONGS).forEach((s) => Object.values(s.parts).forEach((p) => { p.notes = melody(p.tune); p.prog = p.chords.split(/\s+/); }));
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
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    master.connect(comp);
    comp.connect(ac.destination);
    musicBus = ac.createGain();
    musicBus.gain.value = musicOn ? MUSIC_VOL : 0;
    // the music runs through a gentle low-pass, so the tunes sound wooden and warm rather than buzzy
    const warm = ac.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 4800;
    warm.Q.value = 0.4;
    musicBus.connect(warm);
    warm.connect(master);
    sfxBus = ac.createGain();
    sfxBus.gain.value = sfxOn ? SFX_VOL : 0;
    sfxBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // a small hall: a soft reverb shared by the music and the sounds
    room = ac.createConvolver();
    const len = Math.floor(ac.sampleRate * 2.0), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const b = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * (0.6 - 0.45 * i / len); b[i] = lp * Math.pow(1 - i / len, 3) * 0.7; }
    }
    room.buffer = ir;
    const roomOut = ac.createGain();
    roomOut.gain.value = 0.26;
    room.connect(roomOut);
    roomOut.connect(master);
    const musicSend = ac.createGain(), sfxSend = ac.createGain();
    musicSend.gain.value = 0.55;
    sfxSend.gain.value = 0.3;
    warm.connect(musicSend); musicSend.connect(room);
    sfxBus.connect(sfxSend); sfxSend.connect(room);
    echo = ac.createDelay(1);
    echo.delayTime.value = 0.3;
    const fb = ac.createGain(), lp = ac.createBiquadFilter(), wet = ac.createGain();
    fb.gain.value = 0.32;
    lp.frequency.value = 2200;
    wet.gain.value = 0.3;
    echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(wet); wet.connect(musicBus);
    // wave shapes for the wind and reed instruments, built once from their overtones
    const wave = (h) => ac.createPeriodicWave(new Float32Array(h.length + 1), new Float32Array([0].concat(h)));
    waves = {
      reed: wave([1, 0.42, 0.55, 0.2, 0.28, 0.1, 0.12, 0.05]),
      musette: wave([1, 0.6, 0.45, 0.35, 0.25, 0.2, 0.12, 0.1, 0.06]),
      flute: wave([1, 0.18, 0.06, 0.02]),
      brass: wave([1, 0.75, 0.6, 0.48, 0.38, 0.3, 0.22, 0.16, 0.1, 0.07])
    };
    makeWind();
    ac.resume();
    timer = setInterval(schedule, 40);
    if (songName) { const n = songName; songName = ''; play(n); }
  }

  /* ---------- building blocks ---------- */
  function tone(dest, type, f, t, dur, vol, attack, to) {
    const o = ac.createOscillator(), g = ac.createGain();
    if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type);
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
  /* a held note: rises over `attack`, holds, then lets go over `release` */
  function held1(dest, type, f, t, dur, vol, attack, release, cutoff, detune) {
    const o = ac.createOscillator(), g = ac.createGain();
    if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type);
    o.frequency.setValueAtTime(f, t);
    if (detune) o.detune.value = detune;
    let out = o;
    if (cutoff) { const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff; lp.Q.value = 0.6; o.connect(lp); out = lp; }
    const end = t + Math.max(dur, attack + 0.02);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, end);
    g.gain.exponentialRampToValueAtTime(0.0001, end + release);
    out.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(end + release + 0.05);
    return o;
  }
  function noise(dest, t, dur, vol, hp, type, q) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf;
    f.type = type || 'highpass';
    f.frequency.value = hp;
    if (q) f.Q.value = q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }
  /* a plucked string (Karplus-Strong), worked out once per pitch and kept */
  const strings = {};
  function string(f, bright, keep) {
    const key = Math.round(f * 4) + ':' + bright;
    let b = strings[key];
    if (!b) {
      const sr = ac.sampleRate, len = Math.floor(sr * (f < 200 ? 1.6 : 1.2)), N = Math.max(2, Math.round(sr / f));
      b = strings[key] = ac.createBuffer(1, len, sr);
      const y = b.getChannelData(0);
      let lp = 0;
      for (let i = 0; i < N; i++) { lp += ((Math.random() * 2 - 1) - lp) * bright; y[i] = lp; }
      for (let i = N; i < len; i++) y[i] = (y[i - N] + y[i - N - 1 < 0 ? 0 : i - N - 1]) * 0.5 * keep;
    }
    return b;
  }
  function pluck(dest, f, t, dur, vol, bright, keep) {
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = string(f, bright || 0.5, keep || 0.996);
    g.gain.setValueAtTime(vol, t);
    g.gain.setValueAtTime(vol, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
    s.connect(g); g.connect(dest);
    s.start(t);
    s.stop(t + dur + 0.3);
  }
  function vibrato(o, f, t, d, depth, rate) {
    const lfo = ac.createOscillator(), dg = ac.createGain();
    lfo.frequency.value = rate || 5.2;
    dg.gain.setValueAtTime(0, t);
    dg.gain.linearRampToValueAtTime(f * depth, t + Math.min(0.3, d * 0.6));
    lfo.connect(dg); dg.connect(o.frequency);
    lfo.start(t); lfo.stop(t + d + 0.4);
  }

  /* ---------- instruments: (frequency, start, length, loudness 0..1) ---------- */
  const INSTR = {
    // a breathy wooden flute: a puff of air at the start, vibrato that arrives after the note begins
    flute(f, t, d, v) {
      const o = held1(musicBus, waves.flute, f, t, d * 0.92, 0.17 * v, 0.05, 0.12);
      vibrato(o, f, t, d, 0.006);
      noise(musicBus, t, 0.09, 0.03 * v, f * 2, 'bandpass', 2);
      tone(echo, 'sine', f, t, d, 0.045 * v, 0.04);
    },
    // a celesta: pure bell tones that ring on
    celesta(f, t, d, v) {
      tone(musicBus, 'sine', f, t, d + 0.9, 0.15 * v, 0.004);
      tone(musicBus, 'sine', f * 2, t, d * 0.5 + 0.25, 0.04 * v, 0.004);
      tone(musicBus, 'sine', f * 4.02, t, 0.14, 0.022 * v, 0.002);
      tone(echo, 'sine', f, t, d + 0.4, 0.07 * v);
    },
    // a harp: a warm plucked string
    harp(f, t, d, v) {
      pluck(musicBus, f, t, Math.max(d, 0.6), 0.32 * v, 0.45, 0.997);
      tone(echo, 'sine', f, t, 0.5, 0.03 * v);
    },
    // a clarinet-ish reed, mellow and woody
    reed(f, t, d, v) {
      const o = held1(musicBus, waves.reed, f, t, d * 0.9, 0.085 * v, 0.03, 0.08, 2400);
      vibrato(o, f, t, d, 0.004, 5);
      tone(echo, 'triangle', f, t, d * 0.6, 0.03 * v);
    },
    // a musette accordion: two reeds a hair apart, which gives the village its shimmer
    musette(f, t, d, v) {
      held1(musicBus, waves.musette, f, t, d * 0.9, 0.05 * v, 0.025, 0.07, 2600, -7);
      held1(musicBus, waves.musette, f, t, d * 0.9, 0.05 * v, 0.025, 0.07, 2600, 7);
      tone(echo, 'triangle', f, t, d * 0.6, 0.025 * v);
    },
    // a marimba: a soft mallet on wood
    marimba(f, t, d, v) {
      tone(musicBus, 'sine', f, t, Math.min(0.7, d + 0.35), 0.2 * v, 0.003);
      tone(musicBus, 'sine', f * 4, t, 0.08, 0.05 * v, 0.002);
      tone(musicBus, 'triangle', f * 2, t, 0.12, 0.025 * v, 0.002);
    },
    // a kalimba: thumb-piano tines, with a long glittering echo for the caves
    kalimba(f, t, d, v) {
      tone(musicBus, 'sine', f, t, 1.4, 0.17 * v, 0.003);
      tone(musicBus, 'sine', f * 5.4, t, 0.09, 0.03 * v, 0.002);
      tone(musicBus, 'sine', f * 2.01, t, 0.4, 0.03 * v, 0.003);
      tone(echo, 'sine', f, t, 1, 0.1 * v, 0.003);
    },
    // a harpsichord: a bright pluck with an octave on top
    harpsi(f, t, d, v) {
      pluck(musicBus, f, t, Math.min(d + 0.1, 0.5), 0.22 * v, 0.85, 0.994);
      pluck(musicBus, f * 2, t, 0.25, 0.06 * v, 0.9, 0.99);
      tone(echo, 'triangle', f, t, 0.4, 0.03 * v);
    },
    // a soft horn for the King's fanfares
    brassLead(f, t, d, v) {
      const o = held1(musicBus, waves.brass, f, t, d * 0.88, 0.07 * v, 0.04, 0.09, 1900);
      vibrato(o, f, t, d, 0.003, 5.5);
    }
  };
  const fr = (pc, oct) => hz(pc + (oct + 1) * 12);

  /* ---------- bass lines: (chord, step in bar, time, eighth, bar) ---------- */
  const BASS = {
    long(ch, i, t, e, bar) { if (i === 0) { held1(musicBus, 'triangle', fr(ch[0], 2), t, e * bar * 0.9, 0.16, 0.05, 0.3); held1(musicBus, 'sine', fr(ch[0], 1), t, e * bar * 0.9, 0.08, 0.05, 0.3); } },
    drone(ch, i, t, e, bar) { if (i === 0) { held1(musicBus, 'triangle', fr(ch[0], 2), t, e * bar, 0.13, 0.15, 0.4); held1(musicBus, 'sine', fr(2, 2), t, e * bar, 0.06, 0.2, 0.4); } },
    root5(ch, i, t, e, bar) {
      const half = bar / 2;
      if (i === 0 || i === half) { const f = fr(i ? ch[2] : ch[0], 2); pluck(musicBus, f, t, e * half * 0.9, 0.42, 0.25, 0.995); tone(musicBus, 'sine', f, t, e * half * 0.8, 0.1, 0.01); }
    },
    walk(ch, i, t, e) {
      if (i % 2) return;
      const k = i / 2, pc = [ch[0], ch[1], ch[2], ch[1]][k % 4];
      const f = fr(pc, 2);
      pluck(musicBus, f, t, e * 1.8, 0.38, 0.25, 0.995);
      tone(musicBus, 'sine', f, t, e * 1.6, 0.09, 0.01);
    },
    pizz(ch, i, t, e) {
      if (i === 0) { const f = fr(ch[0], 2); pluck(musicBus, f, t, e * 2.5, 0.45, 0.3, 0.994); tone(musicBus, 'sine', f, t, e * 2, 0.1, 0.01); }
      if (i === 3) pluck(musicBus, fr(ch[2], 2), t, e * 2, 0.3, 0.3, 0.994);
    },
    hum(ch, i, t, e, bar) { if (i === 0) { held1(musicBus, 'sine', fr(ch[0], 1), t, e * bar, 0.16, 0.4, 0.8); held1(musicBus, 'triangle', fr(ch[0], 2), t, e * bar, 0.05, 0.5, 0.8); } },
    brass(ch, i, t, e) {
      if (i === 0 || i === 4) held1(musicBus, waves.brass, fr(i ? ch[2] : ch[0], 2), t, e * 1.6, 0.075, 0.02, 0.1, 900);
      if (i === 0) tone(musicBus, 'sine', fr(ch[0], 1), t, e * 3, 0.14, 0.01);
    }
  };
  /* ---------- accompaniment ---------- */
  const COMP = {
    harpArp(ch, i, t, e) { const n = [0, 1, 2, 1][i % 4] + (i >= 4 ? 3 : 0); pluck(musicBus, fr(ch[n % 3], 3 + Math.floor(n / 3)), t, e * 2, 0.12, 0.4, 0.996); },
    waltz(ch, i, t, e) { if (i === 2 || i === 4) ch.forEach((pc) => pluck(musicBus, fr(pc, 4), t, e * 1.5, 0.07, 0.4, 0.993)); },
    waltzArp(ch, i, t, e) { const n = [0, 1, 2, 3, 2, 1][i]; pluck(musicBus, fr(ch[n % 3], 4 + Math.floor(n / 3)), t, e * 1.6, 0.09, 0.4, 0.995); },
    strum(ch, i, t, e) {
      if (i !== 0 && i !== 3 && i !== 6) return;
      ch.concat([ch[0]]).forEach((pc, k) => pluck(musicBus, fr(pc, 3 + (k === 3 ? 1 : 0)), t + k * 0.012, e * 2, 0.08, 0.35, 0.994));
    },
    bounce(ch, i, t, e) { if (i % 2) ch.forEach((pc) => tone(musicBus, 'triangle', fr(pc, 4), t, e * 0.7, 0.025, 0.004)); },
    glass(ch, i, t, e) { if (i % 2 === 0) { const n = [0, 2, 1, 2][i / 2]; tone(musicBus, 'sine', fr(ch[n], 5), t, 0.9, 0.035, 0.004); tone(echo, 'sine', fr(ch[n], 5), t, 0.6, 0.03); } },
    march(ch, i, t, e) { if (i === 2 || i === 6) ch.forEach((pc) => pluck(musicBus, fr(pc, 4), t, e * 0.9, 0.08, 0.8, 0.99)); },
    pad(ch, i, t, e, bar) { if (i === 0) ch.forEach((pc) => padNote(fr(pc, 4), t, e * bar)); }
  };
  function padNote(f, t, d) {
    held1(musicBus, 'sawtooth', f, t, d * 0.9, 0.012, d * 0.35, 0.6, 1100, -8);
    held1(musicBus, 'sawtooth', f, t, d * 0.9, 0.012, d * 0.35, 0.6, 1100, 8);
  }
  /* ---------- percussion ---------- */
  const kick = (t, v) => tone(musicBus, 'sine', 110, t, 0.16, 0.22 * v, 0.003, 45);
  const brush = (t, v) => noise(musicBus, t, 0.12, 0.05 * v, 2200, 'bandpass', 0.8);
  const shaker = (t, v) => noise(musicBus, t, 0.035, 0.03 * v, 7000);
  const tamb = (t, v) => { noise(musicBus, t, 0.09, 0.035 * v, 8000); tone(musicBus, 'triangle', 5200, t, 0.05, 0.006 * v, 0.002); };
  const block = (t, v) => { tone(musicBus, 'sine', 1180, t, 0.05, 0.06 * v, 0.001); tone(musicBus, 'sine', 2400, t, 0.02, 0.02 * v, 0.001); };
  const frame = (t, v) => { tone(musicBus, 'sine', 95, t, 0.22, 0.2 * v, 0.004, 62); noise(musicBus, t, 0.05, 0.025 * v, 300, 'lowpass'); };
  const timp = (t, f, v) => { tone(musicBus, 'sine', f, t, 0.6, 0.2 * v, 0.004, f * 0.96); noise(musicBus, t, 0.06, 0.03 * v, 400, 'lowpass'); };
  const snare = (t, v) => { noise(musicBus, t, 0.1, 0.06 * v, 1800, 'bandpass', 0.7); tone(musicBus, 'triangle', 190, t, 0.05, 0.03 * v, 0.002); };
  const DRUMS = {
    tap(i, t, e, bar, last) { if (i === 0) block(t, 0.8); if (i === 3) block(t, 0.5); shaker(t, i % 3 ? 0.4 : 0.8); if (last && i === 5) block(t, 0.7); },
    tapFour(i, t) { if (i % 2 === 0) shaker(t, i % 4 ? 0.5 : 1); if (i === 2 || i === 6) block(t, 0.5); },
    frame(i, t, e, bar, last) {
      if (i === 0 || i === 3 || (i === 6 && !last)) frame(t, i ? 0.6 : 1);
      if (last && i >= 5) frame(t, 0.4 + (i - 5) * 0.2);
      if (i % 2) shaker(t, 0.35);
    },
    skip(i, t) { if (i === 0 || i === 4) kick(t, 0.7); if (i === 2 || i === 6) tamb(t, 1); else shaker(t, 0.4); },
    skipFull(i, t, e, bar, last) { if (i === 0 || i === 4 || i === 5) kick(t, i === 5 ? 0.4 : 0.8); if (i === 2 || i === 6) { tamb(t, 1); brush(t, 0.6); } else shaker(t, 0.5); if (last && i === 7) brush(t + e / 2, 0.5); },
    drip(i, t, e, bar) { if (i === 0 && Math.random() < 0.6) { const f = 1300 + Math.random() * 900; tone(musicBus, 'sine', f, t + e * (1 + Math.random() * 4), 0.08, 0.04, 0.002, f * 1.8); } },
    march(i, t, e, bar, last) {
      if (i === 0) timp(t, 65.4, 1);
      if (i === 4) timp(t, 98, 0.7);
      if (i === 2 || i === 6) snare(t, 0.7);
      if (last && i >= 4) { snare(t, 0.5); snare(t + e / 2, 0.6); }
    },
    marchFull(i, t, e, bar, last) {
      DRUMS.march(i, t, e, bar, last);
      if (i === 7 && !last) { snare(t, 0.35); snare(t + e / 2, 0.45); }
      if (i % 2) shaker(t, 0.3);
    }
  };
  /* a harmony note under the tune: the nearest chord note at least a third below */
  function under(m, ch) {
    for (let k = m - 3; k > m - 13; k--) if (ch.indexOf(((k % 12) + 12) % 12) >= 0) return k;
    return m - 12;
  }

  /* quiet sounds of each place, scattered at random; they follow the Sounds switch */
  let amb = '', water = false, nextAmb = 0, wind = null;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function chirp(t, f, n, gap) { for (let i = 0; i < n; i++) tone(sfxBus, 'sine', f * rnd(0.95, 1.1), t + i * gap, 0.07, 0.025, 0.01, f * rnd(1.25, 1.6)); }
  const AMB = {
    village: (t) => { if (Math.random() < 0.3) SFX.cardinal(t); else chirp(t, rnd(2000, 2800), 2 + (Math.random() * 2 | 0), 0.11); return rnd(2.5, 5); },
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
      const p = song.passes[pass % song.passes.length], part = song.parts[p.part];
      const bar = song.bar, len = part.notes.length, i = pos;
      const inBar = i % bar, barNo = Math.floor(i / bar), last = barNo === Math.floor(len / bar) - 1;
      const ch = pcs(part.prog[barNo % part.prog.length]);
      const n = part.notes[i], up = Math.pow(2, p.oct || 0);
      if (n) {
        INSTR[p.lead](hz(n.m) * up, nextT, n.l * eighth, 1);
        if (p.harm) INSTR[p.harm](hz(under(n.m, ch)) * up, nextT, n.l * eighth, 0.5);
      }
      // a canon: a second voice answers the tune two beats later, an octave down
      if (p.canon) { const c2 = part.notes[(i - 4 + len) % len]; if (c2 && i >= 4) INSTR[p.canon](hz(c2.m) * up / 2, nextT, c2.l * eighth, 0.45); }
      BASS[p.bass](ch, inBar, nextT, eighth, bar);
      COMP[p.comp](ch, inBar, nextT, eighth, bar);
      if (p.pad && p.comp !== 'pad') COMP.pad(ch, inBar, nextT, eighth, bar);
      if (p.drums) DRUMS[p.drums](inBar, nextT, eighth, bar, last);
      if (XMAS && songName !== 'cavern') {
        const v = inBar % 2 ? 0.016 : 0.03;
        for (let k = 0; k < 3; k++) noise(musicBus, nextT + k * 0.017, 0.07, v * (1 - k * 0.25), 6500);
        if (inBar % 2 === 0) { tone(musicBus, 'sine', 4186, nextT, 0.09, 0.007); tone(musicBus, 'sine', 5274, nextT + 0.01, 0.07, 0.005); }
      }
      nextT += eighth;
      if (++pos >= len) { pos = 0; pass++; }
    }
  }

  function play(name) {
    if (XMAS && name === 'title') name = 'noel';
    if (songName === name) return;
    songName = name;
    if (!ac) return;
    song = SONGS[name] || null;
    pass = 0;
    pos = 0;
    nextT = ac.currentTime + 0.08;
  }
  function stop() { song = null; songName = ''; }

  /* ---------- sound effects ---------- */
  /* a run of notes with a soft bell colour */
  function chime(notes, dt, vol, len, at) {
    const t = (at || ac.currentTime) + 0.01;
    notes.split(' ').forEach((n, i) => {
      if (n === '-') return;
      tone(sfxBus, 'sine', freq(n), t + i * dt, len || dt * 2, vol);
      tone(sfxBus, 'sine', freq(n) * 2, t + i * dt, (len || dt * 2) * 0.5, vol * 0.25);
      tone(sfxBus, 'sine', freq(n) * 4.02, t + i * dt, 0.08, vol * 0.08);
    });
  }
  /* a run of harp notes */
  function harpRun(notes, dt, vol, at) {
    const t = (at || ac.currentTime) + 0.01;
    notes.split(' ').forEach((n, i) => { if (n !== '-') pluck(sfxBus, freq(n), t + i * dt, 0.7, vol, 0.5, 0.997); });
  }
  const SFX = {
    // a soft springy hop, and for the big leap a bright upward sparkle with a whoosh
    jump: (t) => { tone(sfxBus, 'sine', 300, t, 0.15, 0.15, 0.006, 620); tone(sfxBus, 'triangle', 600, t, 0.1, 0.025, 0.006, 1240); noise(sfxBus, t, 0.08, 0.015, 3000); },
    leap: (t) => {
      tone(sfxBus, 'sine', 392, t, 0.24, 0.13, 0.006, 950);
      chime('G5 C6 E6 G6 C7', 0.035, 0.06, 0.22);
      noise(sfxBus, t, 0.28, 0.04, 1600, 'bandpass', 0.6);
    },
    land: (t) => { tone(sfxBus, 'sine', 140, t, 0.1, 0.16, 0.004, 65); noise(sfxBus, t, 0.06, 0.05, 500, 'lowpass'); },
    points: () => chime('E6 A6', 0.07, 0.1),
    // a hazard bump is a gentle "bonk" and a falling sigh, never a crash
    die: (t) => {
      tone(sfxBus, 'triangle', 340, t, 0.16, 0.18, 0.004, 170);
      tone(sfxBus, 'sine', 170, t, 0.12, 0.15, 0.004, 90);
      for (let i = 0; i < 4; i++) tone(sfxBus, 'sine', [784, 659, 523, 440][i], t + 0.3 + i * 0.11, 0.3, 0.07, 0.01, [740, 622, 494, 415][i]);
    },
    bump: (t) => { tone(sfxBus, 'sine', 420, t, 0.18, 0.14, 0.004, 210); tone(sfxBus, 'sine', 300, t + 0.1, 0.16, 0.08, 0.004, 380); },
    over: () => { harpRun('G4 E4 C4 - A3 - B3 - C4', 0.17, 0.3); chime('- - - - - - - - G5', 0.17, 0.08, 1.2); },
    newland: () => { harpRun('C4 G4 C5 E5 G5 C6', 0.06, 0.22); chime('- - - - - - - E6 - G6 C7', 0.06, 0.08, 0.6); },
    // the rescue: a bright fanfare that ends on a ringing chord
    rescue: () => {
      const t = ac.currentTime + 0.02;
      [['D5', 0, 0.2], ['F#5', 0.15, 0.2], ['A5', 0.3, 0.2], ['D6', 0.45, 0.5], ['A5', 0.75, 0.15], ['D6', 0.9, 0.9]].forEach(([n, at, d]) => {
        held1(sfxBus, waves.brass, freq(n), t + at, d, 0.08, 0.02, 0.15, 2400);
        chime(n, 0.1, 0.06, d + 0.3, t + at - 0.01);
      });
      harpRun('D4 F#4 A4 D5 F#5 A5 D6 F#6 A6', 0.04, 0.18, t + 0.9);
      ['D4', 'F#4', 'A4', 'D5'].forEach((n) => padNoteSfx(freq(n), t + 0.9, 1.6));
      timpSfx(t, 73.4); timpSfx(t + 0.9, 73.4);
    },
    respawn: () => { chime('C5 E5 G5 C6', 0.06, 0.1, 0.35); noise(sfxBus, ac.currentTime, 0.3, 0.02, 5000); },
    low: (t) => { tone(sfxBus, 'sine', 880, t, 0.08, 0.06, 0.004); tone(sfxBus, 'sine', 660, t + 0.09, 0.1, 0.05, 0.004); },
    // a treat: two clear little bells with a sparkle
    treat: (t) => { chime('B5 E6', 0.06, 0.12, 0.25); tone(sfxBus, 'sine', 3520, t + 0.1, 0.12, 0.015); tone(sfxBus, 'sine', 4186, t + 0.14, 0.1, 0.01); },
    step: (t) => noise(sfxBus, t, 0.03, 0.035, 900),
    hawk: (t) => { tone(sfxBus, 'triangle', 1500, t, 0.28, 0.055, 0.03, 900); tone(sfxBus, 'triangle', 1350, t + 0.3, 0.2, 0.04, 0.02, 1000); noise(sfxBus, t, 0.3, 0.012, 3000); },
    bat: (t) => { for (let i = 0; i < 3; i++) tone(sfxBus, 'triangle', 2600, t + i * 0.07, 0.04, 0.035, 0.004, 3600); },
    spider: (t) => { tone(sfxBus, 'sine', 620, t, 0.14, 0.09, 0.01, 280); tone(sfxBus, 'sine', 300, t + 0.14, 0.18, 0.06, 0.01, 520); },
    squirrel: (t) => { for (let i = 0; i < 9; i++) { const at = t + i * 0.055 + (i > 4 ? 0.12 : 0); tone(sfxBus, 'triangle', 1500 + (i % 3) * 220, at, 0.035, 0.05, 0.003, 950); noise(sfxBus, at, 0.02, 0.03, 3500); } },
    giggle: (t) => { for (let i = 0; i < 5; i++) tone(sfxBus, 'triangle', 880 + (i % 2) * 180 + i * 30, t + i * 0.1, 0.08, 0.09, 0.008, 1250 + i * 40); },
    // a cardinal's soft "cheer-cheer": falling whistled slurs
    cardinal: (t) => { for (let i = 0; i < 3; i++) tone(sfxBus, 'sine', 3300, t + i * 0.16, 0.12, 0.035, 0.01, 2100); },
    // a chipmunk's quick chitter
    chipmunk: (t) => { for (let i = 0; i < 7; i++) tone(sfxBus, 'sine', 2900 + (i % 2) * 400, t + i * 0.045, 0.03, 0.03, 0.003, 2500); },
    // a menu tap: a little wooden knock with a bell on it
    blip: (t) => { tone(sfxBus, 'sine', 1180, t, 0.05, 0.07, 0.001); tone(sfxBus, 'sine', 1568, t + 0.01, 0.18, 0.05, 0.003); }
  };
  function padNoteSfx(f, t, d) {
    held1(sfxBus, 'sawtooth', f, t, d, 0.014, 0.08, 0.8, 1600, -7);
    held1(sfxBus, 'sawtooth', f, t, d, 0.014, 0.08, 0.8, 1600, 7);
  }
  function timpSfx(t, f) { tone(sfxBus, 'sine', f, t, 0.7, 0.22, 0.004, f * 0.96); noise(sfxBus, t, 0.06, 0.04, 400, 'lowpass'); }
  function sfx(name) { if (ac && SFX[name]) SFX[name](ac.currentTime + 0.005); }

  root.Sound = {
    init, play, stop, sfx,
    ambience(name, stream) { amb = name; water = !!stream; },
    setMusic(on) { musicOn = on; if (musicBus) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ac.currentTime, 0.05); },
    setSfx(on) { sfxOn = on; if (sfxBus) sfxBus.gain.setTargetAtTime(on ? SFX_VOL : 0, ac.currentTime, 0.05); },
    setHurry(h) { hurry = h; },
    suspend() { held = true; if (ac) ac.suspend(); },   // stays quiet through taps until resume()
    resume() { held = false; if (ac) ac.resume(); },
    songs: SONGS                                         // for tools and tests
  };
})(this);
