// 복습 솔리테어 — 게임 진행, 화면 그리기, 터치 처리
// cards.js(window.CARD_DATA)를 먼저 불러온 뒤 실행된다.
(function () {
  'use strict';

  // ===== 기본 설정 =====
  const DATA = window.CARD_DATA;
  const META = DATA.meta;
  const RANKS = META.ranks;
  const VS = '︎'; // 무늬 기호를 컬러 이모지가 아닌 글자 모양으로 고정
  const SUIT = {};
  DATA.suits.forEach(function (s) { SUIT[s.id] = s; });

  const GAME_NAME = '복습 솔리테어';
  const FULL_TITLE = GAME_NAME + ' · ' + META.set;
  const BEST_KEY = 'review-solitaire:best:' + META.id; // 세트 고유값으로 따로 저장
  const LONG_PRESS_MS = 500;
  const HOVER_MS = 350;
  const FLY_MS = 200;

  const BOARD_COUNT = 28;
  const STOCK_COUNT = 23;
  const WILDS_PER_GAME = 2;
  const UNDOS_PER_GAME = 1;
  const STOCK_SHOW = 5; // 뽑기 더미에 쌓아 보여 줄 최대 장수

  // 소리 (sound.js). 파일이 없으면 소리 없이 진행
  const SOUND = window.SOUND || {
    play: function () {}, unlock: function () {}, startMusic: function () {},
    setMusic: function () {}, setSfx: function () {}, musicOn: false, sfxOn: false
  };

  // ===== 배치판 모양 =====
  // 모든 모양은 28장, 가로 10칸(x 0~9) × 4줄(row 0~3) 안에 들어감 → 화면 크기 계산은 그대로
  // 줄마다 반 칸씩 엇갈림: row 0·2는 x가 .5, row 1·3은 정수
  // 새 게임마다 모양 하나를 무작위로 고르고, 좌우 뒤집기도 무작위
  const SHAPES = [
    { name: '봉우리 셋', rows: [
      [1.5, 4.5, 7.5],
      [1, 2, 4, 5, 7, 8],
      [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5],
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]] },
    { name: '큰 산', rows: [
      [3.5, 4.5, 5.5],
      [2, 3, 4, 5, 6, 7],
      [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5],
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]] },
    { name: '쌍둥이 산', rows: [
      [1.5, 2.5, 6.5, 7.5],
      [1, 2, 3, 6, 7, 8],
      [0.5, 1.5, 2.5, 3.5, 5.5, 6.5, 7.5, 8.5],
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]] },
    { name: '골짜기', rows: [
      [0.5, 1.5, 7.5, 8.5],
      [0, 1, 2, 7, 8, 9],
      [0.5, 1.5, 2.5, 3.5, 5.5, 6.5, 7.5, 8.5],
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]] },
    { name: '다이아몬드', rows: [
      [3.5, 4.5, 5.5],
      [1, 2, 3, 4, 5, 6, 7, 8],
      [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5],
      [1, 2, 3, 4, 5, 6, 7, 8]] },
    { name: '계단', rows: [
      [6.5, 7.5, 8.5],
      [4, 5, 6, 7, 8, 9],
      [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5],
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]] }
  ];

  // 모양 → 칸 목록. cover: 바로 아랫줄에서 이 카드와 겹치는 카드 번호 (가로 거리 1 미만)
  // peak: 맨 윗줄 카드 (치우면 +50)
  function buildLayout(shape, mirror) {
    const slots = [];
    shape.rows.forEach(function (xs, row) {
      xs.forEach(function (x) {
        slots.push({ row: row, x: mirror ? 9 - x : x, cover: [], peak: row === 0 });
      });
    });
    slots.forEach(function (a) {
      slots.forEach(function (b, j) {
        if (b.row === a.row + 1 && Math.abs(b.x - a.x) < 1) a.cover.push(j);
      });
    });
    return slots;
  }

  let LAYOUT = null;      // 이번 판의 칸 목록
  let lastShape = -1;     // 같은 모양이 연달아 나오지 않게

  // ===== 화면 요소 =====
  const $ = function (id) { return document.getElementById(id); };
  const el = {
    app: $('app'),
    title: $('game-title'),
    score: $('score'),
    combo: $('combo'),
    best: $('best'),
    board: $('board'),
    stock: $('stock'),
    waste: $('waste'),
    wildBtn: $('btn-wild'),
    wildPips: $('wild-pips'),
    undoBtn: $('btn-undo'),
    undoPips: $('undo-pips'),
    newBtn: $('btn-new'),
    musicBtn: $('btn-music'),
    sfxBtn: $('btn-sfx'),
    helpBtn: $('btn-help'),
    tip: $('tip'),
    modal: $('modal'),
    modalBox: $('modal-box'),
    probe: $('probe'),
    start: $('start'),
    startSet: $('start-set'),
    startFan: $('start-fan'),
    startBtn: $('btn-start'),
    startHelpBtn: $('btn-start-help'),
    startBest: $('start-best')
  };

  // ===== 상태 =====
  let state = null;       // 현재 판
  let undoSnap = null;    // 직전 한 수의 상태 스냅샷
  let best = loadBest();
  let prevFaceUp = null;  // 직전 그리기 때 앞면이던 칸 (뒤집기 애니메이션용)
  let tipTimer = null;
  let wildSerial = 0;

  // ===== 최고 점수 (localStorage는 try/catch로만) =====
  function loadBest() {
    try {
      const v = parseInt(window.localStorage.getItem(BEST_KEY), 10);
      return isNaN(v) ? 0 : v;
    } catch (e) {
      return 0;
    }
  }

  function saveBest(v) {
    try {
      window.localStorage.setItem(BEST_KEY, String(v));
    } catch (e) {
      // 저장할 수 없는 환경(사생활 보호 모드 등)이면 조용히 넘어감
    }
  }

  // ===== 덱 =====
  function makePool() {
    const pool = [];
    DATA.cards.forEach(function (c) {
      for (let n = 0; n < META.copies; n++) {
        pool.push({ uid: c.id + '#' + n, data: c });
      }
    });
    return pool;
  }

  // Fisher-Yates 섞기
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  function newGame() {
    // 모양 고르기 (바로 앞 판과 다른 모양)
    let pick;
    do { pick = Math.floor(Math.random() * SHAPES.length); } while (pick === lastShape && SHAPES.length > 1);
    lastShape = pick;
    LAYOUT = buildLayout(SHAPES[pick], Math.random() < 0.5);
    el.board.setAttribute('aria-label', '카드 배치판 · ' + SHAPES[pick].name + ' 모양');
    const deck = shuffle(makePool()).slice(0, BOARD_COUNT + 1 + STOCK_COUNT);
    state = {
      slots: deck.slice(0, BOARD_COUNT).map(function (card) { return { card: card, removed: false }; }),
      waste: [deck[BOARD_COUNT]],
      stock: deck.slice(BOARD_COUNT + 1),
      score: 0,
      combo: 0,
      wildsLeft: WILDS_PER_GAME,
      undoLeft: UNDOS_PER_GAME,
      moves: 0,
      linkCount: 0,
      linkBySuit: {},
      links: [],         // 연결 기록 (중복 포함)
      clearBonus: 0,
      shape: SHAPES[pick].name,
      over: false
    };
    DATA.suits.forEach(function (s) { state.linkBySuit[s.id] = 0; });
    undoSnap = null;
    prevFaceUp = null;
    linkOpen = false;
    afterLink = [];
    closeModal();
    render();
  }

  // ===== 판정 =====
  function topWaste() {
    return state.waste[state.waste.length - 1];
  }

  function isFaceUp(i) {
    if (state.slots[i].removed) return false;
    return LAYOUT[i].cover.every(function (j) { return state.slots[j].removed; });
  }

  // 숫자 차이가 1이거나 {1, 마지막 숫자} 쌍이면 이어짐 (무늬는 보지 않음)
  function ranksConnect(a, b) {
    return Math.abs(a - b) === 1 || (Math.min(a, b) === 1 && Math.max(a, b) === RANKS);
  }

  function canPlay(card, top) {
    if (top.wild) return true;
    return ranksConnect(card.data.rank, top.data.rank);
  }

  // 같은 단원 + 순서 ±1 → 개념 연결
  function isLink(card, top) {
    return !top.wild && card.data.suit === top.data.suit && ranksConnect(card.data.rank, top.data.rank);
  }

  // 개념 순서로 정렬한 [앞 개념, 뒤 개념]. 앞 개념의 next를 보여 준다.
  // 8↔1이면 8이 앞 (8의 next가 1로 이어지는 설명)
  function orderPair(a, b) {
    const ra = a.data.rank;
    const rb = b.data.rank;
    if (Math.min(ra, rb) === 1 && Math.max(ra, rb) === RANKS) {
      return ra === RANKS ? [a, b] : [b, a];
    }
    return ra < rb ? [a, b] : [b, a];
  }

  function hasMove() {
    const top = topWaste();
    for (let i = 0; i < BOARD_COUNT; i++) {
      if (isFaceUp(i) && canPlay(state.slots[i].card, top)) return true;
    }
    return false;
  }

  function canUndo() {
    return !state.over && state.undoLeft > 0 && undoSnap !== null;
  }

  function canWild() {
    return !state.over && state.wildsLeft > 0 && !topWaste().wild;
  }

  // ===== 되돌리기용 스냅샷 =====
  function takeSnapshot() {
    return {
      removed: state.slots.map(function (s) { return s.removed; }),
      waste: state.waste.slice(),
      stock: state.stock.slice(),
      score: state.score,
      combo: state.combo,
      wildsLeft: state.wildsLeft,
      moves: state.moves,
      linkCount: state.linkCount,
      linkBySuit: Object.assign({}, state.linkBySuit),
      links: state.links.slice()
    };
  }

  function restoreSnapshot(s) {
    state.slots.forEach(function (slot, i) { slot.removed = s.removed[i]; });
    state.waste = s.waste;
    state.stock = s.stock;
    state.score = s.score;
    state.combo = s.combo;
    state.wildsLeft = s.wildsLeft;
    state.moves = s.moves;
    state.linkCount = s.linkCount;
    state.linkBySuit = s.linkBySuit;
    state.links = s.links;
  }

  // ===== 행동 =====
  function playSlot(i, cardEl) {
    if (state.over) return;
    if (!isFaceUp(i)) { shake(cardEl); return; }

    const card = state.slots[i].card;
    const top = topWaste();
    if (!canPlay(card, top)) { shake(cardEl); return; }

    undoSnap = takeSnapshot();
    const linked = isLink(card, top);
    const flyer = makeFlyer(cardEl);

    state.slots[i].removed = true;
    state.waste.push(card);
    state.moves++;
    state.combo++;
    state.score += 10 * state.combo;
    if (LAYOUT[i].peak) state.score += 50;
    SOUND.play('play', state.combo); // 콤보만큼 도레미… 한 칸씩 올라감

    if (linked) {
      state.score += 30;
      const pair = orderPair(top, card);
      state.linkCount++;
      state.linkBySuit[card.data.suit]++;
      state.links.push({ from: pair[0].data, to: pair[1].data });
      SOUND.play('link', state.combo);
      showLinkPopup(pair[0].data, pair[1].data);
    }

    render();
    flyToWaste(flyer);
    afterMove();
  }

  function drawStock() {
    if (state.over) return;
    if (state.stock.length === 0) { shake(el.stock); return; }
    undoSnap = takeSnapshot();
    const flyer = makeFlyer(el.stock.lastElementChild);
    state.waste.push(state.stock.pop());
    state.moves++;
    state.combo = 0; // 뽑기 더미를 쓰면 콤보가 끊김
    SOUND.play('draw');
    render();
    flyToWaste(flyer);
    afterMove();
  }

  function useWild() {
    if (!canWild()) return;
    undoSnap = takeSnapshot();
    wildSerial++;
    state.waste.push({ uid: 'wild-' + wildSerial, wild: true });
    state.wildsLeft--;
    SOUND.play('wild');
    state.moves++;
    // 와일드: 콤보 유지, 점수 없음
    closeModal();
    render();
    afterMove();
  }

  function undo() {
    if (!canUndo()) return;
    restoreSnapshot(undoSnap);
    undoSnap = null;
    state.undoLeft--;
    SOUND.play('undo');
    closeModal();
    prevFaceUp = null; // 되돌린 뒤에는 뒤집기 애니메이션 없이 그림
    render();
  }

  // 한 수 둔 뒤: 클리어 / 막힘 확인
  function afterMove() {
    const allCleared = state.slots.every(function (s) { return s.removed; });
    if (allCleared) {
      state.clearBonus = 300 + 20 * state.stock.length;
      state.score += state.clearBonus;
      finishGame(true);
      return;
    }
    if (state.stock.length === 0 && !hasMove()) {
      if (canWild() || canUndo()) {
        setTimeout(showStuck, FLY_MS + 150);
      } else {
        finishGame(false);
      }
    }
  }

  function finishGame(cleared) {
    state.over = true;
    let isNew = false;
    if (state.score > best) {
      best = state.score;
      saveBest(best);
      isNew = true;
    }
    render();
    setTimeout(function () {
      // 개념 연결 창이 열려 있으면 그 창을 닫은 뒤에 결과를 보여 줌
      if (linkOpen) { afterLink.push(function () { showResult(cleared, isNew); }); return; }
      showResult(cleared, isNew);
    }, FLY_MS + 250);
  }

  // ===== 그리기 =====
  function fmt(n) {
    return n.toLocaleString('ko-KR');
  }

  function sym(suitId) {
    return SUIT[suitId].symbol + VS;
  }

  function render() {
    hideTip();
    el.score.textContent = fmt(state.score);
    el.combo.textContent = 'x' + state.combo;
    el.best.textContent = fmt(Math.max(best, 0));

    // 배치판
    const frag = document.createDocumentFragment();
    const faceNow = new Set();
    state.slots.forEach(function (slot, i) {
      if (slot.removed) return;
      const L = LAYOUT[i];
      const up = isFaceUp(i);
      const cardEl = up ? makeFace(slot.card) : makeBack();
      cardEl.style.setProperty('--x', L.x);
      cardEl.style.setProperty('--row', L.row);
      cardEl.style.zIndex = String(L.row + 1);
      cardEl.dataset.slot = String(i);
      if (up) {
        faceNow.add(i);
        if (prevFaceUp && !prevFaceUp.has(i)) cardEl.classList.add('flip-in');
        cardEl.tabIndex = 0;
        cardEl.setAttribute('role', 'button');
        bindInfo(cardEl, slot.card.data);
      } else {
        cardEl.setAttribute('aria-label', '뒷면 카드');
      }
      bindSlot(cardEl, i);
      frag.appendChild(cardEl);
    });
    prevFaceUp = faceNow;
    el.board.replaceChildren(frag);

    // 뽑기 더미: 숫자 없이 뒷면 카드가 쌓인 모습 (최대 STOCK_SHOW장, 그보다 적으면 남은 만큼)
    if (state.stock.length > 0) {
      const n = Math.min(state.stock.length, STOCK_SHOW);
      const backs = [];
      for (let k = 0; k < n; k++) {
        const b = makeBack();
        b.classList.add('stack');
        b.style.setProperty('--k', String(k)); // 0 = 맨 아래, 위로 갈수록 조금씩 왼쪽 위로
        backs.push(b);
      }
      el.stock.replaceChildren.apply(el.stock, backs);
      el.stock.style.setProperty('--n', String(n));
      el.stock.classList.remove('empty');
    } else {
      const mark = document.createElement('span');
      mark.className = 'empty-mark';
      mark.textContent = '비었어요';
      el.stock.replaceChildren(mark);
      el.stock.classList.add('empty');
    }
    el.stock.setAttribute('aria-label', state.stock.length > 0
      ? '뽑기 더미에서 한 장 뽑기 (' + state.stock.length + '장 남음)'
      : '뽑기 더미가 비었어요');
    el.stock.disabled = state.over;

    // 바닥 카드
    const top = topWaste();
    const topEl = top.wild ? makeWild() : makeFace(top);
    if (!top.wild) bindInfo(topEl, top.data);
    el.waste.replaceChildren(topEl);

    // 도움 버튼
    // 와일드·되돌리기 아이콘: 남은 횟수는 점으로
    setPips(el.wildPips, state.wildsLeft, WILDS_PER_GAME);
    setPips(el.undoPips, state.undoLeft, UNDOS_PER_GAME);
    el.wildBtn.disabled = !canWild();
    el.undoBtn.disabled = !canUndo();
    el.wildBtn.setAttribute('aria-label', '와일드 쓰기 (' + state.wildsLeft + '번 남음)');
    el.undoBtn.setAttribute('aria-label', '한 수 되돌리기 (' + state.undoLeft + '번 남음)');
  }

  function setPips(box, left, total) {
    const dots = [];
    for (let k = 0; k < total; k++) dots.push(h('span', 'pip' + (k < left ? ' on' : '')));
    box.replaceChildren.apply(box, dots);
  }

  function makeFace(card) {
    const d = card.data;
    const s = SUIT[d.suit];
    const root = document.createElement('div');
    root.className = 'card face';
    root.style.setProperty('--suit', s.color);
    root.setAttribute('aria-label', s.short + ' ' + d.rank + '번 ' + d.name);

    const corner = document.createElement('div');
    corner.className = 'corner';
    const r = document.createElement('span');
    r.textContent = String(d.rank);
    const m = document.createElement('span');
    m.textContent = sym(d.suit);
    corner.append(r, m);

    const art = document.createElement('div');
    art.className = 'art';
    art.dataset.id = d.id;
    setArt(art, d);

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = d.name;

    root.append(corner, art, name);
    return root;
  }

  function makeBack() {
    const b = document.createElement('div');
    b.className = 'card back';
    return b;
  }

  // 카드 뒷면 가운데에 있는 팔각 별 (와일드 카드·와일드 아이콘에 같이 씀)
  const STAR_PATH = 'M12.00 0.50L13.30 8.86L16.95 7.05L15.14 10.70L23.50 12.00L15.14 13.30L16.95 16.95L13.30 15.14L12.00 23.50L10.70 15.14L7.05 16.95L8.86 13.30L0.50 12.00L8.86 10.70L7.05 7.05L10.70 8.86Z';

  // 와일드 카드: 금색 카드 + 뒷면의 팔각 별
  function makeWild() {
    const w = document.createElement('div');
    w.className = 'card wild';
    w.setAttribute('aria-label', '와일드 카드: 아무 카드나 낼 수 있어요');
    const star = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    star.setAttribute('viewBox', '0 0 24 24');
    star.setAttribute('class', 'star');
    star.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', STAR_PATH);
    star.appendChild(path);
    const t = document.createElement('span');
    t.className = 'wild-text';
    t.textContent = '와일드';
    w.append(star, t);
    return w;
  }

  // ===== 카드 그림 (없으면 단원 색 + 큰 무늬로 대체) =====
  const imageStatus = {}; // id → 'ok' | 'fail' (없으면 아직 확인 중)

  function preloadImages() {
    DATA.cards.forEach(function (d) {
      if (!d.image) { imageStatus[d.id] = 'fail'; return; }
      const img = new Image();
      img.onload = function () {
        imageStatus[d.id] = 'ok';
        refreshArt(d);
      };
      img.onerror = function () { imageStatus[d.id] = 'fail'; };
      img.src = d.image;
    });
  }

  function setArt(art, d) {
    if (imageStatus[d.id] === 'ok') {
      art.classList.remove('no-img');
      art.style.backgroundImage = 'url("' + d.image + '")';
      art.replaceChildren();
    } else {
      art.classList.add('no-img');
      art.style.backgroundImage = '';
      const big = document.createElement('span');
      big.className = 'big';
      big.textContent = sym(d.suit);
      art.replaceChildren(big);
    }
  }

  function refreshArt(d) {
    document.querySelectorAll('.art[data-id="' + d.id + '"]').forEach(function (a) { setArt(a, d); });
  }

  // ===== 카드 이동 애니메이션 =====
  // 누른 카드의 복제본을 화면 위에 띄워 바닥 카드 자리로 날려 보낸다.
  function makeFlyer(cardEl) {
    if (!cardEl || !cardEl.isConnected) return null;
    const r = cardEl.getBoundingClientRect();
    const f = cardEl.cloneNode(true);
    f.classList.remove('flip-in', 'shake');
    f.classList.add('flyer');
    f.classList.remove('stack');
    f.style.setProperty('--w', r.width + 'px'); // 원래 자리의 카드 폭 그대로
    f.style.left = r.left + 'px';
    f.style.top = r.top + 'px';
    f.style.zIndex = '';
    f.removeAttribute('tabindex');
    f.removeAttribute('role');
    return { node: f, rect: r };
  }

  function flyToWaste(flyer) {
    if (!flyer) return;
    const target = el.waste.firstElementChild;
    if (!target) return;
    const to = target.getBoundingClientRect();
    const f = flyer.node;
    document.body.appendChild(f);
    target.style.visibility = 'hidden';
    const dx = to.left - flyer.rect.left;
    const dy = to.top - flyer.rect.top;
    const scale = to.width / flyer.rect.width;
    // 다음 프레임에 이동 시작
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        f.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + scale + ')';
      });
    });
    setTimeout(function () {
      f.remove();
      target.style.visibility = '';
    }, FLY_MS + 30);
  }

  function shake(node) {
    if (!node) return;
    SOUND.play('bad');
    node.classList.remove('shake');
    void node.offsetWidth; // 애니메이션 다시 시작
    node.classList.add('shake');
    node.addEventListener('animationend', function done() {
      node.classList.remove('shake');
      node.removeEventListener('animationend', done);
    });
  }

  // ===== 입력 =====
  function bindSlot(cardEl, i) {
    cardEl.addEventListener('click', function () {
      if (cardEl._longPressed) { cardEl._longPressed = false; return; } // 길게 누른 뒤에는 내지 않음
      playSlot(i, cardEl);
    });
    cardEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        playSlot(i, cardEl);
      }
    });
  }

  // 길게 누르기(500ms) 또는 마우스 올리기 → 개념 설명 말풍선
  function bindInfo(cardEl, d) {
    let pressTimer = null;
    let hoverTimer = null;
    let sx = 0;
    let sy = 0;

    function cancelPress() {
      clearTimeout(pressTimer);
      pressTimer = null;
    }

    cardEl.addEventListener('pointerdown', function (e) {
      cardEl._longPressed = false;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      sx = e.clientX;
      sy = e.clientY;
      cancelPress();
      pressTimer = setTimeout(function () {
        pressTimer = null;
        cardEl._longPressed = true;
        showTip(cardEl, d);
      }, LONG_PRESS_MS);
    });
    cardEl.addEventListener('pointermove', function (e) {
      if (pressTimer && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancelPress();
    });
    cardEl.addEventListener('pointerup', cancelPress);
    cardEl.addEventListener('pointercancel', cancelPress);

    // 마우스 올리기는 실제 마우스일 때만 (터치 탭에서 말풍선이 번쩍이지 않게)
    cardEl.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(function () { showTip(cardEl, d); }, HOVER_MS);
    });
    cardEl.addEventListener('pointerleave', function (e) {
      cancelPress();
      clearTimeout(hoverTimer);
      if (e.pointerType === 'mouse') hideTip();
    });
    cardEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  // ===== 말풍선 =====
  function showTip(anchor, d) {
    if (!anchor.isConnected) return;
    const s = SUIT[d.suit];
    const tip = el.tip;
    tip.style.setProperty('--suit', s.color);

    const title = document.createElement('div');
    title.className = 'tip-title';
    const ms = document.createElement('span');
    ms.className = 'sym';
    ms.textContent = sym(d.suit) + ' ';
    title.append(ms, document.createTextNode(d.name));

    const unit = document.createElement('div');
    unit.className = 'tip-unit';
    unit.textContent = s.unit + ' · ' + d.rank + '번째 개념';

    const p = document.createElement('p');
    p.textContent = d.desc;

    tip.replaceChildren(title, unit, p);
    tip.hidden = false;

    const r = anchor.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = r.left + r.width / 2 - t.width / 2;
    left = Math.max(8, Math.min(left, vw - t.width - 8));
    let top = r.top - t.height - 8;
    if (top < 8) top = r.bottom + 8;
    top = Math.max(8, Math.min(top, vh - t.height - 8));
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';

    clearTimeout(tipTimer);
    tipTimer = setTimeout(hideTip, 6000);
  }

  function hideTip() {
    clearTimeout(tipTimer);
    el.tip.hidden = true;
  }

  // (개념 연결 창은 창 함수들 아래에 있음)

  // ===== 창 =====
  // 창은 한 번에 하나만. 열려 있는 동안 뒤 화면은 inert로 막아 포커스가 빠져나가지 않게 함
  let modalClosable = false;
  let focusBeforeModal = null;

  function openModal(nodes, opts) {
    hideTip();
    if (el.modal.hidden) focusBeforeModal = document.activeElement;
    modalClosable = !!(opts && opts.closable);
    el.modalBox.replaceChildren.apply(el.modalBox, nodes);
    const title = el.modalBox.querySelector('h2');
    if (title) {
      title.id = 'modal-title';
      el.modalBox.setAttribute('aria-labelledby', 'modal-title');
    }
    el.modal.hidden = false;
    el.app.inert = true;
    el.modalBox.scrollTop = 0;
    // 열리면 주 버튼(보조 버튼이 아닌 첫 버튼)에 포커스
    const main = el.modalBox.querySelector('.modal-buttons .btn:not(.secondary)') || el.modalBox.querySelector('button, summary');
    if (main) main.focus({ preventScroll: true });
  }

  function closeModal() {
    if (el.modal.hidden) return;
    el.modal.hidden = true;
    el.modalBox.replaceChildren();
    el.modalBox.className = 'modal-box';
    el.modalBox.style.removeProperty('--suit');
    el.app.inert = !el.start.hidden; // 시작 화면이 떠 있으면 게임 화면은 계속 막아 둠
    // 창을 열기 전 포커스 자리로 돌려놓기
    if (focusBeforeModal && focusBeforeModal.isConnected) focusBeforeModal.focus({ preventScroll: true });
    focusBeforeModal = null;
  }

  function h(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function button(label, onClick, secondary) {
    const b = h('button', 'btn' + (secondary ? ' secondary' : ''), label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  // ===== 개념 연결 창 =====
  // 같은 단원 ±1로 이으면 화면 가운데에 연결 설명을 띄우고, [확인]을 눌러야 닫힘
  // 확인 버튼은 잠깐(LINK_READ_MS) 뒤에 눌림 → 바로 넘기지 말고 한 번 읽게 함
  const LINK_READ_MS = 1500;
  let linkOpen = false;
  let afterLink = []; // 연결 창이 닫힌 뒤 띄울 창(막힘·결과)

  function linkMini(d) {
    const m = h('div', 'link-mini');
    m.style.setProperty('--suit', SUIT[d.suit].color);
    m.append(h('span', 'link-mini-rank', d.rank + ' ' + sym(d.suit)));
    const art = h('div', 'art');
    setArt(art, d);
    m.append(art, h('span', 'link-mini-name', d.name));
    return m;
  }

  function showLinkPopup(from, to) {
    linkOpen = true;
    const head = h('p', 'link-head');
    head.append(h('span', 'link-badge', '개념 연결'), h('span', 'link-bonus', '+30점'));

    const pair = h('div', 'link-pair');
    pair.append(linkMini(from), h('span', 'link-arrow', '→'), linkMini(to));

    const ok = button('읽는 중…', closeLinkPopup);
    ok.disabled = true;
    const btns = h('div', 'modal-buttons');
    btns.append(ok);

    openModal([
      head,
      h('h2', '', sym(from.suit) + ' ' + from.name + ' → ' + to.name),
      pair,
      h('p', 'link-next', from.next),
      btns
    ]);
    el.modalBox.classList.add('link-box');
    el.modalBox.style.setProperty('--suit', SUIT[from.suit].color);

    setTimeout(function () {
      if (!ok.isConnected) return;
      ok.disabled = false;
      ok.textContent = '확인했어요';
      ok.focus({ preventScroll: true });
    }, LINK_READ_MS);
  }

  function closeLinkPopup() {
    linkOpen = false;
    closeModal();
    // 기다리던 창(막힘·결과)이 있으면 이어서 띄움
    const next = afterLink;
    afterLink = [];
    next.forEach(function (fn) { fn(); });
  }

  // 뽑기 더미가 비고 낼 카드가 없을 때
  function showStuck() {
    if (state.over || state.stock.length > 0 || hasMove()) return;
    // 개념 연결 창이 열려 있으면 그 창을 닫은 뒤에 띄움
    if (linkOpen) { afterLink.push(showStuck); return; }
    const btns = h('div', 'modal-buttons');
    btns.append(button('여기서 끝내기', function () { closeModal(); finishGame(false); }, true));
    // 와일드가 있으면 와일드가 주 버튼, 없으면 되돌리기가 주 버튼
    if (canUndo()) btns.append(button('↶ 한 수 되돌리기', undo, canWild()));
    if (canWild()) btns.append(button('★ 와일드 쓰기 (' + state.wildsLeft + '장 남음)', useWild));
    openModal([
      h('h2', '', '낼 수 있는 카드가 없어요'),
      h('p', '', '뽑기 더미도 다 썼어요. 와일드나 되돌리기로 계속하거나, 여기서 끝낼 수 있어요.'),
      btns
    ]);
  }

  function showResult(cleared, isNew) {
    SOUND.play(cleared ? 'clear' : 'end');
    const nodes = [];
    nodes.push(h('h2', '', cleared ? '클리어 · 카드를 모두 치웠어요' : '이번 판은 여기까지예요'));

    const scoreLine = h('div', 'result-score', fmt(state.score));
    scoreLine.append(h('small', '', '최고 ' + fmt(best)));
    if (isNew) scoreLine.append(h('span', 'new-record', '새 기록'));
    nodes.push(scoreLine);

    if (cleared) {
      nodes.push(h('p', 'bonus-line', '클리어 보너스 +300 · 남은 뽑기 카드 ' + state.stock.length + '장 × 20 = +' + (state.stock.length * 20)));
    } else {
      const left = state.slots.filter(function (s) { return !s.removed; }).length;
      nodes.push(h('p', 'bonus-line', '배치판에 카드 ' + left + '장이 남았어요. 다음 판에는 모두 치워 봐요!'));
    }

    // 이번 판에 연결한 구간 (개념 순서 기준으로 중복 제거)
    const seen = new Set();
    const unique = [];
    state.links.forEach(function (l) {
      const key = l.from.id + '>' + l.to.id;
      if (seen.has(key)) return;
      seen.add(key);
      unique.push(l);
    });

    nodes.push(h('h3', 'result-sub', '개념 길 (개념 연결 ' + state.linkCount + '번)'));
    const paths = h('div', 'concept-paths');
    DATA.suits.forEach(function (s) { paths.append(makeConceptPath(s, seen)); });
    nodes.push(paths);

    // 연결 칩: 누르면 연결 설명이 펼쳐짐 (details/summary라 키보드로도 열림)
    if (unique.length > 0) {
      nodes.push(h('h3', 'result-sub', '이번 판에 연결한 개념 · 눌러서 설명 보기'));
      const list = h('div', 'link-list');
      unique.forEach(function (l) {
        const d = h('details', 'link-chip');
        d.style.setProperty('--suit', SUIT[l.from.suit].color);
        const sm = h('summary');
        sm.append(h('span', 'sym', sym(l.from.suit) + ' '), document.createTextNode(l.from.name + ' → ' + l.to.name));
        d.append(sm, h('p', '', l.from.next));
        list.append(d);
      });
      nodes.push(list);
    } else {
      nodes.push(h('p', 'empty-links', '이번 판에는 개념 연결이 없었어요. 같은 무늬 카드를 1, 2, 3처럼 순서대로 이어서 내 보세요!'));
    }

    nodes.push(makeShareBox({
      cleared: cleared, isNew: isNew, score: state.score, best: best,
      linkCount: state.linkCount, unique: unique, seen: seen
    }));

    const btns = h('div', 'modal-buttons');
    btns.append(button('배치판 보기', closeModal, true), button('새 게임 시작', newGame));
    nodes.push(btns);
    openModal(nodes, { closable: true });
  }

  // 단원 하나의 카드(1~8 순서)와 구간별 연결 여부
  // lit[k]: k번째 카드 → 다음 카드 구간을 이었는지 (마지막은 8→1)
  function pathLit(suit, seen) {
    const cards = DATA.cards
      .filter(function (c) { return c.suit === suit.id; })
      .sort(function (a, b) { return a.rank - b.rank; });
    const lit = [];
    for (let k = 0; k < cards.length; k++) {
      const next = cards[(k + 1) % cards.length];
      lit.push(seen.has(cards[k].id + '>' + next.id));
    }
    return { cards: cards, lit: lit, count: lit.filter(Boolean).length };
  }

  // 단원 하나의 개념 길: 1 ─ 2 ─ … ─ 8 ─↺ (8→1 되돌이 구간까지 8구간)
  // 이은 구간은 굵은 실선 + 양 끝 점 채움, 못 이은 구간은 가는 점선 (색만으로 구분하지 않음)
  function makeConceptPath(suit, seen) {
    const p = pathLit(suit, seen);
    const cards = p.cards;
    const lit = p.lit;
    const litCount = p.count;

    const row = h('div', 'concept-path');
    row.style.setProperty('--suit', suit.color);
    row.setAttribute('role', 'img');
    row.setAttribute('aria-label', suit.short + ' 개념 길, ' + lit.length + '구간 중 ' + litCount + '구간 연결');

    const label = h('div', 'path-label');
    label.append(h('span', 'sym', sym(suit.id)), document.createTextNode(' ' + suit.short + ' '), h('b', '', litCount + '/' + lit.length));
    row.append(label);

    const track = h('div', 'path-track');
    cards.forEach(function (c, k) {
      const prevLit = lit[(k - 1 + lit.length) % lit.length];
      const node = h('span', 'node' + (lit[k] || prevLit ? ' on' : ''), String(c.rank));
      node.title = c.rank + '. ' + c.name;
      track.append(node);
      const seg = h('span', 'seg' + (lit[k] ? ' on' : '') + (k === cards.length - 1 ? ' ret' : ''));
      seg.title = c.name + ' → ' + cards[(k + 1) % cards.length].name;
      track.append(seg);
    });
    track.append(h('span', 'ret-mark' + (lit[lit.length - 1] ? ' on' : ''), '↺1'));
    row.append(track);
    return row;
  }

  // ===== 결과 올리기 (패들렛 등) =====
  // 점수 글 복사 · 결과 그림 복사 · 결과 그림 저장. 서버로 보내지 않고, 학생이 직접 붙여 넣음
  // 그림은 캔버스에 글자·도형만 그림 (카드 그림 파일을 쓰면 file://에서 캔버스가 막혀 저장이 안 됨)
  const SHARE_W = 1080;
  const SHARE_H = 1350;

  function makeShareBox(r) {
    const box = h('div', 'share-box');
    box.append(h('h3', 'result-sub', '결과 올리기'));
    const row = h('div', 'share-buttons');

    const textBtn = shareButton('점수 글 복사', function () {
      return copyText(shareText(r));
    });
    row.append(textBtn);

    // 그림 복사는 ClipboardItem을 아는 브라우저에서만 보여 줌
    if (navigator.clipboard && window.ClipboardItem) {
      row.append(shareButton('그림 복사', function () {
        // 클릭 안에서 바로 write를 불러야 하므로 그림은 약속(Promise)으로 넘김
        const png = drawShareImage(r).then(canvasToBlob);
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      }));
    }

    row.append(shareButton('그림 저장', function () {
      return drawShareImage(r).then(canvasToBlob).then(function (blob) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = '복습솔리테어-' + r.score + '점.png';
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      });
    }, '저장했어요'));

    box.append(row, h('p', 'share-hint', '복사한 뒤 패들렛 글쓰기 칸에 붙여 넣어요 (Ctrl+V). 저장한 그림은 파일로 올리면 돼요.'));
    return box;
  }

  // 누르면 할 일을 하고, 잠깐 결과를 버튼 글자로 알려 줌
  function shareButton(label, run, doneLabel) {
    const b = button(label, function () {
      if (b.disabled) return;
      b.disabled = true;
      let p;
      try { p = Promise.resolve(run()); } catch (e) { p = Promise.reject(e); }
      p.then(function () {
        b.textContent = doneLabel || '복사했어요';
      }, function () {
        b.textContent = '안 돼요 · 저장을 써 봐요';
      }).then(function () {
        setTimeout(function () {
          b.textContent = label;
          b.disabled = false;
        }, 2000);
      });
    }, true);
    b.classList.add('share-btn');
    return b;
  }

  function shareText(r) {
    const lines = [];
    lines.push(FULL_TITLE);
    lines.push('점수 ' + fmt(r.score) + '점' + (r.cleared ? ' · 클리어' : '') + (r.isNew ? ' · 새 기록' : ''));
    lines.push('개념 연결 ' + r.linkCount + '번');
    lines.push(DATA.suits.map(function (s) {
      return sym(s.id) + ' ' + s.short + ' ' + pathLit(s, r.seen).count + '/8';
    }).join(' · '));
    if (r.unique.length > 0) {
      lines.push('이은 개념: ' + r.unique.map(function (l) { return l.from.name + ' → ' + l.to.name; }).join(', '));
    }
    return lines.join('\n');
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return copyTextOld(text); });
    }
    return copyTextOld(text);
  }

  // 클립보드 API가 없거나 막힌 브라우저용 옛 방식
  function copyTextOld(text) {
    return new Promise(function (resolve, reject) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      el.modalBox.append(ta); // 창 안에 넣어야 inert에 막히지 않음
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      if (ok) resolve(); else reject(new Error('copy failed'));
    });
  }

  function canvasToBlob(canvas) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob); else reject(new Error('toBlob failed'));
      }, 'image/png');
    });
  }

  // 글꼴을 다 불러온 뒤 그림 그리기 (글꼴이 늦으면 기본 글꼴로 그림)
  function drawShareImage(r) {
    const wait = document.fonts && document.fonts.load
      ? Promise.all([
          document.fonts.load('700 40px Sunflower'),
          document.fonts.load('500 40px Sunflower'),
          document.fonts.load('40px "Gowun Dodum"')
        ]).catch(function () {})
      : Promise.resolve();
    return wait.then(function () { return paintShare(r); });
  }

  function paintShare(r) {
    const W = SHARE_W, H = SHARE_H;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const col = function (name, fb) { return (css.getPropertyValue(name) || '').trim() || fb; };
    const CREAM = col('--cream', '#FFF8EC');
    const INK = col('--ink', '#23263a');
    const NAVY = col('--navy', '#2E3A78');
    const MUTED = col('--muted', '#6B6556');
    const LINE = col('--line-strong', '#C4BCAB');
    const PAPER = col('--paper', '#FFFFFF');
    const RECORD = col('--record', '#B5401F');
    const DISP = '"Sunflower", "Malgun Gothic", sans-serif';
    const TEXT = '"Gowun Dodum", "Malgun Gothic", sans-serif';
    const font = function (w, px, fam) { g.font = w + ' ' + px + 'px ' + (fam || DISP); };
    const M = 72; // 좌우 여백

    // 바탕과 윗띠
    g.fillStyle = CREAM;
    g.fillRect(0, 0, W, H);
    g.fillStyle = NAVY;
    g.fillRect(0, 0, W, 132);
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    font(700, 46);
    g.fillText(GAME_NAME, M, 68);
    font(500, 32);
    g.textAlign = 'right';
    g.fillText(META.set, W - M, 68);
    g.textAlign = 'left';

    // 결과 제목 + 점수
    g.textBaseline = 'alphabetic';
    g.fillStyle = INK;
    font(700, 44);
    g.fillText(r.cleared ? '클리어 · 카드를 모두 치웠어요' : '이번 판 결과', M, 222);

    font(700, 150);
    g.fillStyle = NAVY;
    const scoreStr = fmt(r.score);
    g.fillText(scoreStr, M - 4, 392);
    const sw = g.measureText(scoreStr).width;
    font(500, 52);
    g.fillText('점', M + sw + 8, 392);

    let y = 458;
    font(500, 34);
    g.fillStyle = MUTED;
    const sub = '최고 ' + fmt(r.best) + '   ·   개념 연결 ' + r.linkCount + '번';
    g.fillText(sub, M, y);
    if (r.isNew) {
      const subW = g.measureText(sub).width;
      font(700, 30);
      const tag = '새 기록';
      const tw = g.measureText(tag).width + 36;
      const tx = M + subW + 24;
      roundRect(g, tx, y - 34, tw, 46, 23);
      g.fillStyle = RECORD;
      g.fill();
      g.fillStyle = '#fff';
      g.fillText(tag, tx + 18, y);
    }

    // 개념 길 (단원 4개)
    y = 548;
    g.fillStyle = INK;
    font(700, 36);
    g.fillText('개념 길', M, y);

    const trackX0 = 380;
    const retW = 52;
    const nodeR = 22;
    const step = (W - M - retW - trackX0 - nodeR) / 8;
    DATA.suits.forEach(function (s, i) {
      const p = pathLit(s, r.seen);
      const cy = 628 + i * 92;
      // 단원 이름
      g.textBaseline = 'middle';
      g.fillStyle = s.color;
      font(700, 34);
      g.fillText(s.symbol + '︎', M, cy);
      g.fillStyle = INK;
      font(500, 30);
      g.fillText(s.short, M + 40, cy);
      g.fillStyle = MUTED;
      font(500, 26);
      g.textAlign = 'right';
      g.fillText(p.count + '/8', trackX0 - 32, cy);
      g.textAlign = 'left';

      const xs = p.cards.map(function (_, k) { return trackX0 + nodeR + k * step; });
      const endX = xs[7] + step; // ↺1 자리
      // 구간: 이은 곳은 굵은 실선, 못 이은 곳은 가는 점선
      p.lit.forEach(function (on, k) {
        const x1 = xs[k] + nodeR;
        const x2 = (k < 7 ? xs[k + 1] : endX) - nodeR;
        g.beginPath();
        g.moveTo(x1, cy);
        g.lineTo(x2, cy);
        if (on) {
          g.setLineDash([]);
          g.lineWidth = 9;
          g.strokeStyle = s.color;
        } else {
          g.setLineDash([7, 7]);
          g.lineWidth = 3;
          g.strokeStyle = LINE;
        }
        g.stroke();
      });
      g.setLineDash([]);
      // 점: 양옆 구간 중 하나라도 이었으면 채움
      xs.forEach(function (x, k) {
        const on = p.lit[k] || p.lit[(k + 7) % 8];
        g.beginPath();
        g.arc(x, cy, nodeR, 0, Math.PI * 2);
        g.fillStyle = on ? s.color : PAPER;
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = on ? s.color : LINE;
        g.stroke();
        g.fillStyle = on ? '#fff' : MUTED;
        font(700, 24);
        g.textAlign = 'center';
        g.fillText(String(k + 1), x, cy + 1);
        g.textAlign = 'left';
      });
      g.fillStyle = p.lit[7] ? s.color : MUTED;
      font(700, 26);
      g.fillText('↺1', endX - nodeR + 6, cy);
    });

    // 이번 판에 이은 개념
    g.textBaseline = 'alphabetic';
    y = 1030;
    g.fillStyle = INK;
    font(700, 36);
    g.fillText('이번 판에 이은 개념', M, y);
    y += 58;
    if (r.unique.length === 0) {
      g.fillStyle = MUTED;
      font(400, 30, TEXT);
      g.fillText('이번 판에는 개념 연결이 없었어요.', M, y);
    } else {
      const maxRows = 3;
      const colW = (W - M * 2) / 2;
      const shown = r.unique.slice(0, maxRows * 2);
      shown.forEach(function (l, k) {
        const x = M + (k % 2) * colW;
        const ly = y + Math.floor(k / 2) * 50;
        g.fillStyle = SUIT[l.from.suit].color;
        font(700, 28);
        g.fillText(SUIT[l.from.suit].symbol + '︎', x, ly);
        g.fillStyle = INK;
        font(400, 28, TEXT);
        fitText(g, l.from.name + ' → ' + l.to.name, x + 36, ly, colW - 52);
      });
      if (r.unique.length > shown.length) {
        g.fillStyle = MUTED;
        font(400, 26, TEXT);
        g.fillText('그리고 ' + (r.unique.length - shown.length) + '개 더', M, y + maxRows * 50);
      }
    }

    // 아랫줄: 날짜
    const d = new Date();
    g.fillStyle = MUTED;
    font(400, 24, TEXT);
    g.fillText(d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.', M, H - 44);
    return c;
  }

  // 칸보다 길면 끝을 …로 줄임
  function fitText(g, text, x, y, maxW) {
    if (g.measureText(text).width <= maxW) { g.fillText(text, x, y); return; }
    let t = text;
    while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    g.fillText(t + '…', x, y);
  }

  function roundRect(g, x, y, w, hh, rad) {
    g.beginPath();
    g.moveTo(x + rad, y);
    g.arcTo(x + w, y, x + w, y + hh, rad);
    g.arcTo(x + w, y + hh, x, y + hh, rad);
    g.arcTo(x, y + hh, x, y, rad);
    g.arcTo(x, y, x + w, y, rad);
    g.closePath();
  }

  // 하던 판이 있을 때 새 게임 확인 (버튼에 할 일을 적어 헷갈리지 않게)
  function confirmNewGame() {
    const btns = h('div', 'modal-buttons');
    btns.append(button('이어서 하기', closeModal, true), button('새 게임 시작', newGame));
    openModal([
      h('h2', '', '새 게임을 시작할까요?'),
      h('p', '', '지금 하던 판은 사라지고, 점수도 처음부터 다시 시작해요.'),
      btns
    ], { closable: true });
  }

  function showHelp() {
    const ul = h('ul', 'help-list');
    [
      '바닥 카드보다 숫자가 1 크거나 1 작은 카드를 누르면 바닥으로 가요. 무늬는 달라도 돼요.',
      '8과 1도 이어져요. 8 위에 1, 1 위에 8을 낼 수 있어요.',
      '낼 카드가 없으면 뽑기 더미를 눌러요. 이때 콤보가 끊겨요.',
      '같은 무늬 카드를 순서대로 내면 개념 연결이에요. 30점을 더 받고, 두 개념이 어떻게 이어지는지 알려 줘요.',
      '카드를 길게 누르면 개념 설명이 나와요. 마우스는 카드 위에 올려 두면 돼요.',
      '와일드(한 판에 2번): 바닥에 놓으면 다음에 아무 카드나 낼 수 있어요.',
      '되돌리기(한 판에 1번): 바로 전에 한 것을 취소해요.',
      '배치판의 카드 28장을 모두 치우면 클리어예요.',
      '콤보가 이어질수록 소리가 도, 레, 미… 한 음씩 올라가요. 윗줄의 음표·스피커 버튼으로 배경음악과 효과음을 켜고 끌 수 있어요.',
      '판이 끝나면 결과 화면에서 점수 글이나 결과 그림을 복사하거나 저장해서 패들렛에 올릴 수 있어요.'
    ].forEach(function (t) { ul.append(h('li', '', t)); });

    const score = h('p', 'bonus-line', '점수: 카드 1장마다 10 × 콤보 · 개념 연결 +30 · 맨 윗줄 카드 +50 · 클리어 +300 (남은 뽑기 카드 1장마다 +20)');
    const btns = h('div', 'modal-buttons');
    btns.append(button('알겠어요', closeModal));
    openModal([h('h2', '', '놀이 방법'), ul, score, btns], { closable: true });
  }

  // ===== 화면 크기 =====
  // 카드 폭이 64px보다 작으면 그림·이름을 숨기고 숫자+무늬만 크게
  function updateSize() {
    const w = el.probe.getBoundingClientRect().width;
    document.body.classList.toggle('small-cards', w < 64);
  }

  // ===== 시작 화면 =====
  // 단원마다 1번 카드를 부채꼴로 펼쳐 보여 줌 (눌러도 아무 일 없음)
  function showStart() {
    el.startSet.textContent = META.set;
    const fan = [];
    const rots = [-14, -5, 5, 14];
    const lifts = [0.1, 0, 0, 0.1];
    DATA.suits.forEach(function (s, k) {
      const d = DATA.cards.find(function (c) { return c.suit === s.id && c.rank === 1; });
      if (!d) return;
      const c = makeFace({ uid: d.id + '#start', data: d });
      c.removeAttribute('aria-label');
      c.style.setProperty('--rot', (rots[k] || 0) + 'deg');
      c.style.setProperty('--lift', String(lifts[k] || 0));
      fan.push(c);
    });
    el.startFan.replaceChildren.apply(el.startFan, fan);
    if (best > 0) {
      el.startBest.textContent = '최고 점수 ' + best.toLocaleString('ko-KR');
      el.startBest.hidden = false;
    }
    el.start.hidden = false;
    el.app.inert = true;
    el.startBtn.focus({ preventScroll: true });
  }

  function hideStart() {
    el.start.hidden = true;
    SOUND.startMusic();
    el.app.inert = false;
    el.stock.focus({ preventScroll: true });
  }

  // 소리 켜기·끄기 버튼 (저장하지 않음: 새로 열면 다시 켜진 상태)
  function syncSoundButtons() {
    el.musicBtn.setAttribute('aria-pressed', String(SOUND.musicOn));
    el.sfxBtn.setAttribute('aria-pressed', String(SOUND.sfxOn));
    el.musicBtn.title = SOUND.musicOn ? '배경음악 끄기' : '배경음악 켜기';
    el.sfxBtn.title = SOUND.sfxOn ? '효과음 끄기' : '효과음 켜기';
  }

  // ===== 시작 =====
  function init() {
    document.title = FULL_TITLE;
    el.title.textContent = FULL_TITLE;

    el.stock.addEventListener('click', drawStock);
    el.wildBtn.addEventListener('click', useWild);
    el.undoBtn.addEventListener('click', undo);
    el.helpBtn.addEventListener('click', showHelp);
    el.musicBtn.addEventListener('click', function () { SOUND.setMusic(!SOUND.musicOn); syncSoundButtons(); });
    el.sfxBtn.addEventListener('click', function () { SOUND.setSfx(!SOUND.sfxOn); syncSoundButtons(); });
    if (!window.SOUND) { el.musicBtn.hidden = true; el.sfxBtn.hidden = true; }
    syncSoundButtons();
    // 처음 누를 때 오디오를 깨움 (브라우저는 사용자가 누르기 전에는 소리를 못 내게 함)
    document.addEventListener('pointerdown', SOUND.unlock, true);
    document.addEventListener('keydown', SOUND.unlock, true);
    el.startBtn.addEventListener('click', hideStart);
    el.startHelpBtn.addEventListener('click', showHelp);
    el.newBtn.addEventListener('click', function () {
      if (!state.over && state.moves > 0) { confirmNewGame(); return; }
      newGame();
    });
    // 결과·도움말 창은 Esc로 닫기 (막힘 창은 반드시 하나를 고르게 함)
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el.modal.hidden && modalClosable) closeModal();
    });

    // 다른 곳을 누르면 말풍선 닫기
    document.addEventListener('pointerdown', hideTip, true);
    window.addEventListener('scroll', hideTip, true);
    window.addEventListener('resize', function () { hideTip(); updateSize(); });

    preloadImages();
    updateSize();
    newGame();
    showStart();
  }

  // 검사용으로 몇 가지 함수만 열어 둠 (게임 진행에는 쓰지 않음)
  window.__solitaire = {
    get state() { return state; },
    ranksConnect: ranksConnect,
    isLink: isLink,
    orderPair: orderPair,
    get LAYOUT() { return LAYOUT; },
    SHAPES: SHAPES,
    buildLayout: buildLayout
  };

  init();
})();
