/* Original music and sound effects, synthesised live with WebAudio. */
(function (root) {
  'use strict';
  let ac = null, master, musicBus, sfxBus, echo, room, noiseBuf;
  const MUSIC_VOL = 0.46, SFX_VOL = 0.7;
  let song = null, songName = '', step = 0, nextT = 0, timer = null;
  let held = false, musicOn = true, sfxOn = true, hurry = false, dark = false;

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
  /* Christmas titles, one picked at random. "Deck the Halls", a traditional Welsh carol in the public domain */
  SONGS.deck = { bpm: 116, bar: 8, lead: 'bell', drums: false,
    chords: 'D D A D  D D A D  A D E A  D D G D',
    tune: 'A5:3 G5 F#5:2 E5:2  D5:2 E5:2 F#5:2 D5:2  E5 F#5 G5 E5 F#5:3 E5  D5:2 C#5:2 D5:4 ' +
          'A5:3 G5 F#5:2 E5:2  D5:2 E5:2 F#5:2 D5:2  E5 F#5 G5 E5 F#5:3 E5  D5:2 C#5:2 D5:4 ' +
          'E5:3 F#5 G5:2 E5:2  F#5:3 G5 A5:2 E5:2  F#5 Ab5 A5:2 B5 C#6 D6:2  C#6:2 B5:2 A5:4 ' +
          'A5:3 G5 F#5:2 E5:2  D5:2 E5:2 F#5:2 D5:2  B5 B5 B5 B5 A5:3 G5  F#5:2 E5:2 D5:4' };
  /* and the chorus of "Jingle Bells" (James Pierpont, 1857), in the public domain */
  SONGS.jingle = { bpm: 116, bar: 8, lead: 'bell', drums: false,
    chords: 'D D D D  G D E A  D D D D  G D A D',
    tune: 'F#5:2 F#5:2 F#5:4  F#5:2 F#5:2 F#5:4  F#5:2 A5:2 D5:3 E5  F#5:8 ' +
          'G5:2 G5:2 G5:3 G5  G5:2 F#5:2 F#5:2 F#5 F#5  F#5:2 E5:2 E5:2 F#5:2  E5:4 A5:4 ' +
          'F#5:2 F#5:2 F#5:4  F#5:2 F#5:2 F#5:4  F#5:2 A5:2 D5:3 E5  F#5:8 ' +
          'G5:2 G5:2 G5:3 G5  G5:2 F#5:2 F#5:2 F#5 F#5  A5:2 A5:2 G5:2 E5:2  D5:6 -:2' };
  /* New Year title: "Auld Lang Syne", a traditional Scottish song in the public domain */
  SONGS.auld = { bpm: 92, bar: 8, lead: 'bell', drums: false,
    chords: 'D  D A D G  D A Bm D  D A D G  D A G D',
    tune: '-:6 A4:2  D5:3 D5 D5:2 F#5:2  E5:3 D5 E5:2 F#5:2  D5:3 D5 F#5:2 A5:2  B5:6 B5:2 ' +
          'A5:3 F#5 F#5:2 D5:2  E5:3 D5 E5:2 F#5:2  D5:3 B4 B4:2 A4:2  D5:6 B5:2 ' +
          'A5:3 F#5 F#5:2 D5:2  E5:3 D5 E5:2 B5:2  A5:3 F#5 F#5:2 A5:2  B5:6 D6:2 ' +
          'A5:3 F#5 F#5:2 D5:2  E5:3 D5 E5:2 F#5:2  D5:3 B4 B4:2 A4:2  D5:8' };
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
  const XMAS = !!(root.Art && root.Art.xmas);   // the title tune is one of two carols

  const CAROLS = ['deck', 'jingle'];
  const NEWYEAR = !!(root.Art && root.Art.newyear);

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
    musicBus.gain.value = musicOn ? MUSIC_VOL : 0;
    // the music runs through a gentle low-pass, so the tunes sound wooden and warm rather than buzzy
    const warm = ac.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 3800;
    warm.Q.value = 0.5;
    musicBus.connect(warm);
    warm.connect(master);
    sfxBus = ac.createGain();
    sfxBus.gain.value = sfxOn ? SFX_VOL : 0;
    sfxBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // a small room: a short, soft reverb shared by the music and the sounds
    room = ac.createConvolver();
    const len = Math.floor(ac.sampleRate * 1.6), ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const b = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) * 0.5;
    }
    room.buffer = ir;
    const roomOut = ac.createGain();
    roomOut.gain.value = 0.22;
    room.connect(roomOut);
    roomOut.connect(master);
    const musicSend = ac.createGain(), sfxSend = ac.createGain();
    musicSend.gain.value = 0.55;
    sfxSend.gain.value = 0.3;
    warm.connect(musicSend); musicSend.connect(room);
    sfxBus.connect(sfxSend); sfxSend.connect(room);
    echo = ac.createDelay(1);
    echo.delayTime.value = 0.27;
    const fb = ac.createGain(), lp = ac.createBiquadFilter(), wet = ac.createGain();
    fb.gain.value = 0.3;
    lp.frequency.value = 2000;
    wet.gain.value = 0.24;
    echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(wet); wet.connect(musicBus);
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

  /* a puff of filtered noise that swells and dies away, its colour sliding from one pitch to another */
  function air(t, dur, vol, type, from, to, attack, q) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf;
    s.loop = true;
    f.type = type;
    f.Q.value = q || 0.7;
    f.frequency.setValueAtTime(from, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  /* a tone through its own low-pass that closes as the note fades: a plucked, woody colour */
  function pluck(dest, type, f, t, dur, vol, open, close) {
    const o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    lp.type = 'lowpass';
    lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(open, t);
    lp.frequency.exponentialRampToValueAtTime(close, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  const LEADS = {
    // a breathy wooden flute with a little vibrato that arrives after the note starts
    flute(f, t, d) {
      const o = tone(musicBus, 'sine', f, t, d * 1.05, 0.19, 0.05);
      tone(musicBus, 'triangle', f * 2, t, d * 0.9, 0.018, 0.06);
      tone(echo, 'sine', f, t, d, 0.05, 0.04);
      const lfo = ac.createOscillator(), depth = ac.createGain();
      lfo.frequency.value = 5.2;
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(0.25, d * 0.6));
      lfo.connect(depth); depth.connect(o.frequency);
      lfo.start(t); lfo.stop(t + d * 1.1);
    },
    // a soft celesta: pure tone, a quiet octave and a brief shimmer on top
    bell(f, t, d) {
      tone(musicBus, 'sine', f, t, d + 0.7, 0.15);
      tone(musicBus, 'sine', f * 2, t, d * 0.6 + 0.2, 0.035);
      tone(musicBus, 'sine', f * 3.01, t, 0.18, 0.02);
      tone(echo, 'sine', f, t, d + 0.3, 0.09);
    },
    // a mellow clarinet-ish reed
    reed(f, t, d) {
      pluck(musicBus, 'square', f, t, d * 0.95, 0.07, 1600, 900);
      tone(musicBus, 'triangle', f * 1.003, t, d * 0.9, 0.1, 0.025);
      tone(echo, 'triangle', f, t, d * 0.6, 0.04);
    },
    // a lute / harpsichord pluck that mellows as it rings
    harpsi(f, t, d) {
      pluck(musicBus, 'sawtooth', f, t, Math.min(d + 0.15, 0.6), 0.09, 3200, 500);
      pluck(musicBus, 'triangle', f * 2, t, 0.2, 0.025, 2400, 900);
      tone(echo, 'triangle', f, t, d * 0.7, 0.05);
    }
  };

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

  /* while the King is about, the title tune (both are in D) turns to D minor: F# and B drop a
     half step, the pace slows and a low flute takes over from the bells */
  const MINOR = { D: 'Dm', Bm: 'Bb', G: 'Gm', E: 'A' };
  function darken(f) {
    const pc = ((Math.round(12 * Math.log2(f / 440)) + 69) % 12 + 12) % 12;
    return pc === 6 || pc === 11 ? f * Math.pow(2, -1 / 12) : f;
  }
  function schedule() {
    atmosphere();
    if (!ac || !song) return;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.06;
    const eighth = 60 / (song.bpm * (hurry ? 1.22 : 1) * (dark ? 0.8 : 1)) / 2;
    while (nextT < ac.currentTime + 0.25) {
      const i = step % song.notes.length;
      const n = song.notes[i];
      if (n && dark) LEADS.flute(darken(n.f) / 2, nextT, n.l * eighth);
      else if (n) LEADS[song.lead](n.f, nextT, n.l * eighth);
      const inBar = i % song.bar;
      const chord = song.prog[Math.floor(i / song.bar) % song.prog.length];
      const ch = CHORDS[(dark && MINOR[chord]) || chord];
      const half = song.bar / 2;
      if (inBar === 0 || inBar === half) { const bf = freq(ch[inBar === 0 ? 0 : 2] + '2'); tone(musicBus, 'triangle', bf, nextT, eighth * half * 0.92, 0.22, 0.015); tone(musicBus, 'sine', bf, nextT, eighth * half * 0.8, 0.12, 0.02); }
      tone(musicBus, 'triangle', freq(ch[inBar % 3] + (dark || inBar % 6 < 3 ? '4' : '5')), nextT, eighth * 1.6, 0.045, 0.006);
      if (inBar === 0) ch.forEach((c) => tone(musicBus, 'sine', freq(c + '3'), nextT, eighth * song.bar, 0.045, eighth * 2));
      if (song.drums) {
        if (inBar === 0 || inBar === 4) tone(musicBus, 'sine', 120, nextT, 0.14, 0.24, 0.003, 48);
        if (inBar === 2 || inBar === 6) noise(musicBus, nextT, 0.08, 0.06, 1800);
        noise(musicBus, nextT, 0.03, inBar % 2 ? 0.035 : 0.018, 7000);
      }
      // (the Christmas sleigh bells that used to ride along here are gone: on a phone they read as crackle)
      nextT += eighth;
      step++;
    }
  }

  function play(name) {
    // a fresh pick each time the title music starts; it holds from the menu through the opening
    if (NEWYEAR && name === 'title') name = 'auld';
    if (XMAS && name === 'title') name = CAROLS.includes(songName) ? songName : CAROLS[Math.random() * CAROLS.length | 0];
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
  /* a run of notes with a soft bell colour: pure tone plus a quiet octave */
  function chime(notes, dt, vol, len) {
    const t = ac.currentTime + 0.01;
    notes.split(' ').forEach((n, i) => {
      if (n === '-') return;
      tone(sfxBus, 'sine', freq(n), t + i * dt, len || dt * 2, vol);
      tone(sfxBus, 'sine', freq(n) * 2, t + i * dt, (len || dt * 2) * 0.5, vol * 0.25);
    });
  }
  const SFX = {
    // a soft springy hop, and for the big leap a bright upward sparkle with a whoosh
    jump: (t) => { tone(sfxBus, 'sine', 330, t, 0.14, 0.16, 0.006, 640); tone(sfxBus, 'triangle', 660, t, 0.1, 0.03, 0.006, 1250); },
    leap: (t) => { tone(sfxBus, 'sine', 392, t, 0.22, 0.14, 0.006, 900); chime('G5 C6 E6 G6', 0.04, 0.07, 0.2); noise(sfxBus, t, 0.22, 0.035, 2600); },
    land: (t) => { tone(sfxBus, 'sine', 150, t, 0.09, 0.16, 0.004, 70); noise(sfxBus, t, 0.05, 0.04, 400); },
    points: () => chime('E6 A6', 0.07, 0.11),
    // a hazard bump is a gentle "bonk" and a falling sigh, never a crash
    die: (t) => { tone(sfxBus, 'triangle', 340, t, 0.16, 0.2, 0.004, 170); tone(sfxBus, 'sine', 170, t, 0.12, 0.16, 0.004, 90); chime('- - - E5 C5 A4', 0.12, 0.12, 0.35); },
    bump: (t) => { tone(sfxBus, 'sine', 420, t, 0.18, 0.14, 0.004, 210); tone(sfxBus, 'sine', 300, t + 0.1, 0.16, 0.08, 0.004, 380); },
    over: () => chime('G4 - E4 - C4 - Bb3 - C4', 0.17, 0.2, 0.5),
    newland: () => chime('C5 E5 G5 C6 - G5 C6', 0.09, 0.12, 0.3),
    // the rescue: a bright fanfare that ends on a ringing chord
    rescue: () => { chime('D5 F#5 A5 D6 - A5 D6 F#6', 0.13, 0.16, 0.5); const t = ac.currentTime + 1.1; ['D5', 'F#5', 'A5', 'D6'].forEach((n) => tone(sfxBus, 'triangle', freq(n), t, 1.6, 0.07, 0.02)); chime('- - - - - - - - - E6 F#6 A6', 0.13, 0.12, 0.6); },
    respawn: () => chime('C5 G5', 0.09, 0.14, 0.25),
    low: (t) => tone(sfxBus, 'triangle', 660, t, 0.09, 0.07, 0.006),
    // a treat: two clear little bells with a sparkle
    treat: (t) => { chime('B5 E6', 0.06, 0.13, 0.22); tone(sfxBus, 'sine', 3520, t + 0.1, 0.12, 0.015); },
    step: (t) => noise(sfxBus, t, 0.03, 0.035, 900),
    hawk: (t) => { tone(sfxBus, 'triangle', 1500, t, 0.28, 0.06, 0.03, 900); tone(sfxBus, 'triangle', 1350, t + 0.3, 0.2, 0.045, 0.02, 1000); },
    bat: (t) => { for (let i = 0; i < 3; i++) tone(sfxBus, 'triangle', 2600, t + i * 0.07, 0.04, 0.035, 0.004, 3600); },
    spider: (t) => { tone(sfxBus, 'sine', 620, t, 0.14, 0.09, 0.01, 280); tone(sfxBus, 'sine', 300, t + 0.14, 0.18, 0.06, 0.01, 520); },
    squirrel: (t) => { for (let i = 0; i < 9; i++) { const at = t + i * 0.055 + (i > 4 ? 0.12 : 0); tone(sfxBus, 'triangle', 1500 + (i % 3) * 220, at, 0.035, 0.05, 0.003, 950); noise(sfxBus, at, 0.02, 0.03, 3500); } },
    giggle: (t) => { for (let i = 0; i < 5; i++) tone(sfxBus, 'triangle', 880 + (i % 2) * 180 + i * 30, t + i * 0.1, 0.08, 0.09, 0.008, 1250 + i * 40); },
    // a cardinal's soft "cheer-cheer": falling whistled slurs
    cardinal: (t) => { for (let i = 0; i < 3; i++) tone(sfxBus, 'sine', 3300, t + i * 0.16, 0.12, 0.035, 0.01, 2100); },
    // a chipmunk's quick chitter
    chipmunk: (t) => { for (let i = 0; i < 7; i++) tone(sfxBus, 'sine', 2900 + (i % 2) * 400, t + i * 0.045, 0.03, 0.03, 0.003, 2500); },
    // New Year fireworks, kept well in the background. No two alike: pitch, size, distance and kind all vary.
    whistle: (t) => {
      const kind = Math.random(), d = rnd(0.55, 0.85);
      // a thump from the ground, then a hiss that climbs; now and then a whistling one
      tone(sfxBus, 'sine', rnd(110, 150), t, 0.14, rnd(0.02, 0.04), 0.006, 55);
      if (kind < 0.35) tone(sfxBus, 'sine', rnd(450, 800), t, d, rnd(0.012, 0.022), d * 0.4, rnd(1200, 2100));
      if (kind > 0.2) air(t, d, rnd(0.012, 0.022), 'bandpass', rnd(500, 900), rnd(2200, 3800), d * 0.6, 2.5);
    },
    pop: (t) => {
      const kind = Math.random() * 4 | 0, size = rnd(0.6, 1.15), at = t + rnd(0, 0.22);   // sound trails the flash
      if (kind === 0) {          // a big deep boom that rolls away
        tone(sfxBus, 'sine', rnd(95, 130), at, 0.55, 0.1 * size, 0.008, 40);
        air(at, rnd(0.8, 1.2), 0.11 * size, 'lowpass', rnd(900, 1400), 90, 0.008);
      } else if (kind === 1) {   // a sharp bang that breaks into crackles
        air(at, 0.18, 0.06 * size, 'lowpass', rnd(3000, 4500), 700, 0.004);
        tone(sfxBus, 'sine', rnd(150, 200), at, 0.2, 0.06 * size, 0.006, 70);
        for (let i = 0, n = 14 + (Math.random() * 14 | 0); i < n; i++) air(at + 0.18 + rnd(0, 0.75), rnd(0.012, 0.03), rnd(0.008, 0.028) * size, 'bandpass', rnd(1600, 4200), 0, 0.002, 3);
      } else if (kind === 2) {   // one far off, just a muffled thud and its echo
        air(at, rnd(0.45, 0.7), 0.07 * size, 'lowpass', rnd(380, 550), 100, 0.02);
        air(at + rnd(0.22, 0.34), 0.45, 0.028 * size, 'lowpass', 320, 90, 0.04);
      } else {                   // a soft burst that fizzes into glitter
        air(at, 0.35, 0.06 * size, 'lowpass', rnd(1500, 2200), 200, 0.006);
        air(at + 0.12, rnd(0.7, 1), 0.012 * size, 'highpass', rnd(3200, 4200), 5200, 0.2);
        for (let i = 0; i < 6; i++) tone(sfxBus, 'sine', rnd(2000, 3600), at + 0.15 + rnd(0, 0.6), rnd(0.08, 0.2), 0.007 * size, 0.008);
      }
    },
    blip: (t) => tone(sfxBus, 'triangle', 660, t, 0.08, 0.13, 0.004, 990)
  };
  function sfx(name) { if (ac && SFX[name]) SFX[name](ac.currentTime + 0.005); }

  root.Sound = {
    init, play, stop, sfx,
    ambience(name, stream) { amb = name; water = !!stream; },
    setMusic(on) { musicOn = on; if (musicBus) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ac.currentTime, 0.05); },
    setSfx(on) { sfxOn = on; if (sfxBus) sfxBus.gain.setTargetAtTime(on ? SFX_VOL : 0, ac.currentTime, 0.05); },
    running() { return !!ac && ac.state === 'running'; },
    setHurry(h) { hurry = h; },
    setDark(d) { dark = d; },
    suspend() { held = true; if (ac) ac.suspend(); },   // stays quiet through taps until resume()
    resume() { held = false; if (ac) ac.resume(); }
  };
})(this);

