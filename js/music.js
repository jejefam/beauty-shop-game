// 배경 음악: 음악 파일 없이 WebAudio로 직접 연주한다
// Music.play('shop' | 'dinner' | null), Music.toggle() 로 소리 켜기/끄기
window.Music = (() => {
  let ctx = null, master = null, timer = null, song = null, step = 0, nextTime = 0;
  let muted = localStorage.getItem('jb-muted') === '1';
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function init() {
    if (ctx) { ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }

  function note(m, t, dur, vol, type = 'triangle') {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function hat(t, vol) {
    const len = 0.04, buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(f).connect(g).connect(master); s.start(t);
  }

  // 곡마다: 박자(bpm), 8분음표 한 칸마다 부르는 함수
  const SONGS = {
    // 가게: 밝고 통통 튀는 곡 (C - G - Am - F)
    shop: {
      bpm: 116,
      play(s, t, e) {
        const bar = Math.floor(s / 8) % 8, i = s % 8;
        const chords = [[60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65]];
        const roots = [36, 43, 45, 41];
        const c = chords[bar % 4], r = roots[bar % 4];
        if (i === 0 || i === 4) note(r, t, e * 3, 0.16, 'triangle');
        note(c[[0, 1, 2, 1, 0, 1, 2, 1][i]] + 12, t, e * 0.8, 0.035, 'square');
        if (i % 2 === 1) hat(t, 0.05);
        const mel = [
          72, 0, 76, 0, 79, 0, 76, 74,   74, 0, 71, 0, 74, 0, 79, 0,
          76, 0, 72, 0, 69, 0, 72, 74,   72, 0, 69, 0, 65, 0, 67, 0];
        if (bar < 4) { const m = mel[bar * 8 + i]; if (m) note(m, t, e * 1.6, 0.07, 'sine'); }
      },
    },
    // 회식: 느릿한 재즈 느낌 (Dm7 - G7 - Cmaj7 - A7)
    dinner: {
      bpm: 84,
      play(s, t, e) {
        const bar = Math.floor(s / 8) % 4, i = s % 8;
        const chords = [[62, 65, 69, 72], [59, 62, 65, 67], [59, 64, 67, 71], [61, 64, 67, 69]];
        const walk = [[38, 41, 45, 44], [43, 47, 50, 49], [36, 40, 43, 44], [45, 49, 52, 37]];
        const swing = i % 2 === 1 ? e * 0.33 : 0; // 살짝 흔들리는 리듬
        if (i % 2 === 0) note(walk[bar][i / 2], t, e * 1.8, 0.14, 'triangle');
        if (i === 2 || i === 6) chords[bar].forEach((m) => note(m, t + swing, e * 1.6, 0.025, 'sine'));
        if (i % 2 === 1) hat(t + swing, 0.03);
        const mel = [[74, 0, 0, 72, 0, 69, 0, 0], [71, 0, 0, 0, 74, 0, 72, 0], [71, 0, 67, 0, 0, 0, 64, 0], [69, 0, 0, 73, 0, 0, 76, 0]];
        const m = mel[bar][i]; if (m && Math.floor(s / 32) % 2 === 1) note(m, t + swing, e * 2.5, 0.05, 'sine');
      },
    },
  };

  function tick() {
    if (!ctx || !song) return;
    const e = 60 / song.bpm / 2; // 8분음표 길이(초)
    while (nextTime < ctx.currentTime + 0.25) {
      song.play(step, nextTime, e);
      step++; nextTime += e;
    }
  }

  function play(name) {
    init();
    if (!ctx) return;
    const next = name ? SONGS[name] : null;
    if (next === song) return;
    song = next; step = 0; nextTime = ctx.currentTime + 0.1;
    clearInterval(timer);
    if (song) timer = setInterval(tick, 80);
  }

  function setMuted(v) {
    muted = v;
    localStorage.setItem('jb-muted', v ? '1' : '0');
    if (master) master.gain.setTargetAtTime(v ? 0 : 0.5, ctx.currentTime, 0.05);
    const b = document.querySelector('#btn-sound');
    if (b) b.textContent = v ? '🔇' : '🔊';
  }

  document.addEventListener('DOMContentLoaded', () => {
    const b = document.querySelector('#btn-sound');
    if (!b) return;
    b.textContent = muted ? '🔇' : '🔊';
    b.addEventListener('click', () => { init(); setMuted(!muted); });
  });

  return { init, play, toggle: () => setMuted(!muted), get muted() { return muted; } };
})();
