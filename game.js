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

  // ===== 배치판 좌표와 덮는 카드 목록 =====
  // x: 가로 칸 위치(맨 아랫줄 왼쪽 끝 = 0), row: 줄(0 = 꼭대기)
  // cover: 이 카드를 덮고 있는 아랫줄 카드 2장의 번호
  const LAYOUT = buildLayout();

  function buildLayout() {
    const slots = [];
    // 0~2: 봉우리 꼭대기 3장
    for (let p = 0; p < 3; p++) {
      slots.push({ row: 0, x: 3 * p + 1.5, cover: [3 + 2 * p, 4 + 2 * p], peak: true });
    }
    // 3~8: 둘째 줄 6장 (봉우리마다 2장)
    for (let p = 0; p < 3; p++) {
      for (let j = 0; j < 2; j++) {
        slots.push({ row: 1, x: 3 * p + j + 1, cover: [9 + 3 * p + j, 10 + 3 * p + j] });
      }
    }
    // 9~17: 셋째 줄 9장
    for (let k = 0; k < 9; k++) {
      slots.push({ row: 2, x: k + 0.5, cover: [18 + k, 19 + k] });
    }
    // 18~27: 맨 아랫줄 10장 (처음부터 앞면)
    for (let i = 0; i < 10; i++) {
      slots.push({ row: 3, x: i, cover: [] });
    }
    return slots;
  }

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
    stockCount: $('stock-count'),
    waste: $('waste'),
    wildBtn: $('btn-wild'),
    wildCount: $('wild-count'),
    undoBtn: $('btn-undo'),
    undoCount: $('undo-count'),
    newBtn: $('btn-new'),
    helpBtn: $('btn-help'),
    toast: $('toast'),
    tip: $('tip'),
    modal: $('modal'),
    modalBox: $('modal-box'),
    probe: $('probe')
  };

  // ===== 상태 =====
  let state = null;       // 현재 판
  let undoSnap = null;    // 직전 한 수의 상태 스냅샷
  let best = loadBest();
  let prevFaceUp = null;  // 직전 그리기 때 앞면이던 칸 (뒤집기 애니메이션용)
  let toastTimer = null;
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
      over: false
    };
    DATA.suits.forEach(function (s) { state.linkBySuit[s.id] = 0; });
    undoSnap = null;
    prevFaceUp = null;
    hideToast();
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

    if (linked) {
      state.score += 30;
      const pair = orderPair(top, card);
      state.linkCount++;
      state.linkBySuit[card.data.suit]++;
      state.links.push({ from: pair[0].data, to: pair[1].data });
      showLinkToast(pair[0].data, pair[1].data);
    }

    render();
    flyToWaste(flyer);
    afterMove();
  }

  function drawStock() {
    if (state.over) return;
    if (state.stock.length === 0) { shake(el.stock); return; }
    undoSnap = takeSnapshot();
    state.waste.push(state.stock.pop());
    state.moves++;
    state.combo = 0; // 뽑기 더미를 쓰면 콤보가 끊김
    render();
    afterMove();
  }

  function useWild() {
    if (!canWild()) return;
    undoSnap = takeSnapshot();
    wildSerial++;
    state.waste.push({ uid: 'wild-' + wildSerial, wild: true });
    state.wildsLeft--;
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
    hideToast();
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
    setTimeout(function () { showResult(cleared, isNew); }, FLY_MS + 250);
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

    // 뽑기 더미
    if (state.stock.length > 0) {
      el.stock.replaceChildren(makeBack());
      el.stock.classList.remove('empty');
    } else {
      const mark = document.createElement('span');
      mark.className = 'empty-mark';
      mark.textContent = '비었어요';
      el.stock.replaceChildren(mark);
      el.stock.classList.add('empty');
    }
    el.stockCount.textContent = String(state.stock.length);
    el.stock.disabled = state.over;

    // 바닥 카드
    const top = topWaste();
    const topEl = top.wild ? makeWild() : makeFace(top);
    if (!top.wild) bindInfo(topEl, top.data);
    el.waste.replaceChildren(topEl);

    // 도움 버튼
    el.wildCount.textContent = String(state.wildsLeft);
    el.wildBtn.disabled = !canWild();
    el.undoCount.textContent = String(state.undoLeft);
    el.undoBtn.disabled = !canUndo();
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

  function makeWild() {
    const w = document.createElement('div');
    w.className = 'card wild';
    w.setAttribute('aria-label', '와일드 카드: 아무 카드나 낼 수 있어요');
    const star = document.createElement('span');
    star.className = 'star';
    star.textContent = '★';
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

  // ===== 개념 연결 토스트 =====
  function showLinkToast(from, to) {
    const s = SUIT[from.suit];
    const pair = document.createElement('span');
    pair.className = 'pair';
    pair.textContent = sym(from.suit) + ' ' + from.name + ' → ' + to.name;
    const bonus = document.createElement('span');
    bonus.className = 'bonus';
    bonus.textContent = '+30';
    el.toast.replaceChildren(pair, bonus, document.createTextNode(' | ' + from.next));
    el.toast.style.setProperty('--suit', s.color);
    el.toast.classList.add('show');

    // 글자 수에 비례한 표시 시간: 1.5초 + 글자당 0.07초, 3~8초
    const len = from.next.length + from.name.length + to.name.length;
    const ms = Math.max(3000, Math.min(8000, 1500 + len * 70));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, ms);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    el.toast.classList.remove('show');
  }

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
    el.app.inert = false;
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

  // 뽑기 더미가 비고 낼 카드가 없을 때
  function showStuck() {
    if (state.over || state.stock.length > 0 || hasMove()) return;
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
    const nodes = [];
    nodes.push(h('h2', '', cleared ? '클리어! 카드를 모두 치웠어요' : '이번 판은 여기까지예요'));

    const scoreLine = h('div', 'result-score', fmt(state.score));
    scoreLine.append(h('small', '', '최고 ' + fmt(best)));
    if (isNew) scoreLine.append(h('span', 'new-record', '새 기록!'));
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

    const btns = h('div', 'modal-buttons');
    btns.append(button('배치판 보기', closeModal, true), button('새 게임 시작', newGame));
    nodes.push(btns);
    openModal(nodes, { closable: true });
  }

  // 단원 하나의 개념 길: 1 ─ 2 ─ … ─ 8 ─↺ (8→1 되돌이 구간까지 8구간)
  // 이은 구간은 굵은 실선 + 양 끝 점 채움, 못 이은 구간은 가는 점선 (색만으로 구분하지 않음)
  function makeConceptPath(suit, seen) {
    const cards = DATA.cards
      .filter(function (c) { return c.suit === suit.id; })
      .sort(function (a, b) { return a.rank - b.rank; });
    const lit = [];   // lit[k]: k번째 카드 → 다음 카드 구간을 이었는지 (마지막은 8→1)
    for (let k = 0; k < cards.length; k++) {
      const next = cards[(k + 1) % cards.length];
      lit.push(seen.has(cards[k].id + '>' + next.id));
    }
    const litCount = lit.filter(Boolean).length;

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
    const ul = h('ul');
    [
      '바닥 카드보다 숫자가 1 크거나 1 작은 카드를 누르면 바닥으로 가요. 무늬는 달라도 돼요.',
      '8과 1도 이어져요. 8 위에 1, 1 위에 8을 낼 수 있어요.',
      '낼 카드가 없으면 뽑기 더미를 눌러요. 이때 콤보가 끊겨요.',
      '같은 무늬 카드를 순서대로 내면 개념 연결! 30점을 더 받고, 두 개념이 어떻게 이어지는지 알려 줘요.',
      '카드를 길게 누르면 개념 설명이 나와요. 마우스는 카드 위에 올려 두면 돼요.',
      '와일드(한 판에 2번): 바닥에 놓으면 다음에 아무 카드나 낼 수 있어요.',
      '되돌리기(한 판에 1번): 바로 전에 한 것을 취소해요.',
      '배치판의 카드 28장을 모두 치우면 클리어!'
    ].forEach(function (t) { ul.append(h('li', '', t)); });

    const score = h('p', 'bonus-line', '점수: 카드 1장마다 10 × 콤보 · 개념 연결 +30 · 봉우리 꼭대기 카드 +50 · 클리어 +300 (남은 뽑기 카드 1장마다 +20)');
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

  // ===== 시작 =====
  function init() {
    document.title = FULL_TITLE;
    el.title.textContent = FULL_TITLE;

    el.stock.addEventListener('click', drawStock);
    el.wildBtn.addEventListener('click', useWild);
    el.undoBtn.addEventListener('click', undo);
    el.helpBtn.addEventListener('click', showHelp);
    el.newBtn.addEventListener('click', function () {
      if (!state.over && state.moves > 0) { confirmNewGame(); return; }
      newGame();
    });
    el.toast.addEventListener('click', hideToast);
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
  }

  // 검사용으로 몇 가지 함수만 열어 둠 (게임 진행에는 쓰지 않음)
  window.__solitaire = {
    get state() { return state; },
    ranksConnect: ranksConnect,
    isLink: isLink,
    orderPair: orderPair,
    LAYOUT: LAYOUT
  };

  init();
})();
