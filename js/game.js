// 재인브영 게임 로직
(() => {
  // ?fast 를 주소 뒤에 붙이면 영업시간 30초 (테스트용)
  const FAST = new URLSearchParams(location.search).has('fast');
  const SHOP_SECONDS = FAST ? 30 : 300;
  const MAX_ANGRY = 5;
  const BAD_DAY_ANGRY = 3;
  const DINNER_GOAL = 70;

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const rand = (n) => Math.floor(Math.random() * n);
  const pick = (arr) => arr[rand(arr.length)];
  const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const weighted = (items) => {
    let r = Math.random() * items.reduce((s, i) => s + i.weight, 0);
    for (const it of items) { if ((r -= it.weight) < 0) return it; }
    return items[items.length - 1];
  };

  const state = {
    name: '',
    gender: 'f',
    helped: 0, angry: 0,
    timeLeft: SHOP_SECONDS,
    shelfItems: [],
    customer: null,
    timers: [],
    mood: 0, coworker: null, lines: [], lineIdx: 0, busy: false,
  };

  function later(fn, ms) { const t = setTimeout(fn, ms); state.timers.push(t); return t; }
  function clearTimers() { state.timers.forEach(clearTimeout); state.timers.forEach(clearInterval); state.timers = []; }

  function show(id) {
    $$('.screen').forEach((s) => s.classList.remove('active'));
    $(id).classList.add('active');
  }
  function setNames() { $$('.pname').forEach((el) => { el.textContent = state.name; }); }

  // ---------- 0. 이름 입력 ----------
  $$('.g-btn').forEach((b) => b.addEventListener('click', () => {
    $$('.g-btn').forEach((x) => x.classList.toggle('active', x === b));
    state.gender = b.dataset.g;
  }));
  $('#btn-start').addEventListener('click', startOpening);
  $('#name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') startOpening(); });

  function startOpening() {
    const name = $('#name-input').value.trim();
    if (!name) { $('#name-input').focus(); $('#name-input').classList.add('shake'); later(() => $('#name-input').classList.remove('shake'), 500); return; }
    state.name = name;
    setNames();
    $('#staff-img').src = `assets/staff/cut/staff_${state.gender}.png`;
    sfx.init();
    show('#scr-opening');
    playOpening();
  }

  // ---------- 효과음 (WebAudio로 직접 만든 소리) ----------
  const sfx = {
    ctx: null,
    init() { try { this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)(); this.ctx.resume(); } catch (e) { this.ctx = null; } Music.init(); },
    noise(dur, freq, vol, when = 0) {
      if (!this.ctx || Music.muted) return;
      const c = this.ctx, t = c.currentTime + when;
      const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
      const g = c.createGain(); g.gain.value = vol;
      src.connect(f).connect(g).connect(c.destination); src.start(t);
    },
    tone(freq, dur, vol, when = 0, type = 'sine') {
      if (!this.ctx || Music.muted) return;
      const c = this.ctx, t = c.currentTime + when;
      const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + dur);
      const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur);
    },
    step() { this.noise(0.08, 900, 0.25); },
    knock() { this.tone(180, 0.12, 0.5); this.noise(0.06, 1500, 0.3); },
    thud() { this.tone(110, 0.45, 0.9); this.noise(0.25, 600, 0.8); },
    drone(sec) { this.tone(110, sec, 0.06, 0, 'triangle'); this.tone(165, sec, 0.03, 0, 'triangle'); },
  };

  // ---------- 오프닝 ----------
  // 오프닝 그림 미리 불러오기 (장면이 바뀔 때 깜빡이지 않게)
  ['s1_hq_sign', 's2_hall_sign', 's3_interview', 's3b_read', 's3c_lift', 's3d_stamp', 's4_pass_bg'].forEach((n) => { new Image().src = `assets/opening/${n}.jpg`; });
  ['f1', 'f2', 'm1', 'm2'].forEach((n) => { new Image().src = `assets/staff/walk_${n}.png`; });
  function opScene(n) {
    $$('.op-scene').forEach((s) => s.classList.remove('on'));
    if (!n) return;
    const el = $('#op-' + n);
    void el.offsetWidth; // 애니메이션을 처음부터 다시 틀기
    el.classList.add('on');
  }
  function sub(text) {
    const el = $('#op-sub');
    el.textContent = text ? fill(text) : '';
    el.classList.toggle('on', !!text);
  }
  function op3(frame) { $('#op3-img').src = `assets/opening/${frame}.jpg`; }

  function playOpening() {
    Music.play(null);
    $('#scr-opening').classList.remove('shake', 'end');
    $('.op-stamp').classList.remove('hit');
    $('.paper-close').classList.remove('on');
    op3('s3_interview');
    sub('');
    // 1. 본사 건물로 걸어가기 (0 ~ 3.6초)
    opScene(1);
    sfx.drone(13);
    let f = 1;
    const walker = $('#walker');
    walker.src = `assets/staff/walk_${state.gender}1.png`;
    const walk = setInterval(() => { f = 3 - f; walker.src = `assets/staff/walk_${state.gender}${f}.png`; sfx.step(); }, 300);
    state.timers.push(walk);
    later(() => clearInterval(walk), 3500);
    // 2. 면접실 복도 (3.6 ~ 6.8초)
    later(() => { opScene(2); sub('면접실 앞. 심장이 두근두근...'); }, 3600);
    later(() => sfx.knock(), 5600);
    later(() => sfx.knock(), 5900);
    later(() => sub(''), 6300);
    // 3. 면접실 (6.8 ~ 13초)
    later(() => { opScene(3); sub('사장님: ......'); }, 6800);
    later(() => { op3('s3b_read'); sub('사장님: {name} 씨... 지원서는 잘 봤습니다.'); }, 8200);
    later(() => { op3('s3c_lift'); sub('사장님: 음... 좋습니다.'); }, 10200);
    later(() => { op3('s3d_stamp'); sub(''); sfx.thud(); $('#scr-opening').classList.add('shake'); }, 11400);
    // 지원서 클로즈업 → 합격 도장 쾅
    later(() => { $('#scr-opening').classList.remove('shake'); $('.paper-close').classList.add('on'); }, 12300);
    later(() => { $('.op-stamp').classList.add('hit'); sfx.thud(); $('#scr-opening').classList.add('shake'); }, 13200);
    // 4. 합격 메시지
    later(() => { $('#scr-opening').classList.add('end'); opScene(4); }, 15200);
  }
  $('#btn-skip').addEventListener('click', () => { clearTimers(); sub(''); $('#scr-opening').classList.add('end'); opScene(4); });
  $('#btn-work').addEventListener('click', startShop);

  // ---------- 1장. 가게 ----------
  // 매대 6개: 앞의 3개는 상품 매대, 뒤의 3개는 준비 중 (나중에 채울 자리)
  const SOON_STANDS = ['soon1', 'soon2', 'soon3'];
  function buildShelf() {
    const items = [];
    for (const p of PRODUCTS) {
      const count = 2 + rand(2); // 2~3개 브랜드
      for (const b of shuffle(BRANDS).slice(0, count)) items.push({ product: p, brand: b });
    }
    state.shelfItems = items;
    state.catButtons = {};

    // 카테고리별 상품 버튼 (팝업에서 보여 줌, 한 판 동안 순서 고정)
    for (const cat of CATEGORIES) {
      state.catButtons[cat.id] = shuffle(items.filter((i) => i.product.cat === cat.id)).map((it) => {
        const btn = document.createElement('button');
        btn.className = 'item';
        btn.innerHTML = `<img class="prod-img" alt=""><div class="bottle shape-${it.product.id}" hidden><span class="animal"></span></div><div class="brand"></div><div class="pname-sm"></div>`;
        const bottle = btn.querySelector('.bottle');
        bottle.style.background = it.brand.color;
        if (it.brand.dark) bottle.classList.add('dark');
        btn.querySelector('.animal').textContent = it.product.animal;
        const img = btn.querySelector('.prod-img');
        img.onerror = () => { img.remove(); bottle.hidden = false; };
        img.src = `assets/products/${it.product.id}_${String(BRANDS.indexOf(it.brand) + 1).padStart(2, '0')}.png`;
        img.alt = `${it.brand.name} ${it.product.name}`;
        btn.querySelector('.brand').textContent = it.brand.name;
        btn.querySelector('.pname-sm').textContent = it.product.name;
        btn.addEventListener('click', () => chooseItem(it, btn));
        it.el = btn;
        return btn;
      });
    }

    const stands = $('#stands');
    stands.innerHTML = '';
    const list = [...CATEGORIES.map((c) => ({ ...c, soon: false })), ...SOON_STANDS.map((img) => ({ id: img, name: '준비 중', img, soon: true }))];
    for (const st of list) {
      const btn = document.createElement('button');
      btn.className = 'stand' + (st.soon ? ' soon' : '');
      btn.innerHTML = `<span class="stand-pic"><img alt="" src="assets/stands/${st.img}.png"></span><span class="stand-name"></span>`;
      btn.querySelector('img').onerror = function () { this.remove(); };
      btn.querySelector('.stand-name').textContent = st.name;
      btn.addEventListener('click', () => {
        if (st.soon) { staffSay('그 매대는 아직 준비 중이에요!'); btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake'); return; }
        openStand(st);
      });
      stands.appendChild(btn);
    }
  }

  function openStand(cat) {
    $('#pop-title').textContent = cat.name + ' 매대';
    $('#pop-req').textContent = state.customer && !state.customer.done ? $('#cust-bubble').textContent : '아직 손님이 없어요. 천천히 둘러보세요.';
    $('#pop-grid').replaceChildren(...state.catButtons[cat.id]);
    $('#pop-grid').scrollTop = 0;
    $('#stand-pop').classList.add('on');
  }
  function closeStand() { $('#stand-pop').classList.remove('on'); }
  $('#stand-pop').addEventListener('click', (e) => { if (e.target.id === 'stand-pop') closeStand(); });
  $('#pop-close').addEventListener('click', closeStand);

  // 손님 말: 말풍선과 팝업 위쪽 요청 칸을 같이 바꾼다
  function custSay(text) {
    $('#cust-bubble').textContent = text;
    $('#pop-req').textContent = text;
  }

  function startShop() {
    clearTimers();
    Music.play('shop');
    state.helped = 0; state.angry = 0; state.timeLeft = SHOP_SECONDS; state.customer = null;
    updateTopbar();
    buildShelf();
    $('#customer').className = 'customer hidden';
    $('#cust-bubble').classList.add('off');
    closeStand();
    show('#scr-shop');
    $('#shop-intro').classList.add('on');
  }

  $('#btn-shop-go').addEventListener('click', () => {
    $('#shop-intro').classList.remove('on');
    const tick = setInterval(() => {
      state.timeLeft--;
      updateTopbar();
      if (state.timeLeft <= 0) endShop();
    }, 1000);
    state.timers.push(tick);
    // 손님 없을 때 직원이 반복하는 말
    const talk = setInterval(() => { if (!state.customer) staffSay('필요한 거 있으시면 말씀해주세요~'); }, 3500);
    state.timers.push(talk);
    staffSay('필요한 거 있으시면 말씀해주세요~');
    later(spawnCustomer, 1500);
  });

  function updateTopbar() {
    const t = Math.max(0, state.timeLeft);
    $('#timer').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    $('#timer').parentElement.classList.toggle('hurry', t <= 30);
    $('#helped').textContent = state.helped;
    $('#angry').textContent = state.angry;
  }

  function staffSay(text) {
    const b = $('#staff-bubble');
    b.textContent = text;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  }

  // 그림이 준비된 손님 목록 (처음 한 번 확인)
  let readyLooks = [];
  CUSTOMER_LOOKS.forEach((look) => {
    const img = new Image();
    img.onload = () => readyLooks.push(look);
    img.src = `assets/customers/cut/${look.id}.png`;
  });
  let lastLook = null;

  function makeFace() {
    const pool = readyLooks.filter((l) => l !== lastLook);
    if (pool.length) {
      const look = pick(pool);
      lastLook = look;
      return { img: `assets/customers/cut/${look.id}.png`, label: look.label };
    }
    // 그림이 없을 때: 이모지 얼굴
    const gender = Math.random() < 0.5 ? 'f' : 'm';
    const r = Math.random();
    const ageGroup = r < 0.2 ? 'teen' : r < 0.82 ? 'adult' : 'old';
    const f = pick(FACES[gender][ageGroup]);
    return {
      emoji: f.base + pick(SKIN_TONES) + f.rest,
      acc: pick(ACCESSORIES),
      label: `${pick(AGE_LABELS[ageGroup])} ${gender === 'f' ? '여자' : '남자'} 손님`,
    };
  }

  function makeRequest(type) {
    const target = pick(state.shelfItems);
    const p = target.product;
    const sameType = state.shelfItems.filter((i) => i.product.id === p.id);
    const r = Math.random();
    let brandRule = 'any'; let brandText = '브랜드는 아무거나 괜찮아요.';
    if (r < 0.5) {
      brandRule = 'name';
      brandText = pick([`${target.brand.name} 거로요.`, `${target.brand.name}에서 나온 거요.`, `브랜드는 ${target.brand.name}이요.`]);
    } else if (r < 0.75 && sameType.filter((i) => i.brand.colorName === target.brand.colorName).length === 1) {
      brandRule = 'name';
      brandText = pick([`${target.brand.colorName} 통에 들어 있는 거요.`, `${target.brand.colorName}으로 된 거요.`]);
    }
    const hello = pick(type.hello);
    const tail = type.id === 'mean' ? ' 빨리요.' : '';
    const desc = pick(p.descs);
    const end = /[?!.~]$/.test(desc) ? ' ' : '. ';
    return { product: p, brand: target.brand, brandRule, text: `${hello}${desc}${end}${brandText}${tail}` };
  }

  function spawnCustomer() {
    if (state.timeLeft <= 0) return;
    const type = weighted(CUSTOMER_TYPES);
    const face = makeFace();
    const req = makeRequest(type);
    state.customer = { type, face, req, hearts: type.hearts, done: false };

    $('#cust-face').innerHTML = '';
    if (face.img) {
      const im = document.createElement('img'); im.className = 'cust-img'; im.src = face.img; im.alt = face.label;
      $('#cust-face').append(im);
    } else {
      const fs = document.createElement('span'); fs.textContent = face.emoji;
      const ac = document.createElement('span'); ac.className = 'acc'; ac.textContent = face.acc;
      $('#cust-face').append(fs, ac);
    }
    $('#cust-tag').textContent = `${type.mark} ${face.label}`;
    $('#cust-tag').className = 'cust-tag tag-' + type.id;
    renderHearts();
    $('#customer').className = 'customer enter';
    $('#cust-bubble').classList.remove('off');
    custSay(req.text);
    staffSay('네! 찾아 드릴게요!');
  }

  function renderHearts() {
    const c = state.customer;
    $('#cust-hearts').textContent = '❤️'.repeat(c.hearts) + '🤍'.repeat(c.type.hearts - c.hearts);
  }

  function chooseItem(it, btn) {
    const c = state.customer;
    if (!c || c.done || state.timeLeft <= 0) return;
    const rightType = it.product.id === c.req.product.id;
    const rightBrand = c.req.brandRule === 'any' || it.brand.name === c.req.brand.name;

    if (rightType && rightBrand) {
      c.done = true;
      btn.classList.add('flash-good');
      later(() => btn.classList.remove('flash-good'), 600);
      custSay(pick(c.type.thanks));
      later(closeStand, 650);
      state.helped++;
      updateTopbar();
      customerLeave(false);
      return;
    }

    btn.classList.add('flash-bad');
    later(() => btn.classList.remove('flash-bad'), 600);
    c.hearts--;
    renderHearts();
    $('#customer').classList.remove('shake'); void $('#customer').offsetWidth; $('#customer').classList.add('shake');

    if (c.hearts <= 0) {
      c.done = true;
      custSay('😡 ' + pick(c.type.leave));
      later(closeStand, 900);
      state.angry++;
      updateTopbar();
      if (state.angry >= MAX_ANGRY) { later(gameOver, 1500); return; }
      customerLeave(true);
      return;
    }

    const why = !rightType ? `이건 ${it.product.name}잖아요!` : '브랜드가 달라요!';
    custSay(`${why} ${pick(c.type.wrong)}`);
    // 잠시 뒤 손님이 원하는 걸 다시 말해 줌
    const myCustomer = c;
    later(() => {
      if (state.customer === myCustomer && !myCustomer.done) custSay('(다시) ' + myCustomer.req.text);
    }, 2200);
  }

  function customerLeave(angry) {
    later(() => {
      $('#customer').className = 'customer leave' + (angry ? ' angry' : '');
      later(() => {
        $('#customer').className = 'customer hidden';
        $('#cust-bubble').classList.add('off');
        state.customer = null;
        staffSay(angry ? '(휴... 다음엔 잘해야지)' : '필요한 거 있으시면 말씀해주세요~');
        later(spawnCustomer, 1500 + rand(2500));
      }, 700);
    }, 1400);
  }

  function gameOver() {
    clearTimers();
    closeStand();
    showEnd('😡', '게임 오버', `화난 손님이 ${MAX_ANGRY}명이나 나갔어요...\n사장님이 ${state.name}님을 부르십니다.\n\n도와준 손님: ${state.helped}명`);
  }

  function endShop() {
    clearTimers();
    closeStand();
    Music.play(null);
    $('#rp-helped').textContent = state.helped;
    $('#rp-angry').textContent = state.angry;
    const bad = state.angry >= BAD_DAY_ANGRY;
    $('#rp-result').textContent = bad ? '실적 안 좋은 날' : '실적 좋은 날';
    $('#rp-result').className = 'rp-result ' + (bad ? 'bad' : 'good');
    show('#scr-report');
  }

  // ---------- 퇴근 룰렛 ----------
  let dinnerChance = 0.4;
  $('#btn-roulette').addEventListener('click', () => {
    const bad = state.angry >= BAD_DAY_ANGRY;
    dinnerChance = bad ? 0.7 : 0.4;
    $('#rl-info').textContent = bad
      ? '실적이 안 좋은 날이라 회식에 걸릴 확률이 높아요! (70%)'
      : '실적이 좋아서 회식 확률이 낮아요. (40%)';
    const homeDeg = (1 - dinnerChance) * 360;
    const wheel = $('#wheel');
    wheel.style.transition = 'none';
    wheel.style.transform = 'rotate(0deg)';
    wheel.style.background = `conic-gradient(#c8d5c1 0deg ${homeDeg}deg, #ebd0b5 ${homeDeg}deg 360deg)`;
    placeLabel('#wl-home', homeDeg / 2);
    placeLabel('#wl-dinner', homeDeg + (360 - homeDeg) / 2);
    $('#rl-result').textContent = '';
    $('#btn-spin').disabled = false;
    $('#btn-spin').textContent = '돌리기';
    show('#scr-roulette');
  });

  function placeLabel(sel, deg) {
    const rad = (deg - 90) * Math.PI / 180;
    const el = $(sel);
    el.style.left = `${50 + Math.cos(rad) * 30}%`;
    el.style.top = `${50 + Math.sin(rad) * 30}%`;
  }

  $('#btn-spin').addEventListener('click', () => {
    $('#btn-spin').disabled = true;
    const toDinner = Math.random() < dinnerChance;
    const homeDeg = (1 - dinnerChance) * 360;
    // 멈출 위치: 그 칸 안쪽 랜덤 각도 (가장자리는 피함)
    const [a, b] = toDinner ? [homeDeg, 360] : [0, homeDeg];
    const stopAt = a + 8 + Math.random() * (b - a - 16);
    const total = 360 * 5 + (360 - stopAt);
    const wheel = $('#wheel');
    void wheel.offsetWidth;
    wheel.style.transition = 'transform 4s cubic-bezier(.17,.67,.2,1)';
    wheel.style.transform = `rotate(${total}deg)`;
    later(() => {
      if (toDinner) {
        $('#rl-result').textContent = '🍖 회식 당첨!!';
        later(startDinner, 1600);
      } else {
        $('#rl-result').textContent = '🏠 집에 간다!';
        later(() => showEnd('🏠', '퇴근 성공!', `오늘은 바로 집에 왔어요.\n${state.name}님, 오늘 하루 수고했어요!\n\n도와준 손님: ${state.helped}명 · 화난 손님: ${state.angry}명`), 1600);
      }
    }, 4200);
  });

  // ---------- 2장. 회식 ----------
  function startDinner() {
    clearTimers();
    Music.play('dinner');
    const bad = state.angry >= BAD_DAY_ANGRY;
    state.mood = bad ? 15 : 30;
    state.coworker = pick(COWORKERS);
    state.lines = shuffle(DINNER_LINES);
    // 첫 대사는 항상 "오늘 손님들 불만이..." 로 시작
    const first = state.lines.findIndex((l) => l.text.includes('불만'));
    state.lines.unshift(state.lines.splice(first, 1)[0]);
    state.lineIdx = 0;
    state.busy = false;
    // 그림이 있으면 그림, 없으면 이모지
    state.coworker.hasImg = false;
    const test = new Image();
    test.onload = () => { state.coworker.hasImg = true; updateMood(0); };
    test.src = `assets/coworkers/cut/${state.coworker.img}_annoyed.png`;
    $('#cw-face').textContent = state.coworker.face;
    $('#cw-name').textContent = state.coworker.name;
    updateMood(0);
    show('#scr-dinner');
    nextLine();
  }

  function fill(text) { return text.replaceAll('{name}', state.name); }

  function nextLine() {
    const line = state.lines[state.lineIdx % state.lines.length];
    $('#cw-bubble').textContent = fill(line.text);
    $('#hint').textContent = '💡 힌트: ' + line.hint;
    $('#answer').value = '';
    $('#answer').disabled = false;
    $('#btn-answer').disabled = false;
    $('#answer').focus();
    state.busy = false;
  }

  function normalize(s) { return s.replace(/[\s.,!?~…·'"]/g, ''); }

  function scoreAnswer(answer, line) {
    const t = normalize(answer);
    const has = (w) => t.includes(w.replace(/\s/g, ''));
    const good = new Set();
    for (const w of [...line.keys, ...GOOD_WORDS]) if (has(w)) good.add(w.replace(/\s/g, ''));
    const bad = BAD_WORDS.filter(has);
    let delta = 0;
    // 이 대사에 딱 맞는 단어는 더 높은 점수
    const special = line.keys.filter(has).length;
    // 힌트에 맞는 대답을 해야 크게 오름. 아무 데나 쓰는 좋은 말만 있으면 최대 +15
    delta += special > 0 ? Math.min(30, good.size * 8 + special * 8) : Math.min(15, good.size * 6);
    delta -= bad.length * 15;
    if (good.size > 0 && /(요|니다|세요)$/.test(t)) delta += 3; // 존댓말 보너스
    if (good.size === 0 && bad.length === 0) delta = -5;
    if (t.length < 3) delta = Math.min(delta, -5);
    let kind = 'none';
    if (bad.length > 0 && delta < 0) kind = 'bad';
    else if (delta >= 20) kind = 'great';
    else if (delta > 0) kind = 'ok';
    return { delta, kind };
  }

  function updateMood(delta) {
    state.mood = Math.max(0, Math.min(100, state.mood + delta));
    $('#mood-num').textContent = state.mood;
    $('#mood-fill').style.width = state.mood + '%';
    $('#mood-fill').classList.toggle('high', state.mood >= DINNER_GOAL);
    if (delta) {
      const d = $('#mood-delta');
      d.textContent = (delta > 0 ? '+' : '') + delta;
      d.className = 'mood-delta show ' + (delta > 0 ? 'up' : 'down');
      later(() => { d.className = 'mood-delta'; }, 1200);
    }
    // 기분에 따라 표정 바꾸기
    const cw = state.coworker;
    if (cw && cw.hasImg) {
      const src = `assets/coworkers/cut/${cw.img}_${state.mood >= DINNER_GOAL ? 'smile' : 'annoyed'}.png`;
      let im = $('#cw-face img');
      if (!im) { $('#cw-face').textContent = ''; im = document.createElement('img'); im.className = 'cw-img'; $('#cw-face').append(im); }
      if (!im.src.endsWith(src)) im.src = src;
      im.alt = cw.name;
    } else {
      const face = state.mood >= DINNER_GOAL ? '😊' : state.mood >= 45 ? '😐' : cw ? cw.face : '😒';
      $('#cw-face').textContent = face;
    }
  }

  function submitAnswer() {
    if (state.busy) return;
    const answer = $('#answer').value.trim();
    if (!answer) { $('#answer').focus(); return; }
    state.busy = true;
    $('#answer').disabled = true;
    $('#btn-answer').disabled = true;

    const line = state.lines[state.lineIdx % state.lines.length];
    const { delta, kind } = scoreAnswer(answer, line);
    updateMood(delta);
    let reaction = pick(DINNER_REACTIONS[kind]);
    if (state.mood === 0) reaction = pick(DINNER_REACTIONS.zero);
    const habits = COWORKER_HABITS[state.coworker.name];
    if (habits && Math.random() < 0.4) reaction = `${pick(habits)} ${reaction}`;
    $('#cw-bubble').textContent = reaction;

    if (state.mood >= DINNER_GOAL) {
      later(() => {
        $('#cw-bubble').textContent = fill('흠... {name}님 생각보다 괜찮네요. 오늘은 이만 들어가 보세요.');
        later(() => showEnd('🎉', '회식 탈출 성공!', `${state.coworker.name}의 기분을 ${state.mood}%까지 올렸어요!\n${state.name}님은 말을 정말 잘하네요.\n\n오늘의 도와준 손님: ${state.helped}명`), 2600);
      }, 1600);
      return;
    }
    state.lineIdx++;
    later(nextLine, 2000);
  }
  $('#btn-answer').addEventListener('click', submitAnswer);
  $('#answer').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) submitAnswer(); });

  // ---------- 엔딩 ----------
  function showEnd(emoji, title, text) {
    clearTimers();
    Music.play(null);
    $('#end-emoji').textContent = emoji;
    $('#end-title').textContent = title;
    $('#end-text').textContent = text;
    show('#scr-end');
  }
  $('#btn-again').addEventListener('click', () => {
    clearTimers();
    show('#scr-title');
    $('#name-input').value = state.name;
  });

  // 테스트용 바로가기: ?dinner 를 붙이면 회식부터
  const qs = new URLSearchParams(location.search);
  if (qs.has('dinner')) { state.name = '테스트'; setNames(); startDinner(); }
})();
