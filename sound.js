// 복습 솔리테어 — 소리 (배경음악 + 효과음)
// 소리 파일 없이 브라우저의 Web Audio로 그때그때 만들어 낸다 → file://에서도 동작, 외부 전송 없음
// game.js보다 먼저 불러오고, game.js는 window.SOUND만 부른다. 이 파일이 없어도 게임은 소리 없이 돌아감.
(function () {
  'use strict';

  const AC = window.AudioContext || window.webkitAudioContext;

  let ctx = null;          // 오디오 장치 (처음 화면을 누를 때 만듦: 브라우저 자동 재생 규칙)
  let master = null;       // 전체 음량
  let sfxBus = null;       // 효과음 음량
  let musicBus = null;     // 배경음악 음량
  let noiseBuf = null;     // 카드 넘기는 소리용 잡음

  let musicOn = true;
  let sfxOn = true;
  let musicWanted = false; // 게임이 시작돼 음악을 틀어야 하는 상태인지

  const VOL_MASTER = 0.9;
  const VOL_SFX = 0.55;
  const VOL_MUSIC = 0.16;

  // MIDI 번호 → 주파수 (69 = 라 440Hz, 72 = 도 C5)
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // 다장조 음계 (도레미파솔라시도 …): 콤보가 이어질수록 한 칸씩 올라감
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  const COMBO_BASE = 72; // 도(C5)
  const COMBO_TOP = 15;  // 두 옥타브 위 도까지 오르고 그다음은 그 음 유지
  function comboNote(combo) {
    const k = Math.min(Math.max(combo, 1), COMBO_TOP) - 1;
    return COMBO_BASE + 12 * Math.floor(k / 7) + MAJOR[k % 7];
  }

  function ensure() {
    if (!AC) return false;
    if (!ctx) {
      try { ctx = new AC(); } catch (e) { ctx = null; return false; }
      master = ctx.createGain();
      master.gain.value = VOL_MASTER;
      master.connect(ctx.destination);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = VOL_SFX;
      sfxBus.connect(master);
      musicBus = ctx.createGain();
      musicBus.gain.value = 0;
      musicBus.connect(master);

      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
    return true;
  }

  // ===== 악기 =====
  // 맑은 종소리 (뮤직박스·실로폰 느낌): 사인파 + 배음 조금, 짧게 사라짐
  function bell(midi, t, dur, gain, out) {
    const f = hz(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out);

    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = f;
    o1.connect(g);

    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    g2.connect(g);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = f * 3;
    o2.connect(g2);

    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  // 부드러운 바탕 화음
  function pad(midi, t, dur, gain) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.6);
    g.gain.setValueAtTime(gain, t + dur - 0.5);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.4);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    g.connect(lp);
    lp.connect(musicBus);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = hz(midi);
    o.connect(g);
    o.start(t);
    o.stop(t + dur + 0.5);
  }

  // 낮은 음 (부드럽게)
  function bass(midi, t, dur, gain) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(musicBus);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz(midi);
    o.connect(g);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // 카드 넘기는 '사락' 소리
  function swish(t, gain) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1800, t);
    bp.frequency.exponentialRampToValueAtTime(4200, t + 0.09);
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    src.connect(bp); bp.connect(g); g.connect(sfxBus);
    src.start(t);
    src.stop(t + 0.13);
  }

  // 낼 수 없을 때 '퉁' (낮고 짧게, 꾸중처럼 들리지 않게 작게)
  function thud(t) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    g.connect(sfxBus);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.15);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.2);
  }

  // ===== 효과음 =====
  const SFX = {
    // 카드를 냈을 때: 콤보 수만큼 도레미… 한 칸씩 올라감
    play: function (t, combo) {
      swish(t, 0.12);
      bell(comboNote(combo), t + 0.01, 0.55, 0.5, sfxBus);
    },
    // 개념 연결: 낸 음 위로 반짝이는 화음 세 음
    link: function (t, combo) {
      const n = comboNote(combo);
      [4, 7, 12].forEach(function (up, k) {
        bell(n + up, t + 0.14 + k * 0.07, 0.7, 0.32, sfxBus);
      });
    },
    draw: function (t) { swish(t, 0.3); },
    bad: function (t) { thud(t); },
    // 와일드: 반짝 올라가는 소리
    wild: function (t) {
      [84, 88, 91, 95, 96].forEach(function (m, k) { bell(m, t + k * 0.045, 0.5, 0.22, sfxBus); });
    },
    // 되돌리기: 두 음 내려감
    undo: function (t) {
      bell(79, t, 0.25, 0.3, sfxBus);
      bell(72, t + 0.09, 0.35, 0.3, sfxBus);
    },
    // 클리어: 도미솔도 + 마지막 화음
    clear: function (t) {
      [72, 76, 79, 84].forEach(function (m, k) { bell(m, t + k * 0.12, 0.6, 0.4, sfxBus); });
      [72, 76, 79, 84].forEach(function (m) { bell(m, t + 0.55, 1.4, 0.22, sfxBus); });
    },
    // 판이 끝남(클리어 못 함): 부드럽게 내려가는 두 음
    end: function (t) {
      bell(76, t, 0.5, 0.3, sfxBus);
      bell(72, t + 0.2, 0.9, 0.3, sfxBus);
    }
  };

  function play(name, arg) {
    if (!sfxOn || !SFX[name]) return;
    if (!ensure()) return;
    SFX[name](ctx.currentTime + 0.005, arg);
  }

  // ===== 배경음악 =====
  // 밤하늘 느낌의 느린 뮤직박스: 도-라-파-솔 화음이 돌고, 멜로디는 화음 음 안에서 매번 조금씩 다르게
  const BPM = 72;
  const EIGHTH = 60 / BPM / 2;
  const CHORDS = [
    { pad: [60, 64, 67], bass: 48, tones: [72, 74, 76, 79, 84] },  // 도 (C)
    { pad: [57, 60, 64], bass: 45, tones: [69, 72, 74, 76, 81] },  // 라 (Am)
    { pad: [53, 57, 60], bass: 41, tones: [69, 72, 74, 77, 81] },  // 파 (F)
    { pad: [55, 59, 62], bass: 43, tones: [67, 71, 74, 79, 83] }   // 솔 (G)
  ];
  // 한 마디 8칸 중 멜로디를 칠 자리 (마디마다 하나를 고름)
  const RHYTHMS = [
    [1, 0, 1, 0, 1, 1, 0, 0],
    [1, 0, 0, 1, 0, 1, 0, 0],
    [1, 1, 0, 1, 0, 0, 1, 0],
    [0, 0, 1, 0, 1, 0, 1, 0]
  ];

  let timer = null;
  let step = 0;          // 8분음표 칸 번호
  let nextTime = 0;
  let rhythm = RHYTHMS[0];
  let melodyIdx = 2;

  function scheduleStep(t) {
    const bar = Math.floor(step / 8);
    const pos = step % 8;
    const chord = CHORDS[bar % CHORDS.length];
    if (pos === 0) {
      rhythm = RHYTHMS[Math.floor(Math.random() * RHYTHMS.length)];
      chord.pad.forEach(function (m) { pad(m, t, EIGHTH * 8, 0.05); });
      bass(chord.bass, t, EIGHTH * 3.5, 0.22);
    }
    if (pos === 4) bass(chord.bass + 7, t, EIGHTH * 3, 0.12);
    if (rhythm[pos]) {
      // 지난 음 근처로 한두 칸만 움직여서 노래처럼 이어지게
      melodyIdx += [-1, 0, 1, 1, -1, 2, -2][Math.floor(Math.random() * 7)];
      melodyIdx = Math.max(0, Math.min(chord.tones.length - 1, melodyIdx));
      bell(chord.tones[melodyIdx], t, EIGHTH * 3, 0.12, musicBus);
    }
  }

  function tick() {
    // 0.2초 앞까지 미리 예약 (타이머가 조금 늦어도 박자가 흔들리지 않게)
    while (nextTime < ctx.currentTime + 0.2) {
      scheduleStep(nextTime);
      nextTime += EIGHTH;
      step++;
    }
  }

  function musicStart() {
    if (timer || !musicOn || !musicWanted) return;
    if (!ensure()) return;
    step = 0;
    nextTime = ctx.currentTime + 0.1;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(0, ctx.currentTime);
    musicBus.gain.linearRampToValueAtTime(VOL_MUSIC, ctx.currentTime + 1.5);
    timer = setInterval(tick, 50);
    tick();
  }

  function musicStop() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
    if (ctx) {
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
      musicBus.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.3);
    }
  }

  // 다른 탭으로 가면 소리를 멈추고, 돌아오면 이어서
  document.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    if (document.hidden) {
      ctx.suspend();
    } else {
      ctx.resume();
      nextTime = Math.max(nextTime, ctx.currentTime + 0.05);
    }
  });

  window.SOUND = {
    play: play,
    // 화면을 처음 누를 때 불러서 오디오를 깨움 (브라우저 자동 재생 규칙)
    unlock: function () { if (musicOn || sfxOn) ensure(); },
    // 게임 화면이 열리면 음악 시작
    startMusic: function () { musicWanted = true; musicStart(); },
    get musicOn() { return musicOn; },
    get sfxOn() { return sfxOn; },
    setMusic: function (on) {
      musicOn = !!on;
      if (musicOn) musicStart(); else musicStop();
    },
    setSfx: function (on) { sfxOn = !!on; },
    comboNote: comboNote
  };
})();
