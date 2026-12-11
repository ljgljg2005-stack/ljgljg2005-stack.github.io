/* ============================================================
   OrderCut · 영상오더컷 (v1.0.3)
   · 화면에는 '화면 구성' 선택만 제시합니다(배열·음성 선택 없음).
   · 영상 목적 + 원본 재료 구도(raw_shot_meta)에 맞는 화면 구성 3가지를
     'A안 · B안 · C안'으로 보여 주고, 표시 순서는 그릴 때마다 Fisher–Yates로
     섞습니다(위치 편향 방지). 내부 추천 순위(engine_rank)는 상태·요청 데이터에 보존합니다.
   · 각 카드에는 실제 9:16 비율의 화면 미리보기(첫 1.5초 시각 훅 + 화면 레이아웃 +
     자막 동선)를 그려 주고, 제작자 이익 기준의 추천 이유를 붙입니다.
   · 컷 길이·자막 크기·안전영역·컷 사이 움직임은 사용자가 고르지 않습니다.
     목적·화면 구성에 맞춰 AI가 자동으로 정합니다(카드에 1줄 안내).
   · 화면 구성 축 전용 백엔드 연결 전이므로 확정 시 이 기기에 저장하고,
     추후 연동용 payload 구조를 화면에 함께 보여 줍니다.
   · v1.0.1: 3안의 컷 호흡이 가능한 한 서로 다르게 잡히도록 수정(사진 위주에서
     1.5~2.5초 빠른 컷을 쓰지 않는 규칙은 그대로).
   · v1.0.2: 확정하면 Apps Script 중계(RELAY)로 op:'select' 를 보냅니다. session_id 는
     배열오더컷 확정에서 받은 값을 쓰고(ordercut_shared_session), 없으면 먼저
     op:'recommend' 로 새 세션을 받습니다. 기기 저장·JSON 복사는 그대로입니다.
   ============================================================ */
(function () {
  'use strict';

  window.__ocvErrors = [];
  window.addEventListener('error', function (e) {
    try { window.__ocvErrors.push(String(e.message || e.type)); } catch (_) {}
  });
  window.addEventListener('unhandledrejection', function (e) {
    try { window.__ocvErrors.push('promise: ' + String(e.reason)); } catch (_) {}
  });

  var APP_VER = 'v1.0.3';
  var SCHEMA = 'visual-1.0.0';
  var LETTERS = ['A', 'B', 'C'];
  var K_LAST = 'ordercut.visual.last.v1';

  /* ============================================================
     1. 영상 성격 4칩 · 영상 목적 4종 · 참고 업종
     ============================================================ */
  var CONTENT_TYPES = [
    { id: 'general', label: '일반·소개', ph: '예: 패딩 슬립온 착용감 · 감자탕 대표 메뉴' },
    { id: 'new', label: '신상·오픈', ph: '예: 이번 주 출시 신상 슬립온 · 신규 오픈 매장' },
    { id: 'promo', label: '할인·특가', ph: '예: 패딩 슬립온 2만원대 특가 · 오늘만 반값' },
    { id: 'season', label: '계절·유행', ph: '예: 영하 10도 한파 대비 슬립온 · 올겨울 유행' }
  ];
  var DEFAULT_CONTENT_TYPE = 'general';

  var PURPOSES = [
    {
      id: 'visit', emoji: '🚪', name: '방문·유입형', desc: '가게에 사람을 부르는 영상', goal: '저장·방문·길찾기',
      reason: '가게 위치와 첫인상을 남기는 영상에 어울립니다.',
      hooks: ['motion', 'face', 'result', 'price', 'split'],
      layouts: ['full', 'title', 'pricecard', 'split'],
      subs: ['topbottom', 'keyword', 'minimal', 'sequential'],
      rhythms: ['mid', 'fast', 'slow']
    },
    {
      id: 'sell', emoji: '🛒', name: '상품 판매형', desc: '상품을 바로 사게 하는 영상', goal: '구매·주문·문의',
      reason: '가격과 혜택을 또렷하게 전하는 영상에 어울립니다.',
      hooks: ['price', 'result', 'motion', 'split', 'face'],
      layouts: ['pricecard', 'full', 'title', 'split'],
      subs: ['keyword', 'minimal', 'topbottom', 'sequential'],
      rhythms: ['fast', 'mid', 'slow']
    },
    {
      id: 'proof', emoji: '✨', name: '전후 입증형', desc: '전후 차이를 증명하는 영상', goal: '신뢰·예약',
      reason: '바뀐 결과를 믿게 만드는 영상에 어울립니다.',
      hooks: ['split', 'result', 'price', 'face', 'motion'],
      layouts: ['split', 'title', 'full', 'pricecard'],
      subs: ['keyword', 'topbottom', 'sequential', 'minimal'],
      rhythms: ['mid', 'slow', 'fast']
    },
    {
      id: 'trust', emoji: '📋', name: '정보·신뢰형', desc: '과정과 근거로 믿게 하는 영상', goal: '신뢰·상담',
      reason: '과정과 근거를 차분히 쌓아 믿음을 만드는 영상에 어울립니다.',
      hooks: ['face', 'result', 'motion', 'price', 'split'],
      layouts: ['title', 'full', 'pricecard', 'split'],
      subs: ['topbottom', 'sequential', 'keyword', 'minimal'],
      rhythms: ['mid', 'slow', 'fast']
    }
  ];

  var INDUSTRIES = [
    { id: 'food',     emoji: '🍽️', name: '음식 · 카페 · 주점' },
    { id: 'beauty',   emoji: '💇', name: '뷰티 · 헬스 · 병의원' },
    { id: 'repair',   emoji: '🔧', name: '수리 · 청소 · 시공 · 학원' },
    { id: 'retail',   emoji: '🛍️', name: '소매매장 · 꽃 · 반려동물' },
    { id: 'seller',   emoji: '📦', name: '온라인 상품 판매 (셀러)' }
  ];

  /* ============================================================
     2. 원본 재료 메타 (raw_shot_meta)
     ============================================================ */
  var RATIOS = [
    { id: 'real',  label: '실사 위주',     desc: '촬영한 영상이 대부분' },
    { id: 'mixed', label: '사진+실사 혼합', desc: '사진과 영상이 반반' },
    { id: 'photo', label: '사진 위주',     desc: '사진이 대부분' }
  ];
  var COMPS = [
    { id: 'close', label: '클로즈업' },
    { id: 'full',  label: '풀샷' },
    { id: 'hand',  label: '손동작' },
    { id: 'face',  label: '인물정면' },
    { id: 'text',  label: '텍스트·메뉴판' }
  ];

  /* ============================================================
     3. 화면 구성 4속성 — 화면에는 이름만, 값(순서·규칙)은 내부에서만
     ============================================================ */
  var HOOKS = {
    motion: {
      id: '움직임개시(손·김·동작)', label: '움직임 개시', short: '움직임 먼저',
      full: '움직임 개시 (손·김·동작)',
      reason: '첫 1.5초에 손과 김이 움직이면 스크롤이 멈추고 화면에 시선이 붙습니다.'
    },
    price: {
      id: '가격·수치선제시', label: '가격·숫자 선제시', short: '가격·숫자 먼저',
      full: '가격·수치 선제시',
      reason: '첫 장면에 가격과 숫자가 먼저 보이면 살지 말지 판단이 빨라져 이탈이 줄어듭니다.'
    },
    split: {
      id: '전→후동시분할', label: '전후 동시 분할', short: '전후 동시에',
      full: '전 → 후 동시 분할',
      reason: '바뀐 모습을 처음부터 나란히 보여 주면 끝까지 보며 결과를 믿게 됩니다.'
    },
    result: {
      id: '결과물클로즈업', label: '결과물 클로즈업', short: '결과 클로즈업',
      full: '결과물 클로즈업',
      reason: '완성된 결과를 크게 먼저 보여 주면 갖고 싶다는 마음이 먼저 생깁니다.'
    },
    face: {
      id: '인물정면시선', label: '인물 정면 시선', short: '사장님 정면',
      full: '인물 정면 시선',
      reason: '사람이 정면을 보면 말을 거는 느낌이 들어 지나치지 않고 멈춰 봅니다.'
    }
  };
  var HOOK_ORDER = ['motion', 'price', 'split', 'result', 'face'];

  var LAYOUTS = {
    full: {
      id: '풀스크린(9:16 몰입형)', label: '화면 가득', short: '화면 가득',
      full: '풀스크린 9:16 몰입형',
      reason: '한 화면에 한 장면만 크게 두어 시선이 흩어지지 않습니다.'
    },
    title: {
      id: '상단제목바+중앙실사', label: '제목 띠 + 중앙 실사', short: '제목 띠 + 실사',
      full: '상단 제목바 + 중앙 실사',
      reason: '무엇을 보는 장면인지 위에 한 줄로 알려 주어 끝까지 이해하며 봅니다.'
    },
    split: {
      id: '분할비교(전→후)', label: '전후 분할', short: '전후 분할',
      full: '전 → 후 분할 비교',
      reason: '전과 후를 한 화면에 두면 차이를 설명하지 않아도 바로 보입니다.'
    },
    pricecard: {
      id: '상품·가격카드오버레이', label: '가격 카드', short: '가격 카드',
      full: '상품·가격 카드 오버레이',
      reason: '상품과 가격을 한 카드에 담아 보는 사람이 바로 살지 결정하게 합니다.'
    }
  };

  var SUBS = {
    topbottom: {
      id: '상단고정+하단요약', label: '상단 고정 + 하단 요약', full: '상단 고정 + 하단 요약',
      reason: '맨 위에 핵심 한 줄을 고정해 두면 언제 들어와도 무슨 영상인지 바로 압니다.'
    },
    keyword: {
      id: '키워드강조', label: '키워드 강조', full: '키워드 강조',
      reason: '중요한 단어만 크게 강조하면 자막을 다 읽지 않아도 핵심이 들어옵니다.'
    },
    sequential: {
      id: '순차리듬', label: '순차 리듬', full: '순차 리듬',
      reason: '짧은 문장이 차례로 나타나면 눈이 편하게 따라가며 끝까지 읽습니다.'
    },
    minimal: {
      id: '미니멀단일줄', label: '한 줄 미니멀', full: '한 줄 미니멀',
      reason: '자막을 한 줄로 줄이면 화면을 가리지 않아 사진과 영상이 잘 보입니다.'
    }
  };

  var RHYTHMS = {
    fast: {
      id: '빠른압축(1.5~2.5s)', label: '빠른 압축', range: '1.5~2.5초', full: '빠른 압축 (1.5~2.5초)',
      reason: '짧고 빠른 컷이 이어지면 지루할 틈 없이 다음 장면이 궁금해집니다.'
    },
    mid: {
      id: '중간균형(2.5~3.5s)', label: '중간 균형', range: '2.5~3.5초', full: '중간 균형 (2.5~3.5초)',
      reason: '한 장면을 3초 안팎으로 보여 주면 내용을 알아볼 시간과 리듬이 함께 잡힙니다.'
    },
    slow: {
      id: '여유관찰(3.5s+)', label: '여유 관찰', range: '3.5초 이상', full: '여유 관찰 (3.5초 이상)',
      reason: '한 장면을 넉넉히 보여 주면 재료의 질감과 과정이 차분히 전달됩니다.'
    }
  };

  /* ============================================================
     4. 저장소 — 배열·음성 화면과 같은 열쇠를 씁니다
     ============================================================ */
  var K_CONSENT = 'ordercut_d3_consent';
  var K_YT_CH = 'ordercut_yt_channel';
  var K_IG_CH = 'ordercut_ig_channel';
  var K_TT_CH = 'ordercut_tt_channel';
  var K_OUTBOX = 'ordercut.visual.outbox.v1';
  var K_SHARE = 'ordercut_shared_session';   /* v1.0.2 — 배열오더컷이 만든 session_id 공유 */
  var MAX_OUTBOX = 20;
  var SHARE_TTL_MS = 12 * 60 * 60 * 1000;    /* 같은 영상으로 보는 시간 — 12시간 지나면 새 세션 */

  function readConsent() {
    try {
      var v = localStorage.getItem(K_CONSENT);
      if (v === 'granted') return true;
      if (v === 'declined') return false;
      return null;
    } catch (e) { return null; }
  }
  function saveConsent(v) {
    try { localStorage.setItem(K_CONSENT, v ? 'granted' : 'declined'); } catch (e) {}
  }
  function readChannel(key) {
    try { return String(localStorage.getItem(key) || '').trim(); } catch (e) { return ''; }
  }
  function saveChannel(key, v) {
    try {
      var s = String(v || '').trim();
      if (s) localStorage.setItem(key, s); else localStorage.removeItem(key);
    } catch (e) {}
  }
  function saveLast(payload) {
    try { localStorage.setItem(K_LAST, JSON.stringify(payload)); } catch (e) {}
  }
  function lsGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function lsSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  /* 배열오더컷에서 확정한 세션 — 같은 영상이면 그 session_id 를 그대로 씁니다 */
  function freshShared() {
    var sh = lsGet(K_SHARE, null);
    if (!sh || !sh.sid) return null;
    if (sh.at && (Date.now() - sh.at) > SHARE_TTL_MS) return null;
    return sh;
  }
  function saveShared(o) { lsSet(K_SHARE, o); }

  /* 화면 표시용 짧은 이름 — '@내채널' */
  function channelHandle(v) {
    var s = String(v || '').trim();
    if (!s) return '';
    var m = s.match(/@([A-Za-z0-9._\-\u00C0-\uFFFF]+)/);
    if (m) return '@' + m[1];
    m = s.match(/^([A-Za-z0-9._\-]+)$/);
    if (m) return '@' + m[1];
    var clean = s.replace(/^https?:\/\//i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
    var segs = clean.split('/');
    var last = segs.length > 1 ? segs[segs.length - 1] : '';
    if (/^[A-Za-z0-9._\-]+$/.test(last)) return '@' + last;
    return clean.slice(0, 24);
  }
  /* 보낼 때는 주소 형태로 */
  function normChannel(v, kind) {
    var raw = String(v || '').trim();
    var s = raw.replace(/\s+/g, '');
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    if (/^(www\.)?(youtube\.com|m\.youtube\.com|youtu\.be)\//i.test(s)) return 'https://' + s;
    if (/^(www\.)?(tiktok\.com|vt\.tiktok\.com)\//i.test(s)) return 'https://' + s;
    if (/^(www\.)?(instagram\.com)\//i.test(s)) return 'https://' + s;
    var h = s.charAt(0) === '@' ? s.slice(1) : s;
    if (!/^[A-Za-z0-9._\-]+$/.test(h)) return raw;
    if (kind === 'ig') return 'https://www.instagram.com/' + h;
    return kind === 'tt' ? 'https://www.tiktok.com/@' + h : 'https://www.youtube.com/@' + h;
  }

  /* ============================================================
     5. DOM · 상태
     ============================================================ */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var el = {
    step1: $('#step1'), step2: $('#step2'), step3: $('#step3'), step4: $('#step4'),
    videoName: $('#videoName'), contentTypeChips: $('#contentTypeChips'),
    hero: $('.hero'),
    purposeList: $('#purposeList'), indChips: $('#indChips'),
    consentBox: $('#consentBox'), pickSummary: $('#pickSummary'), toStep2: $('#toStep2'),
    ratioSeg: $('#ratioSeg'), compChips: $('#compChips'), rawSummary: $('#rawSummary'),
    toStep3: $('#toStep3'), backTo1: $('#backTo1'), backTo2: $('#backTo2'),
    step3Sub: $('#step3Sub'), visList: $('#visList'),
    doneSub: $('#doneSub'), finalWire: $('#finalWire'),
    sumContentType: $('#sumContentType'), sumPurpose: $('#sumPurpose'), sumRaw: $('#sumRaw'),
    sumHook: $('#sumHook'), sumLayout: $('#sumLayout'), sumSubtitle: $('#sumSubtitle'),
    sumRhythm: $('#sumRhythm'), sumAI: $('#sumAI'), sumChannel: $('#sumChannel'), sendState: $('#sendState'),
    sumMeta: $('#sumMeta'), copyText: $('#copyText'), copyBtn: $('#copyBtn'),
    jsonText: $('#jsonText'), again: $('#again'), newVideo: $('#newVideo'), toast: $('#toast')
  };

  var state = {
    videoName: '',
    contentType: DEFAULT_CONTENT_TYPE,
    purposeId: null,
    industryId: '',
    ratio: 'mixed',
    comps: [],
    consent: readConsent(),
    consentEditing: false,
    ytChannel: readChannel(K_YT_CH),
    igChannel: readChannel(K_IG_CH),
    ttChannel: readChannel(K_TT_CH),
    ytDraft: readChannel(K_YT_CH),
    igDraft: readChannel(K_IG_CH),
    ttDraft: readChannel(K_TT_CH),
    cards: [],          /* 엔진 추천 순서 */
    view: [],           /* 화면 표시 순서(무작위 섞은 사본) */
    pickIdx: -1,
    chosen: null,
    step3At: 0
  };

  function purposeObj() {
    for (var i = 0; i < PURPOSES.length; i++) if (PURPOSES[i].id === state.purposeId) return PURPOSES[i];
    return null;
  }
  function industryObj() {
    for (var i = 0; i < INDUSTRIES.length; i++) if (INDUSTRIES[i].id === state.industryId) return INDUSTRIES[i];
    return null;
  }
  function ratioObj() {
    for (var i = 0; i < RATIOS.length; i++) if (RATIOS[i].id === state.ratio) return RATIOS[i];
    return RATIOS[1];
  }
  function compLabels() {
    var out = [];
    for (var i = 0; i < state.comps.length; i++) {
      for (var k = 0; k < COMPS.length; k++) if (COMPS[k].id === state.comps[i]) out.push(COMPS[k].label);
    }
    return out;
  }
  function contentObj(id) {
    for (var i = 0; i < CONTENT_TYPES.length; i++) if (CONTENT_TYPES[i].id === id) return CONTENT_TYPES[i];
    return CONTENT_TYPES[0];
  }
  function contentLabel() { return contentObj(state.contentType).label; }

  function toastMsg(msg, ms) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastMsg._t);
    toastMsg._t = setTimeout(function () { el.toast.classList.remove('show'); }, ms || 2400);
  }

  function showStep(n) {
    el.step1.hidden = n !== 1;
    el.step2.hidden = n !== 2;
    el.step3.hidden = n !== 3;
    el.step4.hidden = n !== 4;
    if (el.hero) el.hero.hidden = n >= 3;
  }
  function scrollTop(smooth) {
    try { window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' }); } catch (e) { window.scrollTo(0, 0); }
  }

  /* ============================================================
     6. 1단계 — 제목 · 성격 · 목적 · 업종 · 동의
     ============================================================ */
  function renderContentChips() {
    var cur = contentObj(state.contentType).id;
    var nodes = el.contentTypeChips ? el.contentTypeChips.querySelectorAll('.ct-chip') : [];
    for (var i = 0; i < nodes.length; i++) {
      var on = nodes[i].getAttribute('data-ct') === cur;
      nodes[i].classList.toggle('on', on);
      nodes[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }
    if (el.videoName) el.videoName.placeholder = contentObj(cur).ph;
  }
  function setContentType(id) {
    state.contentType = contentObj(id).id;
    renderContentChips();
  }

  function renderPurposes() {
    el.purposeList.innerHTML = '';
    PURPOSES.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'purpose';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', 'false');
      b.dataset.purpose = p.id;
      b.innerHTML =
        '<span class="p-emoji" aria-hidden="true">' + p.emoji + '</span>' +
        '<span class="p-txt"><span class="p-top"><b>' + p.name + '</b><i class="p-goal">' + p.goal + '</i></span>' +
        '<span class="p-desc">' + p.desc + '</span></span>' +
        '<span class="cat-dot"><svg viewBox="0 0 12 12"><path d="M2.4 6.2l2.4 2.4 4.8-5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
      b.addEventListener('click', function () {
        state.purposeId = p.id;
        var nodes = el.purposeList.querySelectorAll('.purpose');
        for (var i = 0; i < nodes.length; i++) nodes[i].setAttribute('aria-checked', nodes[i] === b ? 'true' : 'false');
        refreshNext();
      });
      el.purposeList.appendChild(b);
    });
  }

  function renderIndustries() {
    el.indChips.innerHTML = '';
    var none = document.createElement('button');
    none.type = 'button';
    none.className = 'tag-btn on';
    none.dataset.ind = '';
    none.textContent = '선택 안 함';
    none.addEventListener('click', function () { pickIndustry(''); });
    el.indChips.appendChild(none);
    INDUSTRIES.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tag-btn';
      b.dataset.ind = c.id;
      b.textContent = c.emoji + ' ' + c.name;
      b.addEventListener('click', function () { pickIndustry(c.id); });
      el.indChips.appendChild(b);
    });
  }
  function pickIndustry(id) {
    state.industryId = id;
    var nodes = el.indChips.querySelectorAll('.tag-btn');
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.toggle('on', nodes[i].dataset.ind === id);
    refreshNext();
  }

  /* ---------- 최초 1회 동의 + 채널 주소 (3개 모두) ---------- */
  var CH_FIELDS = [
    { key: 'yt', id: 'ytChannel', label: '유튜브 채널 주소', err: 'ytChErr', ph: '@내채널 또는 https://youtube.com/@내채널' },
    { key: 'ig', id: 'igChannel', label: '인스타그램 주소', err: 'igChErr', ph: '@내계정 또는 https://instagram.com/@내계정' },
    { key: 'tt', id: 'ttChannel', label: '틱톡 주소', err: 'ttChErr', ph: '@내채널 또는 https://tiktok.com/@내채널' }
  ];

  function draftOf(key) {
    if (key === 'ig') return String(state.igDraft || '').trim();
    if (key === 'tt') return String(state.ttDraft || '').trim();
    return String(state.ytDraft || '').trim();
  }
  function savedOf(key) {
    if (key === 'ig') return String(state.igChannel || '').trim();
    if (key === 'tt') return String(state.ttChannel || '').trim();
    return String(state.ytChannel || '').trim();
  }
  function hasAllChannels() {
    for (var i = 0; i < CH_FIELDS.length; i++) {
      if (!draftOf(CH_FIELDS[i].key) && !savedOf(CH_FIELDS[i].key)) return false;
    }
    return true;
  }
  function channelSummaryLine() {
    var hs = CH_FIELDS.map(function (f) { return channelHandle(savedOf(f.key)); }).filter(Boolean);
    return hs.length === 3 ? '(' + hs.join(' · ') + ')' : (hs.length ? '(채널 ' + hs.length + '개 기억)' : '');
  }

  function consentRowHTML() {
    var c = state.consent;
    var granted = c === true;
    var hasAll = hasAllChannels();

    if (!state.consentEditing && c !== null && (!granted || hasAll)) {
      var sum = granted ? channelSummaryLine() : '';
      return '<div class="consent-state">' +
        (granted
          ? '<b class="on">✓ 3일 뒤 성과 기반 맞춤 추천 적용 중' + (sum ? ' ' + esc(sum) : '') + '</b>'
          : '<b>기본 추천 적용 중</b>') +
        ' <button type="button" class="consent-edit" data-act="consent-edit">변경</button>' +
      '</div>';
    }

    var open = c !== false;
    var needHint = granted && !hasAll && !state.consentEditing;
    var fieldsHTML = CH_FIELDS.map(function (f) {
      return '<label class="ch-lb" for="' + f.id + '">' + f.label + ' <b class="req">필수</b></label>' +
        '<input type="text" id="' + f.id + '" class="ch-input" inputmode="url" autocomplete="off" spellcheck="false" placeholder="' + f.ph + '" value="' + esc(draftOf(f.key)) + '">' +
        '<p class="ch-err" id="' + f.err + '" hidden>' + f.label + '를 입력해 주세요</p>';
    }).join('');

    return '<div class="consent">' +
      '<label class="consent-lb">' +
        '<input type="checkbox" id="consentD3"' + (open ? ' checked' : '') + '>' +
        '<span class="consent-txt">' +
          '<span class="consent-one">3일 뒤 영상 조회수를 반영해 개인맞춤 추천으로 개선합니다. (미동의 시 기본 추천)</span>' +
        '</span>' +
      '</label>' +
      (open
        ? '<div class="consent-ch">' +
            (needHint ? '<p class="consent-need">유튜브·인스타그램·틱톡 주소를 한 번만 넣어 주세요.</p>' : '') +
            '<p class="ch-intro">영상은 보통 유튜브·인스타그램·틱톡 세 곳에 올리십니다. 세 채널의 3일 뒤 조회수를 함께 보면 다음 화면 구성을 더 정확하게 골라 드립니다.</p>' +
            fieldsHTML +
            '<p class="ch-hint">한 번 넣으면 이 기기에서 다시 묻지 않습니다.</p>' +
          '</div>'
        : '') +
      (state.consentEditing ? '<button type="button" class="consent-close" data-act="consent-close">닫기</button>' : '') +
    '</div>';
  }

  function renderConsent() { el.consentBox.innerHTML = consentRowHTML(); }

  function bindConsent() {
    el.consentBox.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'consentD3') {
        state.consent = !!e.target.checked;
        state.consentEditing = false;
        saveConsent(state.consent);
        renderConsent();
        refreshNext();
      }
    });
    el.consentBox.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.id) return;
      var errId = '';
      if (t.id === 'ytChannel') { state.ytDraft = String(t.value || '').trim(); errId = 'ytChErr'; }
      else if (t.id === 'igChannel') { state.igDraft = String(t.value || '').trim(); errId = 'igChErr'; }
      else if (t.id === 'ttChannel') { state.ttDraft = String(t.value || '').trim(); errId = 'ttChErr'; }
      else return;
      var err = el.consentBox.querySelector('#' + errId);
      if (err) err.hidden = true;
      t.classList.remove('bad');
      refreshNext();
    });
    el.consentBox.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      if (act === 'consent-edit') {
        state.consentEditing = true;
        renderConsent();
        var y = el.consentBox.querySelector('#ytChannel');
        if (y) { try { y.focus(); } catch (_) {} }
      } else if (act === 'consent-close') {
        state.consentEditing = false;
        renderConsent();
      }
    });
  }

  function needChannel() { return state.consent !== false; }

  function refreshNext() {
    var okName = String(state.videoName || '').trim().length >= 2;
    var okPurpose = !!state.purposeId;
    var okCh = !needChannel() || hasAllChannels();
    el.toStep2.disabled = !(okName && okPurpose && okCh);

    if (!okName) {
      el.pickSummary.innerHTML = '영상 제목을 <b>2글자 이상</b> 적어 주세요.';
    } else if (!okPurpose) {
      el.pickSummary.innerHTML = '영상 목적을 골라 주세요. 목적에 맞춰 화면 구성 3가지를 그려 드립니다.';
    } else if (!okCh) {
      el.pickSummary.innerHTML = '영상 올릴 <b>유튜브·인스타그램·틱톡</b> 세 채널 주소를 모두 넣어 주세요.';
    } else {
      el.pickSummary.innerHTML = '이번 영상: <b>' + esc(purposeObj().name) + '</b>' +
        (state.industryId ? ' · 업종 <b>' + esc(industryObj().name) + '</b>' : ' · 업종 미선택') +
        ' — 재료 구도만 알려 주시면 됩니다.';
    }
  }

  function onNext() {
    state.videoName = String(el.videoName.value || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    var cb = el.consentBox.querySelector('#consentD3');
    if (cb) state.consent = !!cb.checked;
    if (state.consent === null) state.consent = false;
    var yt = el.consentBox.querySelector('#ytChannel');
    var ig = el.consentBox.querySelector('#igChannel');
    var tt = el.consentBox.querySelector('#ttChannel');
    if (yt) state.ytDraft = String(yt.value || '').trim();
    if (ig) state.igDraft = String(ig.value || '').trim();
    if (tt) state.ttDraft = String(tt.value || '').trim();

    if (state.videoName.length < 2) { toastMsg('영상 제목을 2글자 이상 적어 주세요'); try { el.videoName.focus(); } catch (e) {} return; }
    if (!state.purposeId) { toastMsg('영상 목적을 골라 주세요'); return; }
    if (state.consent === true) {
      var inputs = { yt: yt, ig: ig, tt: tt };
      for (var ci = 0; ci < CH_FIELDS.length; ci++) {
        var cf = CH_FIELDS[ci];
        if (draftOf(cf.key)) continue;
        var cfErr = el.consentBox.querySelector('#' + cf.err);
        if (cfErr) cfErr.hidden = false;
        var cfIn = inputs[cf.key];
        if (cfIn) { cfIn.classList.add('bad'); try { cfIn.focus(); } catch (e2) {} }
        toastMsg('동의 시 ' + cf.label + '를 입력해 주세요', 3000);
        return;
      }
      state.ytChannel = state.ytDraft;
      state.igChannel = state.igDraft;
      state.ttChannel = state.ttDraft;
      saveChannel(K_YT_CH, state.ytChannel);
      saveChannel(K_IG_CH, state.igChannel);
      saveChannel(K_TT_CH, state.ttChannel);
    }
    saveConsent(state.consent);
    enterStep2();
  }

  /* ============================================================
     7. 2단계 — 원본 재료 구도
     ============================================================ */
  function renderRatio() {
    var nodes = el.ratioSeg.querySelectorAll('.ratio-btn');
    for (var i = 0; i < nodes.length; i++) {
      var on = nodes[i].getAttribute('data-ratio') === state.ratio;
      nodes[i].setAttribute('aria-checked', on ? 'true' : 'false');
      nodes[i].classList.toggle('on', on);
    }
  }
  function renderComps() {
    var nodes = el.compChips.querySelectorAll('.comp-chip');
    for (var i = 0; i < nodes.length; i++) {
      var on = state.comps.indexOf(nodes[i].getAttribute('data-comp')) >= 0;
      nodes[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      nodes[i].classList.toggle('on', on);
    }
  }
  function refreshRaw() {
    var r = ratioObj();
    var labs = compLabels();
    el.rawSummary.innerHTML = esc(r.label) + ' · ' +
      (labs.length ? '구도 <b>' + esc(labs.join('·')) + '</b>' : '구도 <b>미선택</b>') +
      ' — 이 재료로 만들 수 있는 구성만 그려 드립니다.';
  }
  function enterStep2() {
    renderRatio();
    renderComps();
    refreshRaw();
    showStep(2);
    scrollTop(false);
  }
  function toggleComp(id) {
    var i = state.comps.indexOf(id);
    if (i >= 0) state.comps.splice(i, 1); else state.comps.push(id);
    renderComps();
    refreshRaw();
  }

  /* ============================================================
     8. 화면 구성 엔진 — 목적·재료·충돌 규칙으로 3안 구성
        (점수·가중치는 화면에 내보내지 않습니다)
     ============================================================ */
  function bump(list, id) {
    var i = list.indexOf(id);
    if (i > 0) { list.splice(i, 1); list.unshift(id); }
  }
  /* 재료가 목적의 상위 후보 안에 있을 때만 앞으로 당깁니다 (목적 우선순위를 뒤집지 않음) */
  function bumpTop(list, id) {
    var i = list.indexOf(id);
    if (i > 0 && i <= 2) { list.splice(i, 1); list.unshift(id); }
  }
  /* 재료에 없는 장면을 요구하지 않습니다 */
  function hookOk(id, comps) {
    var c = comps;
    if (id === 'price') return true;
    if (id === 'motion') return c.indexOf('hand') >= 0 || c.indexOf('full') >= 0;
    if (id === 'result') return c.indexOf('close') >= 0 || c.indexOf('full') >= 0;
    if (id === 'split') return c.indexOf('full') >= 0;
    if (id === 'face') return c.indexOf('face') >= 0;
    return true;
  }
  function materialComps() {
    /* 구도를 안 골랐을 때는 일반적인 촬영본으로 봅니다(없는 사람 얼굴은 요구하지 않음) */
    return state.comps.length ? state.comps.slice() : ['full'];
  }

  function orderHooks(p) {
    var comps = materialComps();
    var list = p.hooks.slice();
    if (comps.indexOf('hand') >= 0) bumpTop(list, 'motion');
    if (comps.indexOf('close') >= 0) bumpTop(list, 'result');
    if (comps.indexOf('face') >= 0) bumpTop(list, 'face');
    if (comps.indexOf('full') >= 0) bumpTop(list, 'split');
    if (comps.indexOf('text') >= 0 && (p.id === 'sell' || p.id === 'visit')) bumpTop(list, 'price');
    if (state.ratio === 'photo') bumpTop(list, 'result');
    return list.filter(function (id) { return hookOk(id, comps); });
  }

  function orderLayouts(p) {
    var comps = materialComps();
    var list = p.layouts.slice();
    if (state.ratio === 'photo') { bump(list, 'full'); bump(list, 'pricecard'); }
    if (state.ratio === 'real') bump(list, 'full');
    if (comps.indexOf('text') >= 0) bump(list, 'title');
    return list.filter(function (id) {
      if (id === 'split') return comps.indexOf('full') >= 0;
      return true;
    });
  }

  function orderRhythms(p) {
    var list = p.rhythms.slice();
    if (state.ratio === 'photo') { bump(list, 'slow'); bump(list, 'mid'); }
    if (state.ratio === 'real') { bump(list, 'mid'); bump(list, 'fast'); }
    if (state.contentType === 'promo' || state.contentType === 'season') bump(list, 'fast');
    return list;
  }

  /* 충돌 규칙: 전후 분할 화면에는 전후 동시 분할 훅, 순차 리듬 자막은 2.5초 이상 컷에서만 */
  function reconcile(hook, layout, rhythm, sub) {
    if (state.ratio === 'photo' && rhythm === 'fast') rhythm = 'mid';
    if (layout === 'split' && hook !== 'split') {
      if (hookOk('split', materialComps())) hook = 'split';
      else layout = 'title';
    }
    if (sub === 'sequential' && rhythm === 'fast') sub = 'keyword';
    return { hook: hook, layout: layout, rhythm: rhythm, sub: sub };
  }

  function subFor(list, from, rhythm) {
    for (var k = 0; k < list.length; k++) {
      var id = list[(from + k) % list.length];
      if (id === 'sequential' && rhythm === 'fast') continue;
      return id;
    }
    return 'keyword';
  }

  function buildCards() {
    var p = purposeObj();
    if (!p) return [];
    var hooks = orderHooks(p);
    var layouts = orderLayouts(p);
    var rhythms = orderRhythms(p);
    if (!hooks.length) hooks = ['price'];
    if (!layouts.length) layouts = ['full'];

    var combos = [];
    var seen = {};
    for (var ri = 0; ri < rhythms.length; ri++) {
      for (var hi = 0; hi < hooks.length; hi++) {
        for (var li = 0; li < layouts.length; li++) {
          var rec = reconcile(hooks[hi], layouts[li], rhythms[ri], subFor(p.subs, 0, rhythms[ri]));
          var key = rec.hook + '|' + rec.layout + '|' + rec.rhythm;
          if (seen[key]) continue;
          seen[key] = 1;
          combos.push(rec);
        }
      }
    }
    if (!combos.length) combos.push(reconcile('price', 'full', 'mid', 'keyword'));

    function find(pred) {
      for (var i = 0; i < combos.length; i++) if (pred(combos[i])) return combos[i];
      return null;
    }
    var c1 = combos[0];
    var c2 = find(function (x) { return x !== c1 && x.layout !== c1.layout && x.hook !== c1.hook; }) ||
             find(function (x) { return x !== c1 && x.layout !== c1.layout; }) ||
             find(function (x) { return x !== c1; }) || combos[0];
    var c3 = find(function (x) {
               return x !== c1 && x !== c2 &&
                 x.hook !== c1.hook && x.hook !== c2.hook &&
                 x.layout !== c1.layout && x.layout !== c2.layout;
             }) ||
             find(function (x) { return x !== c1 && x !== c2 && x.hook !== c1.hook && x.hook !== c2.hook; }) ||
             find(function (x) { return x !== c1 && x !== c2 && x.layout !== c1.layout && x.layout !== c2.layout; }) ||
             find(function (x) { return x !== c1 && x !== c2; }) || combos[0];

    /* 3안이 같은 컷 호흡으로 겹치지 않게, 목적·재료가 허용하는 호흡을 하나씩 다르게 잡습니다 */
    var allowed = rhythms.filter(function (r) { return !(state.ratio === 'photo' && r === 'fast'); });
    if (!allowed.length) allowed = ['mid'];
    var usedRhythm = {};
    var picked = [c1, c2, c3].map(function (x, idx) {
      var rr = null;
      for (var k = 0; k < allowed.length; k++) {
        var cand = allowed[(idx + k) % allowed.length];
        if (!usedRhythm[cand]) { rr = cand; break; }
      }
      if (!rr) rr = allowed[idx % allowed.length];
      usedRhythm[rr] = 1;
      var sub = subFor(p.subs, idx, rr);
      var rec = reconcile(x.hook, x.layout, rr, sub);
      return {
        rank: idx + 1,
        hook: rec.hook, layout: rec.layout, rhythm: rec.rhythm, sub: rec.sub
      };
    });

    return picked.map(function (c) {
      return decorate(c);
    });
  }

  function decorate(c) {
    var h = HOOKS[c.hook], l = LAYOUTS[c.layout], s = SUBS[c.sub], r = RHYTHMS[c.rhythm];
    return {
      rank: c.rank,
      hook: c.hook, layout: c.layout, rhythm: c.rhythm, sub: c.sub,
      title: h.short + ' · ' + l.short,
      reasons: [h.reason, l.reason],
      ai: aiLineOf(c)
    };
  }

  function aiLineOf(c) {
    var tail = '자막 42pt+ · 하단 20% 안전영역';
    if (c.layout === 'split') return '전후 화면은 흔들림 없이 고정 · ' + tail;
    if (c.rhythm === 'fast') return '컷 사이 전환은 튀지 않게 · ' + tail;
    if (c.rhythm === 'slow') return '천천히 다가가는 줌 · ' + tail;
    return '컷마다 가벼운 줌 · ' + tail;
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ============================================================
     9. 9:16 화면 미리보기 (SVG)
     ============================================================ */
  var INK = '#12151a', ACC = '#e8402a';

  function ph(x, y, w, h, vivid) {
    var base = vivid ? '#f0ddcd' : '#e9e3d6';
    var subj = vivid ? '#e2b295' : '#cfc6b2';
    var hi = vivid ? '#f7d6c0' : '#dfd7c5';
    var tbl = vivid ? '#dcc0ab' : '#d8d0bf';
    var s = '';
    s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + base + '"/>';
    s += '<rect x="' + (x + w * 0.18) + '" y="' + (y + h * 0.14) + '" width="' + (w * 0.64) + '" height="' + (h * 0.46) + '" rx="' + (w * 0.05) + '" fill="' + hi + '" opacity=".6"/>';
    s += '<ellipse cx="' + (x + w * 0.5) + '" cy="' + (y + h * 0.55) + '" rx="' + (w * 0.26) + '" ry="' + (h * 0.15) + '" fill="' + subj + '"/>';
    s += '<ellipse cx="' + (x + w * 0.5) + '" cy="' + (y + h * 0.51) + '" rx="' + (w * 0.2) + '" ry="' + (h * 0.09) + '" fill="' + hi + '"/>';
    s += '<rect x="' + x + '" y="' + (y + h * 0.85) + '" width="' + w + '" height="' + (h * 0.15) + '" fill="' + tbl + '" opacity=".9"/>';
    return s;
  }

  function frameSVG(c) {
    var L = c.layout, s = '';
    s += '<rect x="0" y="0" width="90" height="160" fill="#fbfaf7"/>';
    if (L === 'title') {
      s += ph(0, 0, 90, 160, false);
      s += '<rect x="0" y="0" width="90" height="21" fill="' + INK + '"/>';
      s += '<rect x="7" y="6.5" width="46" height="3.4" rx="1.7" fill="#fff" opacity=".92"/>';
      s += '<rect x="7" y="13" width="30" height="2.6" rx="1.3" fill="#fff" opacity=".45"/>';
      s += ph(6, 27, 78, 75, true);
      s += '<rect x="6" y="27" width="78" height="75" fill="none" stroke="#fff" stroke-width="1.1" opacity=".9"/>';
    } else if (L === 'split') {
      s += '<rect x="0" y="0" width="90" height="160" fill="#fff"/>';
      s += ph(0, 0, 90, 74, false);
      s += ph(0, 86, 90, 74, true);
      s += '<rect x="4" y="4" width="16" height="9" rx="4.5" fill="' + INK + '" opacity=".72"/>';
      s += '<text x="12" y="10.6" font-size="5.4" font-weight="800" fill="#fff" text-anchor="middle">전</text>';
      s += '<rect x="4" y="90" width="16" height="9" rx="4.5" fill="' + ACC + '"/>';
      s += '<text x="12" y="96.6" font-size="5.4" font-weight="800" fill="#fff" text-anchor="middle">후</text>';
      s += '<rect x="0" y="74" width="90" height="12" fill="#fff"/>';
      if (c.hook !== 'split') {
        s += '<circle cx="45" cy="80" r="6.4" fill="' + INK + '"/>';
        s += '<path d="M41.6 80h6.8m-2.4-2.2L48.4 80l-2.4 2.2" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>';
      }
    } else if (L === 'pricecard') {
      s += ph(0, 0, 90, 160, true);
      s += '<rect x="7" y="92" width="76" height="34" rx="5" fill="#fff"/>';
      s += '<text x="12" y="106.5" font-size="9" font-weight="800" fill="' + INK + '">9,900원</text>';
      s += '<rect x="12" y="111" width="32" height="3" rx="1.5" fill="#c9c0ac"/>';
      s += '<rect x="12" y="116" width="46" height="3" rx="1.5" fill="#e7e4db"/>';
      s += '<rect x="59" y="106" width="19" height="12.5" rx="6.2" fill="' + ACC + '"/>';
      s += '<text x="68.5" y="115" font-size="5.6" font-weight="800" fill="#fff" text-anchor="middle">주문</text>';
    } else {
      s += ph(0, 0, 90, 160, true);
    }
    return s;
  }

  function hookSVG(c) {
    var H = c.hook, L = c.layout, s = '', cx = 45;
    var cy = L === 'title' ? 64 : (L === 'split' ? 34 : (L === 'pricecard' ? 40 : 52));
    if (H === 'motion') {
      s += '<g stroke="' + ACC + '" stroke-width="1.9" fill="none" stroke-linecap="round" opacity=".95">';
      for (var i = -1; i <= 1; i++) {
        var x = cx + i * 13;
        s += '<path d="M' + x + ' ' + (cy - 14) + ' q5 6 0 12 q-5 6 0 12"/>';
      }
      s += '</g>';
      s += '<circle cx="' + (cx + 25) + '" cy="' + (cy + 5) + '" r="2.1" fill="' + ACC + '"/>';
      s += '<circle cx="' + (cx - 25) + '" cy="' + (cy - 9) + '" r="1.4" fill="' + ACC + '" opacity=".7"/>';
    } else if (H === 'price') {
      s += '<rect x="' + (cx - 27) + '" y="' + (cy - 10) + '" width="54" height="16" rx="4" fill="' + INK + '"/>';
      s += '<text x="' + (cx - 5) + '" y="' + (cy + 1.6) + '" font-size="8.6" font-weight="800" fill="#fff" text-anchor="middle">9,900원</text>';
      s += '<rect x="' + (cx + 16) + '" y="' + (cy - 15) + '" width="16" height="8" rx="4" fill="' + ACC + '"/>';
      s += '<text x="' + (cx + 24) + '" y="' + (cy - 9.1) + '" font-size="5.2" font-weight="800" fill="#fff" text-anchor="middle">-30%</text>';
    } else if (H === 'split') {
      if (L === 'split') {
        s += '<path d="M33 80h24" stroke="' + ACC + '" stroke-width="2" stroke-linecap="round"/>';
        s += '<path d="M38 76l-6 4 6 4M52 76l6 4-6 4" fill="none" stroke="' + ACC + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
      } else {
        s += '<rect x="' + (cx - 23) + '" y="' + (cy - 9) + '" width="19" height="15" rx="2.5" fill="#efece4" stroke="#c9c0ac" stroke-width=".8"/>';
        s += '<rect x="' + (cx + 4) + '" y="' + (cy - 9) + '" width="19" height="15" rx="2.5" fill="#f3b591"/>';
        s += '<path d="M' + (cx - 2) + ' ' + (cy - 1.5) + 'h5" stroke="' + ACC + '" stroke-width="1.8" stroke-linecap="round"/>';
        s += '<path d="M' + (cx + 1) + ' ' + (cy - 3.7) + 'l2.2 2.2-2.2 2.2" fill="none" stroke="' + ACC + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
      }
    } else if (H === 'result') {
      var r = 15;
      s += '<g stroke="' + ACC + '" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".95">';
      s += '<path d="M' + (cx - r) + ' ' + (cy - r + 5) + 'v-5h5"/>';
      s += '<path d="M' + (cx + r - 5) + ' ' + (cy - r) + 'h5v5"/>';
      s += '<path d="M' + (cx + r) + ' ' + (cy + r - 5) + 'v5h-5"/>';
      s += '<path d="M' + (cx - r + 5) + ' ' + (cy + r) + 'h-5v-5"/>';
      s += '</g>';
      s += '<circle cx="' + (cx + r - 6) + '" cy="' + (cy - r + 6) + '" r="4.5" fill="' + ACC + '"/>';
      s += '<path d="M' + (cx + r - 8) + ' ' + (cy - r + 6) + 'h4M' + (cx + r - 6) + ' ' + (cy - r + 8) + 'v-4" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>';
    } else if (H === 'face') {
      s += '<circle cx="' + cx + '" cy="' + (cy - 6) + '" r="9" fill="#8b8375"/>';
      s += '<path d="M' + (cx - 15) + ' ' + (cy + 17) + ' q15 -17 30 0 z" fill="#8b8375"/>';
      s += '<circle cx="' + (cx - 3.2) + '" cy="' + (cy - 7.5) + '" r="1.2" fill="#fff"/>';
      s += '<circle cx="' + (cx + 3.2) + '" cy="' + (cy - 7.5) + '" r="1.2" fill="#fff"/>';
      s += '<circle cx="' + cx + '" cy="' + (cy - 3) + '" r="13.6" fill="none" stroke="' + ACC + '" stroke-width="1.3" stroke-dasharray="2 3" opacity=".9"/>';
    }
    return s;
  }

  function subSVG(c) {
    var S = c.sub, L = c.layout, s = '';
    var y0 = L === 'pricecard' ? 70 : 106;
    if (S === 'topbottom') {
      if (L === 'title') {
        s += '<rect x="6" y="18.6" width="22" height="1.8" rx=".9" fill="' + ACC + '"/>';
      } else {
        s += '<rect x="0" y="0" width="90" height="10" fill="' + INK + '" opacity=".9"/>';
        s += '<rect x="6" y="3.4" width="48" height="3.2" rx="1.6" fill="#fff" opacity=".92"/>';
      }
      s += '<rect x="7" y="' + y0 + '" width="76" height="8.5" rx="2" fill="' + INK + '" opacity=".9"/>';
      s += '<rect x="11" y="' + (y0 + 2.8) + '" width="50" height="2.9" rx="1.4" fill="#fff" opacity=".92"/>';
      s += '<rect x="7" y="' + (y0 + 10.5) + '" width="58" height="7" rx="2" fill="' + INK + '" opacity=".5"/>';
      s += '<rect x="11" y="' + (y0 + 12.8) + '" width="34" height="2.4" rx="1.2" fill="#fff" opacity=".8"/>';
    } else if (S === 'keyword') {
      s += '<rect x="7" y="' + (y0 + 1) + '" width="76" height="12" rx="2.5" fill="' + INK + '" opacity=".9"/>';
      s += '<rect x="11" y="' + (y0 + 3.8) + '" width="15" height="6" rx="1.5" fill="#fff" opacity=".85"/>';
      s += '<rect x="29" y="' + (y0 + 3.1) + '" width="27" height="7.4" rx="1.6" fill="' + ACC + '"/>';
      s += '<rect x="59" y="' + (y0 + 3.8) + '" width="16" height="6" rx="1.5" fill="#fff" opacity=".85"/>';
    } else if (S === 'sequential') {
      for (var i = 0; i < 3; i++) {
        var yy = y0 + i * 7;
        s += '<rect x="7" y="' + yy + '" width="76" height="5.6" rx="1.4" fill="' + INK + '" opacity="' + (i === 0 ? '.9' : '.72') + '"/>';
        s += '<circle cx="11.6" cy="' + (yy + 2.8) + '" r="1.9" fill="' + (i === 0 ? ACC : '#fff') + '" opacity="' + (i === 0 ? '1' : '.85') + '"/>';
        s += '<rect x="16" y="' + (yy + 1.9) + '" width="' + (52 - i * 9) + '" height="2.1" rx="1" fill="#fff" opacity=".85"/>';
      }
    } else {
      s += '<rect x="18" y="' + (y0 + 5) + '" width="54" height="9" rx="4.5" fill="' + INK + '" opacity=".88"/>';
      s += '<rect x="26" y="' + (y0 + 7.9) + '" width="38" height="3.2" rx="1.6" fill="#fff" opacity=".92"/>';
    }
    return s;
  }

  function wireSVG(c, big, letter) {
    var label = (letter ? letter + '안' : '화면 구성') + ' 미리보기 · ' + HOOKS[c.hook].label + ' · ' + LAYOUTS[c.layout].label + ' · ' + SUBS[c.sub].label;
    var s = '<svg class="wsvg" viewBox="0 0 90 160" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc(label) + '" preserveAspectRatio="xMidYMid meet">';
    s += frameSVG(c);
    s += hookSVG(c);
    s += subSVG(c);
    if (big) {
      s += '<rect x=".6" y="128" width="88.8" height="31.4" fill="none" stroke="' + ACC + '" stroke-width=".8" stroke-dasharray="2.5 2.5" opacity=".5"/>';
      s += '<rect x="32" y="143.4" width="26" height="8" rx="4" fill="#fff" opacity=".88"/>';
      s += '<text x="45" y="149.2" font-size="4.4" font-weight="800" fill="' + ACC + '" text-anchor="middle">안전영역</text>';
    }
    s += '</svg>';
    return s;
  }

  /* ============================================================
     10. 3단계 — A·B·C안
     ============================================================ */
  function enterStep3(rebuild) {
    if (rebuild || !state.cards.length) state.cards = buildCards();
    state.view = shuffle(state.cards.slice());
    state.pickIdx = -1;
    state.chosen = null;
    state.step3At = performance.now();
    renderCards();
    var p = purposeObj();
    if (p) {
      el.step3Sub.textContent = '‘' + p.name + '’ 영상에 어울리는 세 구성입니다. 세 안 모두 지금 재료로 만들 수 있습니다.';
    }
    showStep(3);
    scrollTop(false);
  }

  function cardHTML(card, pos) {
    var letter = LETTERS[pos];
    var fit = compLabels().length
      ? '지금 계신 <b>' + esc(compLabels().join('·')) + '</b> 재료로 바로 만들 수 있습니다.'
      : '지금 가지고 계신 재료로 바로 만들 수 있습니다.';
    return '<div class="res-head">' +
        '<span class="v-letter">' + letter + '안</span>' +
        '<b class="v-title">' + esc(card.title) + '</b>' +
        '<span class="pick-dot" aria-hidden="true"></span>' +
      '</div>' +
      '<div class="vf-row">' +
        '<div class="vf">' + wireSVG(card, false, letter) + '</div>' +
        '<ul class="vf-keys">' +
          '<li><i>첫 1.5초</i><b>' + esc(HOOKS[card.hook].label) + '</b></li>' +
          '<li><i>화면</i><b>' + esc(LAYOUTS[card.layout].label) + '</b></li>' +
          '<li><i>자막</i><b>' + esc(SUBS[card.sub].label) + '</b></li>' +
          '<li><i>컷 호흡</i><b>' + esc(RHYTHMS[card.rhythm].label + ' · ' + RHYTHMS[card.rhythm].range) + '</b></li>' +
        '</ul>' +
      '</div>' +
      '<p class="vf-fit">' + fit + '</p>' +
      '<p class="ai-line"><b>AI 자동 조절</b><span>' + esc(card.ai) + '</span></p>' +
      '<ul class="reasons">' + card.reasons.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      '<button class="btn v-go" type="button">이 구성 선택</button>';
  }

  function renderCards() {
    el.visList.innerHTML = '';
    state.view.forEach(function (card, pos) {
      var article = document.createElement('article');
      article.className = 'res vcard';
      article.dataset.i = String(pos);
      article.tabIndex = 0;
      article.setAttribute('role', 'radio');
      article.setAttribute('aria-checked', state.pickIdx === pos ? 'true' : 'false');
      article.innerHTML = cardHTML(card, pos);

      article.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('button')) return;
        markPick(pos);
      });
      article.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); markPick(pos); }
      });
      var goBtn = article.querySelector('.v-go');
      goBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        choose(pos);
      });
      el.visList.appendChild(article);
    });
  }

  function markPick(i) {
    state.pickIdx = i;
    var nodes = el.visList.querySelectorAll('.vcard');
    for (var k = 0; k < nodes.length; k++) {
      nodes[k].setAttribute('aria-checked', Number(nodes[k].dataset.i) === i ? 'true' : 'false');
    }
  }

  /* ============================================================
     11. 4단계 — 확정 · 요약 · 복사 · 요청 데이터
     ============================================================ */
  function sessionId() {
    var d = new Date();
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return 'OVS-' + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + rand;
  }

  function rawText() {
    var r = ratioObj();
    var labs = compLabels();
    return r.label + (labs.length ? ' · ' + labs.join('·') : '');
  }

  function buildPayload(card, pos, sid) {
    var p = purposeObj();
    var ind = industryObj();
    var r = ratioObj();
    var labs = compLabels();
    return {
      schema_version: SCHEMA,
      app_version: APP_VER,
      stage: 'visual',
      session_id: sid,
      ts: Date.now(),
      data_source: relayData(),
      video_name: state.videoName,
      content_type: contentObj(state.contentType).id,
      content_type_label: contentLabel(),
      purpose_id: p.id,
      purpose_name: p.name,
      industry_id: ind ? ind.id : '',
      industry_name: ind ? ind.name : '',
      raw_shot_meta: {
        real_ratio: r.id,
        real_ratio_label: r.label,
        compositions: state.comps.slice(),
        composition_labels: labs
      },
      display_letter: LETTERS[pos] + '안',
      display_position: pos,
      engine_rank: card.rank,
      display_order: state.view.map(function (x) { return x.rank; }).join('>'),
      vis_hook: HOOKS[card.hook].id,
      vis_hook_label: HOOKS[card.hook].label,
      vis_layout: LAYOUTS[card.layout].id,
      vis_layout_label: LAYOUTS[card.layout].label,
      vis_subtitle: SUBS[card.sub].id,
      vis_subtitle_label: SUBS[card.sub].label,
      vis_rhythm: RHYTHMS[card.rhythm].id,
      vis_rhythm_label: RHYTHMS[card.rhythm].label,
      ai_auto: {
        motion: card.layout === 'split' ? '고정(흔들림 없음)' : '미세 줌·팔로우',
        transition: card.rhythm === 'fast' ? '깔끔컷 중심' : (card.rhythm === 'slow' ? '느린 디졸브 허용' : '깔끔컷 + 가벼운 줌'),
        subtitle_size: '42pt+',
        safe_zone: '하단 20% · 우측 12%',
        spec: '1080×1920 · 30fps · MP4(H.264)'
      },
      channel: {
        youtube_url: state.consent === true ? normChannel(state.ytChannel, 'yt') : '',
        instagram_url: state.consent === true ? normChannel(state.igChannel, 'ig') : '',
        tiktok_url: state.consent === true ? normChannel(state.ttChannel, 'tt') : '',
        consent_d3: state.consent === true
      }
    };
  }

  function copyTextOf(payload) {
    var lines = [];
    lines.push('[OrderCut · 영상오더컷] 화면 구성 요청');
    lines.push('');
    lines.push('영상 제목: ' + payload.video_name);
    lines.push('영상 성격: ' + payload.content_type_label);
    lines.push('영상 목적: ' + payload.purpose_name + (payload.industry_name ? ' · 업종: ' + payload.industry_name : ''));
    lines.push('재료: ' + payload.raw_shot_meta.real_ratio_label +
      (payload.raw_shot_meta.composition_labels.length
        ? ' · 구도 ' + payload.raw_shot_meta.composition_labels.join('·')
        : ' · 구도 미선택'));
    lines.push('화면 구성: ' + payload.display_letter + ' — ' + payload.vis_hook_label + ' / ' + payload.vis_layout_label);
    lines.push('자막: ' + payload.vis_subtitle_label);
    lines.push('컷 호흡: ' + payload.vis_rhythm_label);
    lines.push('AI 자동 조절: ' + payload.ai_auto.motion + ' · ' + payload.ai_auto.transition +
      ' · ' + payload.ai_auto.subtitle_size + ' · ' + payload.ai_auto.safe_zone);
    lines.push('규격: ' + payload.ai_auto.spec);
    var ch = [];
    if (payload.channel.youtube_url) ch.push('유튜브 ' + payload.channel.youtube_url);
    if (payload.channel.instagram_url) ch.push('인스타그램 ' + payload.channel.instagram_url);
    if (payload.channel.tiktok_url) ch.push('틱톡 ' + payload.channel.tiktok_url);
    lines.push('채널: ' + (ch.length ? ch.join(' / ') : '3일 뒤 성과 반영 미동의 (기본 추천)'));
    return lines.join('\n');
  }

  function renderStep4(card, pos) {
    var sh = freshShared();
    var sid = (sh && sh.sid) || sessionId();
    var payload = buildPayload(card, pos, sid);
    var p = purposeObj();

    el.doneSub.textContent = '‘' + (state.videoName || p.name) + '’에 쓸 화면 구성으로 정리했습니다.';
    el.finalWire.innerHTML = '<div class="vf">' + wireSVG(card, true, LETTERS[pos]) + '</div>' +
      '<figcaption>9:16 · 1080×1920 · ' + esc(SUBS[card.sub].label) + '</figcaption>';
    el.sumContentType.textContent = contentLabel();
    el.sumPurpose.textContent = p.name + (state.industryId ? ' · ' + industryObj().name : '');
    el.sumRaw.textContent = rawText();
    el.sumHook.textContent = HOOKS[card.hook].label;
    el.sumLayout.textContent = LAYOUTS[card.layout].label;
    el.sumSubtitle.textContent = SUBS[card.sub].label;
    el.sumRhythm.textContent = RHYTHMS[card.rhythm].full;
    el.sumAI.textContent = card.ai;
    if (el.sumChannel) {
      var chNames = [];
      if (payload.channel.youtube_url) chNames.push('유튜브');
      if (payload.channel.instagram_url) chNames.push('인스타그램');
      if (payload.channel.tiktok_url) chNames.push('틱톡');
      el.sumChannel.textContent = payload.channel.consent_d3
        ? chNames.join(' · ') + ' (' + chNames.length + '개)'
        : '미동의 · 기본 추천';
    }
    el.sumMeta.textContent = '세션 ' + sid + ' · ' + LETTERS[pos] + '안 · 안전영역 하단 20% · 우측 12%';
    el.copyText.textContent = copyTextOf(payload);
    el.jsonText.textContent = JSON.stringify(payload, null, 2);

    state.chosen = card;
    state.lastPayload = payload;
    saveLast(payload);
    showStep(4);
    scrollTop(false);
    pushVisualSelect(payload);   /* 서버 기록은 화면을 막지 않고 뒤에서 */
  }

  function choose(pos) {
    var card = state.view[pos];
    if (!card) return;
    renderStep4(card, pos);
  }

  function copyRequest() {
    var text = el.copyText.textContent || '';
    var done = function (ok) {
      toastMsg(ok ? '요청 내용을 복사했습니다' : '복사하지 못했습니다. 길게 눌러 직접 복사해 주세요', 2600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      done(ok);
    } catch (e) { done(false); }
  }

  /* ============================================================
     12. 기록 — Apps Script 중계(RELAY)로 op:'select' 전송
         웹앱에는 API 키가 없습니다. 중계가 키를 붙여 api.ordercut.kr 로 넘깁니다.
     ============================================================ */
  var RELAY_TIMEOUT_MS = (window.ORDERCUT_RELAY && window.ORDERCUT_RELAY.timeoutMs) || 22000;

  function relayConf() { return window.ORDERCUT_RELAY || {}; }
  function relayUrl() { return String(relayConf().url || ''); }
  function relayData() { return String(relayConf().dataSource || 'webapp'); }

  function relayError(code, status) {
    var e = new Error(code || 'relay_fail');
    e.code = code || 'relay_fail';
    e.status = status || 0;
    return e;
  }

  function relayPost(op, body) {
    var url = relayUrl();
    if (!url) return Promise.reject(relayError('no_relay', 0));
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, RELAY_TIMEOUT_MS);
    return fetch(url, {
      method: 'POST',
      /* text/plain 은 CORS 사전 요청(preflight)을 만들지 않습니다 */
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ op: op, body: body }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      return res.text().then(function (text) {
        clearTimeout(timer);
        var data = null;
        try { data = JSON.parse(text); } catch (e) {}
        if (!data || typeof data !== 'object') throw relayError('bad_response', res.status);
        if (data.ok !== true) throw relayError(data.code || 'relay_fail', data.status || res.status);
        return data;
      });
    }).catch(function (err) {
      clearTimeout(timer);
      throw (err && err.code) ? err : relayError('network', 0);
    });
  }

  function relayPostOnce(op, body) {
    return relayPost(op, body).catch(function (err) {
      if (err.status >= 400 && err.status < 500) throw err;
      return new Promise(function (r) { setTimeout(r, 900); }).then(function () { return relayPost(op, body); });
    });
  }

  /* 웹앱 업종 'seller' 는 서버 표기 'online' 과 같은 뜻입니다 */
  function indCode(id) {
    var v = String(id || '').trim();
    return v === 'seller' ? 'online' : v;
  }

  function relayHint(err) {
    var c = err && err.code ? String(err.code) : '';
    if (c === 'no_relay') return '중계 주소가 설정되지 않았습니다';
    if (c === 'rate_limited') return '요청이 잠깐 몰렸습니다';
    if (c === 'unknown_session') return '서버에 없는 세션입니다';
    if (c === 'bad_value' || c === 'missing_field' || c === 'bad_schema_version') return '서버가 받지 못한 항목이 있습니다';
    if (c === 'edge_blocked') return '서버 쪽 연결 설정이 맞지 않습니다';
    return '서버에 잠시 연결되지 않습니다';
  }

  function setSendState(main, sub) {
    if (!el.sendState) return;
    el.sendState.textContent = main + (sub ? ' · ' + sub : '');
    el.sendState.setAttribute('data-state', main.indexOf('완료') >= 0 ? 'ok' : 'wait');
  }

  function queueLog(item) {
    if (!item || typeof item.op !== 'string' || !item.body) return;
    var q = lsGet(K_OUTBOX, []).filter(function (x) { return x && typeof x.op === 'string'; });
    q.push(item);
    if (q.length > MAX_OUTBOX) q = q.slice(-MAX_OUTBOX);
    lsSet(K_OUTBOX, q);
  }

  function flushOutbox() {
    if (!relayUrl()) return;
    var q = lsGet(K_OUTBOX, []).filter(function (x) { return x && typeof x.op === 'string'; });
    if (!q.length) { lsSet(K_OUTBOX, []); return; }
    lsSet(K_OUTBOX, []);
    q.forEach(function (item) {
      relayPostOnce(item.op, item.body).catch(function (err) {
        if (err && err.status >= 400 && err.status < 500) return;
        queueLog(item);
      });
    });
  }

  /* 배열 화면을 거치지 않고 영상만 쓸 때 — 서버 세션을 새로 받습니다 */
  function fallbackRecommend(title) {
    var p = purposeObj();
    var ind = industryObj();
    return relayPostOnce('recommend', {
      schema_version: SCHEMA,
      app_version: APP_VER,
      data_source: relayData(),
      purpose: p.id,
      industry: ind ? indCode(ind.id) : null,
      cuts: [
        { index: 1, role: '여는 장면' },
        { index: 2, role: '핵심 내용' },
        { index: 3, role: '근거' },
        { index: 4, role: '마무리' }
      ],
      shoot_mode: 'real',
      video_title: String(title || '').slice(0, 40),
      content_type: contentObj(state.contentType).id
    }).then(function (d) {
      var top0 = (d.top && d.top[0] && d.top[0].array) || null;
      var sh = { sid: d.session_id, rank: 1, array: top0, top0: top0, title: title, made_by: 'visual', at: Date.now() };
      saveShared(sh);
      return sh;
    });
  }

  /* 보낼 몸통 — 화면 구성 속성은 웹앱 이름 그대로(서버가 4속성으로만 저장) */
  function visualSelectBody(payload, sh) {
    var body = JSON.parse(JSON.stringify(payload));
    body.session_id = sh.sid;
    body.chosen_rank = sh.rank || 1;
    if (sh.array && sh.array.length) body.array = sh.array;
    else if (sh.top0) body.array = sh.top0;
    body.data_source = relayData();
    return body;
  }

  function pushVisualSelect(payload) {
    var title = String(state.videoName || '').trim();
    var sh = freshShared();
    var ready;
    if (sh) ready = Promise.resolve(sh);
    else if (title.length >= 2) ready = fallbackRecommend(title);
    else { setSendState('기기 저장', '영상 제목이 없어 서버 기록을 건너뜁니다'); return Promise.resolve(false); }

    setSendState('서버 기록 중', '');
    return ready.then(function (s) {
      return relayPostOnce('select', visualSelectBody(payload, s)).then(function (d) {
        setSendState('서버 기록 완료', (d && d.session_id) ? d.session_id : s.sid);
        return true;
      });
    }).catch(function (err) {
      queueLog({ op: 'select', body: visualSelectBody(payload, sh || { sid: payload.session_id }), at: Date.now() });
      setSendState('기기 저장 · 전송 대기', relayHint(err));
      return false;
    });
  }

  /* ============================================================
     13. 연결
     ============================================================ */
  function bind() {
    el.videoName.addEventListener('input', function () {
      state.videoName = String(el.videoName.value || '').trim();
      refreshNext();
    });
    el.contentTypeChips.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.ct-chip') : null;
      if (!btn) return;
      setContentType(btn.getAttribute('data-ct'));
    });
    el.toStep2.addEventListener('click', onNext);
    el.backTo1.addEventListener('click', function () { showStep(1); scrollTop(false); });

    el.ratioSeg.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.ratio-btn') : null;
      if (!btn) return;
      state.ratio = btn.getAttribute('data-ratio');
      renderRatio();
      refreshRaw();
    });
    el.compChips.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.comp-chip') : null;
      if (!btn) return;
      toggleComp(btn.getAttribute('data-comp'));
    });
    el.toStep3.addEventListener('click', function () { enterStep3(true); });
    el.backTo2.addEventListener('click', function () { showStep(2); scrollTop(false); });

    el.copyBtn.addEventListener('click', copyRequest);
    el.again.addEventListener('click', function () {
      state.cards = buildCards();
      enterStep3(false);
      toastMsg('순서를 새로 섞어 다시 보여 드립니다', 2200);
    });
    el.newVideo.addEventListener('click', function () {
      state.videoName = '';
      state.contentType = DEFAULT_CONTENT_TYPE;
      state.purposeId = null;
      state.industryId = '';
      state.ratio = 'mixed';
      state.comps = [];
      state.cards = [];
      state.view = [];
      state.pickIdx = -1;
      state.chosen = null;
      el.videoName.value = '';
      renderContentChips();
      var pn = el.purposeList.querySelectorAll('.purpose');
      for (var i = 0; i < pn.length; i++) pn[i].setAttribute('aria-checked', 'false');
      var tn = el.indChips.querySelectorAll('.tag-btn');
      for (i = 0; i < tn.length; i++) tn[i].classList.toggle('on', tn[i].dataset.ind === '');
      renderRatio();
      renderComps();
      refreshRaw();
      refreshNext();
      showStep(1);
      scrollTop(false);
    });
    window.addEventListener('pagehide', function () {});
  }

  function init() {
    renderContentChips();
    renderPurposes();
    renderIndustries();
    renderConsent();
    bindConsent();
    bind();
    renderRatio();
    renderComps();
    refreshRaw();
    refreshNext();
    flushOutbox();
    try {
      if ('serviceWorker' in navigator && location.protocol === 'https:') {
        navigator.serviceWorker.register('/ordercut/visual/sw.js', { scope: '/ordercut/visual/' }).catch(function () {});
      }
    } catch (e) {}
  }

  /* 검증용 (화면에는 쓰이지 않음) */
  window.__ocvis = {
    APP_VER: APP_VER,
    state: state,
    HOOKS: HOOKS,
    LAYOUTS: LAYOUTS,
    SUBS: SUBS,
    RHYTHMS: RHYTHMS,
    PURPOSES: PURPOSES,
    RATIOS: RATIOS,
    COMPS: COMPS,
    buildCards: buildCards,
    wireSVG: wireSVG,
    relayUrl: relayUrl,
    relayPost: relayPost,
    visualSelectBody: visualSelectBody,
    pushVisualSelect: pushVisualSelect,
    freshShared: freshShared,
    fallbackRecommend: fallbackRecommend,
    contentLabel: contentLabel,
    errors: window.__ocvErrors
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
