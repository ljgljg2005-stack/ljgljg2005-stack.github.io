/* OrderCut app v2.0 — 배열 · 음성 · 영상 3축 통합 레시피 */
(function () {
  'use strict';

  /* ---------- 오류 수집 (검증용) ---------- */
  window.__ocErrors = [];
  window.addEventListener('error', function (e) {
    try { window.__ocErrors.push(String(e.message || e.type)); } catch (_) {}
  });
  window.addEventListener('unhandledrejection', function (e) {
    try { window.__ocErrors.push('promise: ' + String(e.reason)); } catch (_) {}
  });

  /* ============================================================
     1. 영상 목적 4종 (1단계 기준)
     ============================================================ */
  var PURPOSES = [
    {
      id: 'visit', emoji: '🚪', name: '방문·유입형', short: '방문·유입',
      desc: '가게에 사람을 부르는 영상', goal: '저장·방문·길찾기',
      roles: [
        { name: '매장 첫인상', short: '첫인상' },
        { name: '대표 메뉴·상품', short: '대표' },
        { name: '공간·분위기', short: '분위기' },
        { name: '손님 반응·현장', short: '현장' },
        { name: '오시는 길·간판', short: '위치' }
      ]
    },
    {
      id: 'sell', emoji: '🛒', name: '상품 판매형', short: '상품 판매',
      desc: '상품을 바로 사게 하는 영상', goal: '구매·주문·문의',
      roles: [
        { name: '완성·사용 장면', short: '완성' },
        { name: '개봉·구성', short: '구성' },
        { name: '사용·조리 과정', short: '과정' },
        { name: '가격·혜택', short: '가격' },
        { name: '구매·배송 안내', short: '구매' }
      ]
    },
    {
      id: 'proof', emoji: '✨', name: '전후 입증형', short: '전후 입증',
      desc: '전후 차이를 증명하는 영상', goal: '신뢰·예약',
      roles: [
        { name: '전후 비교', short: '전후' },
        { name: '고치기 전 문제', short: '문제' },
        { name: '작업·해결 과정', short: '과정' },
        { name: '결과 디테일', short: '결과' },
        { name: '비용·예약 안내', short: '비용' }
      ]
    },
    {
      id: 'trust', emoji: '📋', name: '정보·신뢰형', short: '정보·신뢰',
      desc: '과정과 근거로 믿게 하는 영상', goal: '신뢰·상담',
      roles: [
        { name: '신뢰 포인트', short: '신뢰' },
        { name: '과정·원리 설명', short: '원리' },
        { name: '시설·장비·자격', short: '시설' },
        { name: '후기·사례', short: '후기' },
        { name: '상담·위치 안내', short: '상담' }
      ]
    }
  ];

  /* ============================================================
     2. 5대 업종 — 선택형 참고 태그 (고르면 5컷 역할 이름이 바뀜)
     ============================================================ */
  var INDUSTRIES = [
    {
      id: 'food', emoji: '🍽️', name: '음식 · 카페 · 주점',
      roles: [
        { name: '완성 클로즈업', short: '완성' },
        { name: '먹는·자르는 장면', short: '먹방' },
        { name: '메뉴·가격', short: '가격' },
        { name: '분위기', short: '분위기' },
        { name: '간판·위치', short: '위치' }
      ]
    },
    {
      id: 'beauty', emoji: '💇', name: '뷰티 · 헬스 · 병의원',
      roles: [
        { name: '결과·전후 비교', short: '결과' },
        { name: '케어·시술 장면', short: '시술' },
        { name: '시설·디테일', short: '시설' },
        { name: '가격·혜택', short: '가격' },
        { name: '간판·위치', short: '위치' }
      ]
    },
    {
      id: 'repair', emoji: '🔧', name: '수리 · 청소 · 시공 · 학원',
      roles: [
        { name: '해결 전·후', short: '전후' },
        { name: '작업하는 손', short: '작업' },
        { name: '신뢰 포인트', short: '신뢰' },
        { name: '비용·시간', short: '비용' },
        { name: '명함·위치', short: '명함' }
      ]
    },
    {
      id: 'retail', emoji: '🛍️', name: '소매매장 · 꽃 · 반려동물',
      roles: [
        { name: '대표 상품', short: '상품' },
        { name: '진열·공간감', short: '진열' },
        { name: '추천 디테일', short: '추천' },
        { name: '가격·이벤트', short: '가격' },
        { name: '간판·위치', short: '위치' }
      ]
    },
    {
      id: 'seller', emoji: '📦', name: '온라인 상품 판매 (셀러)',
      roles: [
        { name: '사용·조리 결과', short: '완성' },
        { name: '개봉·구성', short: '개봉' },
        { name: '손 크기·단면', short: '크기' },
        { name: '사용 과정', short: '과정' },
        { name: '가격·구매 안내', short: '구매' }
      ]
    }
  ];

  /* ============================================================
     3. 음성 · 영상 속성 (DB 컬럼 그대로 저장, 화면엔 쉬운 말로)
     ============================================================ */
  var VOICE_SPEC = {
    persona: { label: '화자', opts: [
      { v: '청년여성', label: '20~30대 여성' },
      { v: '청년남성', label: '20~30대 남성' },
      { v: '중년남성', label: '40~60대 남성' },
      { v: '중년여성', label: '40~60대 여성' },
      { v: '아나운서', label: '아나운서 톤' }
    ] },
    hook: { label: '첫 3초', opts: [
      { v: '질문·공감', label: '질문·공감' },
      { v: '결론·혜택직구', label: '결론·혜택 먼저' },
      { v: '차분·검증', label: '차분한 검증' },
      { v: '반전·속삭임', label: '반전·속삭임' }
    ] },
    tempo: { label: '속도·호흡', opts: [
      { v: '1.00x_여유(0.3s)', label: '1.0배속 · 여유' },
      { v: '1.10x_경쾌(0.15s)', label: '1.1배속 · 경쾌' },
      { v: '1.20x_압축(0s)', label: '1.2배속 · 압축' }
    ] },
    bgm: { label: '배경음', opts: [
      { v: '무BGM', label: '무배경음' },
      { v: '경쾌·리듬(-22dB)', label: '경쾌한 리듬 · -22dB' },
      { v: '차분·감성(-22dB)', label: '차분한 감성 · -22dB' }
    ] }
  };

  var VIS_SPEC = {
    subtitle: { label: '자막', opts: [
      { v: '상단고정+하단요약', label: '상단 고정 + 하단 요약' },
      { v: '키워드강조', label: '키워드 강조' },
      { v: '순차리듬', label: '순차 리듬' },
      { v: '미니멀단일줄', label: '한 줄 미니멀' }
    ] },
    layout: { label: '화면 배치', opts: [
      { v: '풀스크린(9:16)', label: '풀스크린 9:16' },
      { v: '상단제목바+중앙실사', label: '상단 제목바 + 중앙 실사' },
      { v: '분할비교(전→후)', label: '분할 비교 (전 → 후)' }
    ] },
    motion: { label: '컷 안 움직임', opts: [
      { v: '정지·미세호흡', label: '정지 · 미세 호흡' },
      { v: '점진줌인', label: '점진 줌인' },
      { v: '점진줌아웃', label: '점진 줌아웃' },
      { v: '가로·세로팬', label: '가로·세로 팬' },
      { v: '초반1.5초펀치', label: '초반 1.5초 펀치' }
    ] },
    rhythm: { label: '컷 전환', opts: [
      { v: '빠른컷(1.5~2.5s+플래시/줌)', label: '빠른 컷 1.5~2.5초' },
      { v: '중간컷(2.5~3.5s+깔끔컷)', label: '중간 컷 2.5~3.5초' },
      { v: '안정컷(3.5s++페이드)', label: '안정 컷 3.5초 이상' }
    ] }
  };

  var VOICE_KEYS = ['voice_persona', 'voice_hook', 'voice_tempo', 'voice_bgm'];
  var VIS_KEYS = ['vis_subtitle', 'vis_layout', 'vis_motion', 'vis_rhythm'];

  function lbl(spec, group, v) {
    var opts = spec[group].opts;
    for (var i = 0; i < opts.length; i++) if (opts[i].v === v) return opts[i].label;
    return v || '';
  }

  /* ============================================================
     4. 저장소
     ============================================================ */
  var K_SESSIONS = 'ordercut.sessions.v1';
  var K_PERF = 'ordercut.perf.v1';
  var K_OUTBOX = 'ordercut.outbox.v1';
  var MAX_SESSIONS = 15;
  var MAX_OUTBOX = 100;

  function lsGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function lsSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }

  /* ============================================================
     5. DOM
     ============================================================ */
  function $(sel, root) { return (root || document).querySelector(sel); }
  var el = {
    hero: $('#hero'),
    step1: $('#step1'), step2: $('#step2'), step3: $('#step3'), step4: $('#step4'),
    purposeList: $('#purposeList'), indChips: $('#indChips'), pickSummary: $('#pickSummary'), toStep2: $('#toStep2'),
    cutGrid: $('#cutGrid'), roleHint: $('#roleHint'), sampleBtn: $('#sampleBtn'),
    toResult: $('#toResult'), backTo1: $('#backTo1'), backTo2: $('#backTo2'),
    resSub: $('#resSub'), axisBar: $('#axisBar'),
    axisSeq: $('#axisSeq'), seqState: $('#seqState'), seqList: $('#seqList'), seqSub: $('#seqSub'),
    axisVoice: $('#axisVoice'), voiceState: $('#voiceState'), voiceList: $('#voiceList'), voiceSub: $('#voiceSub'), seqPicked: $('#seqPicked'),
    axisVis: $('#axisVis'), visState: $('#visState'), visList: $('#visList'), visSub: $('#visSub'), voicePicked: $('#voicePicked'),
    confirmCard: $('#confirmCard'), confirmSum: $('#confirmSum'), confirmBtn: $('#confirmBtn'),
    doneSub: $('#doneSub'), finalStrip: $('#finalStrip'), orderNums: $('#orderNums'),
    finalRoles: $('#finalRoles'), voiceTable: $('#voiceTable'), visTable: $('#visTable'),
    copyText: $('#copyText'), copyBtn: $('#copyBtn'), newVideo: $('#newVideo'), goPerf: $('#goPerf'),
    viewOrder: $('#view-order'), viewPerf: $('#view-perf'),
    perfForm: $('#perfForm'), sessionPick: $('#sessionPick'), sessionManual: $('#sessionManual'),
    channel: $('#channel'), yt: $('#yt'), tt: $('#tt'), ytErr: $('#ytErr'), reactErr: $('#reactErr'),
    reactionChips: $('#reactionChips'), perfSubmit: $('#perfSubmit'), perfMsg: $('#perfMsg'),
    perfList: $('#perfList'), exportCsv: $('#exportCsv'), exportJson: $('#exportJson'),
    installBtn: $('#installBtn'), toast: $('#toast')
  };

  /* ============================================================
     6. 상태
     ============================================================ */
  var state = {
    purposeId: null,
    industryId: '',
    cuts: [null, null, null, null, null],
    seqTop3: null,
    voiceTop3: null,
    visTop3: null,
    chosenSeq: null,
    chosenVoice: null,
    chosenVis: null,
    step3At: 0,
    chosen: null,
    reaction: null,
    perfSessionId: ''
  };

  function purposeObj() {
    for (var i = 0; i < PURPOSES.length; i++) if (PURPOSES[i].id === state.purposeId) return PURPOSES[i];
    return null;
  }
  function industryObj() {
    for (var i = 0; i < INDUSTRIES.length; i++) if (INDUSTRIES[i].id === state.industryId) return INDUSTRIES[i];
    return null;
  }
  function roleSet() {
    var ind = industryObj();
    if (ind) return ind.roles;
    var p = purposeObj();
    return p ? p.roles : null;
  }

  /* ============================================================
     7. 유틸
     ============================================================ */
  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.toast.classList.remove('show'); }, ms || 2400);
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function ro(word) {
    var ch = String(word).charCodeAt(String(word).length - 1);
    if (ch < 0xac00 || ch > 0xd7a3) return '로';
    return ((ch - 0xac00) % 28 === 0) ? '로' : '으로';
  }
  function eul(word) {
    var ch = String(word).charCodeAt(String(word).length - 1);
    if (ch < 0xac00 || ch > 0xd7a3) return '을';
    return ((ch - 0xac00) % 28 === 0) ? '를' : '을';
  }
  function rand4() {
    var s = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '';
    for (var i = 0; i < 4; i++) out += s[Math.floor(Math.random() * s.length)];
    return out;
  }
  function newSessionId(d) {
    d = d || new Date();
    return 'OC-' + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + rand4();
  }
  function fmtTime(ts) {
    var d = new Date(ts);
    return pad2(d.getMonth() + 1) + '/' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function scrollTop() {
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }
  function scrollToEl(node) {
    if (!node) return;
    try {
      var y = node.getBoundingClientRect().top + (window.pageYOffset || 0) - 66;
      window.scrollTo({ top: y < 0 ? 0 : y, behavior: 'smooth' });
    } catch (e) {}
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  /* ============================================================
     8. 추천 API — 채점은 서버에서만 수행
        (브라우저에는 가중치·채점 공식·역할 속성 수치가 없습니다)
     ============================================================ */
  var API_TIMEOUT_MS = 20000;
  var API_TRIES = 3;
  var axisToken = 0;

  function apiBase() {
    var c = window.ORDERCUT_API;
    return (c && c.base) ? String(c.base) : '';
  }

  function apiAsk(payload, attempt) {
    var base = apiBase();
    if (!base) return Promise.reject(new Error('no_api'));
    attempt = attempt || 0;
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, API_TIMEOUT_MS);
    return fetch(base, {
      method: 'POST',
      /* text/plain 은 CORS 사전 요청(preflight)을 만들지 않습니다 */
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error('http_' + res.status);
      return res.text();
    }).then(function (text) {
      var data = null;
      try { data = JSON.parse(text); } catch (e) { throw new Error('bad_response'); }
      if (!data || !data.ok) {
        var e2 = new Error((data && data.code) || 'api_fail');
        e2.api = true;
        throw e2;
      }
      return data;
    }).catch(function (err) {
      clearTimeout(timer);
      /* 서버가 깨어나는 데 시간이 걸릴 때(첫 호출) 잠시 뒤 다시 시도합니다 */
      if (!err.api && attempt + 1 < API_TRIES) {
        return new Promise(function (resolve) { setTimeout(resolve, 700 * (attempt + 1)); })
          .then(function () { return apiAsk(payload, attempt + 1); });
      }
      throw err;
    });
  }

  /* ---------- D+3 성과 요약(이 기기 기록 → 속성값별 합계) ---------- */
  function biasPayload() {
    var ctx = { voice: {}, vis: {} };
    var sessions = lsGet(K_SESSIONS, []);
    var perfs = lsGet(K_PERF, []);
    var rm = {};
    for (var i = 0; i < perfs.length; i++) if (perfs[i].session_id) rm[perfs[i].session_id] = perfs[i].reaction;
    for (var j = 0; j < sessions.length; j++) {
      var s = sessions[j], r = rm[s.id];
      if (!r) continue;
      var w = r === '좋음' ? 1 : (r === '보통' ? 0.15 : -1);
      addBias(ctx.voice, s.voice, w);
      addBias(ctx.vis, s.visual, w);
    }
    return ctx;
  }
  function addBias(store, rec, w) {
    if (!rec) return;
    Object.keys(rec).forEach(function (k) {
      var key = k + '|' + rec[k];
      var cell = store[key] || (store[key] = { sum: 0, n: 0 });
      cell.sum += w; cell.n++;
    });
  }

  function cutsPayload() {
    var out = [];
    for (var i = 0; i < 5; i++) out.push({ role: state.cuts[i] ? state.cuts[i].role : i });
    return out;
  }

  /* 서버를 미리 깨워 둡니다(첫 호출 지연 방지). 결과는 쓰지 않습니다. */
  function warmApi() {
    var base = apiBase();
    if (!base) return;
    try {
      fetch(base, { method: 'GET', mode: 'cors', cache: 'no-store' }).catch(function () {});
    } catch (e) {}
  }

  function askRecommend(stage, extra) {
    var payload = {
      stage: stage,
      purpose_id: state.purposeId,
      industry_id: state.industryId || '',
      cuts: cutsPayload(),
      bias: biasPayload()
    };
    if (extra) Object.keys(extra).forEach(function (k) { payload[k] = extra[k]; });
    return apiAsk(payload);
  }

  /* ---------- 축별 로딩 / 오류 ---------- */
  function showAxisLoading(listEl, msg) {
    listEl.innerHTML = '<div class="axis-note"><span class="spin" aria-hidden="true"></span><p>' + esc(msg) + '…</p></div>';
  }
  function showAxisError(listEl, msg, retry) {
    listEl.innerHTML = '<div class="axis-note err"><p>' + esc(msg) + '</p>' +
      '<button type="button" class="btn ghost">다시 시도</button></div>';
    var b = listEl.querySelector('button');
    if (b) b.addEventListener('click', retry);
  }
  var ERR_MSG = '추천을 받지 못했습니다. 잠시 뒤 다시 시도해 주세요.';

  /* ============================================================
     12. 이미지 처리 (기기 안에서만)
     ============================================================ */
  function drawScaled(source, sw, sh, max, quality) {
    var scale = Math.min(1, max / Math.max(sw, sh));
    var w = Math.max(1, Math.round(sw * scale));
    var h = Math.max(1, Math.round(sh * scale));
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    return c.toDataURL('image/jpeg', quality);
  }

  function readImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var src = drawScaled(img, img.naturalWidth || img.width, img.naturalHeight || img.height, 900, 0.86);
          var thumb = drawScaled(img, img.naturalWidth || img.width, img.naturalHeight || img.height, 220, 0.62);
          resolve({ src: src, thumb: thumb });
        } catch (e) { reject(e); }
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('이미지를 읽지 못했습니다')); };
      img.src = url;
    });
  }

  function readVideo(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var v = document.createElement('video');
      var done = false;
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      function finish(ok) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { URL.revokeObjectURL(url); } catch (e) {}
        if (!ok) { reject(new Error('영상에서 장면을 꺼내지 못했습니다')); return; }
        try {
          var src = drawScaled(v, v.videoWidth, v.videoHeight, 900, 0.86);
          var thumb = drawScaled(v, v.videoWidth, v.videoHeight, 220, 0.62);
          resolve({ src: src, thumb: thumb });
        } catch (e) { reject(e); }
      }
      var timer = setTimeout(function () { finish(false); }, 8000);
      v.onloadeddata = function () {
        try { v.currentTime = Math.min(0.25, (v.duration || 1) / 3); } catch (e) { finish(true); }
      };
      v.onseeked = function () { finish(true); };
      v.onerror = function () { finish(false); };
      v.src = url;
    });
  }

  function readCut(file) {
    if (!file) return Promise.reject(new Error('파일이 없습니다'));
    if (file.type && file.type.indexOf('video/') === 0) return readVideo(file);
    return readImage(file);
  }

  /* ============================================================
     13. 1단계 — 영상 목적 + 참고 업종
     ============================================================ */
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
        el.toStep2.disabled = false;
        refreshPickSummary();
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
    refreshPickSummary();
  }

  function refreshPickSummary() {
    var p = purposeObj(), ind = industryObj();
    if (!p) { el.pickSummary.textContent = ''; return; }
    el.pickSummary.innerHTML = '이번 영상: <b>' + esc(p.name) + '</b>' +
      (ind ? ' · 업종 <b>' + esc(ind.name) + '</b>' : ' · 업종 미선택') +
      ' — 5컷 역할은 ' + (ind ? esc(ind.name) : '목적') + ' 기준으로 붙습니다.';
  }

  /* ============================================================
     14. 2단계 — 5컷 + 역할
     ============================================================ */
  function renderCutGrid(keepData) {
    var roles = roleSet();
    if (!roles) return;
    el.cutGrid.innerHTML = '';
    for (var i = 0; i < 5; i++) {
      (function (idx) {
        var slot = document.createElement('div');
        slot.className = 'slot';
        slot.innerHTML =
          '<span class="slot-n">' + (idx + 1) + '번 컷</span>' +
          '<label class="drop"><span class="ph">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>' +
            '<span>사진 추가</span>' +
          '</span><input type="file" accept="image/*,video/*" aria-label="' + (idx + 1) + '번 컷 사진"></label>' +
          '<div class="role-wrap"><label>이 컷의 역할</label><select aria-label="' + (idx + 1) + '번 컷 역할">' +
            roles.map(function (r, j) { return '<option value="' + j + '"' + (j === idx ? ' selected' : '') + '>' + r.name + '</option>'; }).join('') +
          '</select></div>';

        var input = slot.querySelector('input[type=file]');
        var select = slot.querySelector('select');

        input.addEventListener('change', function () {
          var file = input.files && input.files[0];
          if (!file) return;
          readCut(file).then(function (images) {
            state.cuts[idx] = {
              src: images.src,
              thumb: images.thumb,
              role: select.value ? Number(select.value) : idx
            };
            paintSlot(slot, idx);
            updateReady();
          }).catch(function (err) {
            toast(err && err.message ? err.message : '사진을 읽지 못했습니다');
            input.value = '';
          });
        });

        select.addEventListener('change', function () {
          var want = Number(select.value);
          for (var k = 0; k < 5; k++) {
            if (k !== idx && state.cuts[k] && state.cuts[k].role === want) {
              state.cuts[k].role = state.cuts[idx] ? state.cuts[idx].role : idx;
              var otherSel = el.cutGrid.querySelectorAll('select')[k];
              if (otherSel) otherSel.value = String(state.cuts[k].role);
            }
          }
          if (state.cuts[idx]) state.cuts[idx].role = want;
          updateReady();
        });

        el.cutGrid.appendChild(slot);
        if (keepData && state.cuts[idx]) paintSlot(slot, idx);
      })(i);
    }
    el.roleHint.textContent = (industryObj() ? industryObj().name : purposeObj().name) +
      ' 기준 5개 역할을 준비했습니다. 사진을 올리면 순서대로 역할이 붙습니다.';
    updateReady();
  }

  function paintSlot(slot, idx) {
    var cut = state.cuts[idx];
    var drop = slot.querySelector('.drop');
    if (!cut) {
      drop.classList.remove('filled');
      var img = drop.querySelector('img');
      if (img) img.remove();
      var ph = drop.querySelector('.ph');
      if (ph) ph.style.display = '';
      return;
    }
    drop.classList.add('filled');
    var ph2 = drop.querySelector('.ph');
    if (ph2) ph2.style.display = 'none';
    var existing = drop.querySelector('img');
    if (!existing) {
      existing = document.createElement('img');
      existing.alt = '';
      drop.insertBefore(existing, drop.firstChild);
    }
    existing.src = cut.src;
    var sel = slot.querySelector('select');
    if (sel) sel.value = String(cut.role);
  }

  function updateReady() {
    var filled = 0;
    for (var i = 0; i < 5; i++) if (state.cuts[i] && state.cuts[i].src) filled++;
    el.toResult.disabled = filled !== 5;
    el.toResult.textContent = filled === 5 ? '레시피 3축 고르기' : '레시피 3축 고르기 (' + filled + '/5)';
  }

  /* ---------- 예시 컷 ---------- */
  function sampleCut(idx, role) {
    var pals = [
      ['#e8402a', '#ff9d6b'],
      ['#1d2b45', '#4b648f'],
      ['#275c43', '#7cbb95'],
      ['#5f2a52', '#b06a9a'],
      ['#7a4d16', '#d7a75d']
    ];
    var p = pals[idx % pals.length];
    var c = document.createElement('canvas');
    c.width = 720; c.height = 960;
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 720, 960);
    g.addColorStop(0, p[0]); g.addColorStop(1, p[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 720, 960);

    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.beginPath(); ctx.arc(540, 250, 220, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.font = '800 340px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(idx + 1), 48, 560);
    ctx.fillStyle = '#fff';
    ctx.fillText(String(idx + 1), 42, 552);

    ctx.font = '700 54px system-ui, sans-serif';
    ctx.fillText(role.short, 50, 680);
    ctx.font = '600 30px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,.72)';
    ctx.fillText('예시 컷', 52, 730);

    return { src: c.toDataURL('image/jpeg', 0.82), thumb: drawScaled(c, 720, 960, 220, 0.62) };
  }

  function fillSamples() {
    var roles = roleSet();
    if (!roles) return;
    for (var i = 0; i < 5; i++) {
      var s = sampleCut(i, roles[i]);
      state.cuts[i] = { src: s.src, thumb: s.src, role: i };
    }
    renderCutGrid(true);
    toast('예시 컷 5장을 채웠습니다. 실제 사진으로 바꿔 보세요.');
  }

  /* ============================================================
     15. 3단계 — 배열 → 음성 → 영상
     ============================================================ */
  function rankLabel(n) {
    if (n === 1) return '1위 추천';
    if (n === 2) return '2위 대안';
    return '3위 새 시도';
  }

  function stripHTML(perm, roles) {
    var html = '<ol class="strip">';
    for (var i = 0; i < 5; i++) {
      var slot = perm[i];
      var cut = state.cuts[slot];
      html += '<li>' +
        '<img src="' + cut.src + '" alt="' + (slot + 1) + '번 컷" loading="lazy">' +
        '<span class="pos">' + (i + 1) + '</span>' +
        '<span class="rlabel">' + (slot + 1) + '번·' + roles[i].short + '</span>' +
      '</li>';
    }
    return html + '</ol>';
  }

  function orderText(perm) {
    return perm.map(function (s) { return (s + 1) + '번 컷'; }).join(' → ');
  }

  function startStep3() {
    state.seqTop3 = null;
    state.voiceTop3 = null;
    state.visTop3 = null;
    state.chosenSeq = null;
    state.chosenVoice = null;
    state.chosenVis = null;
    el.axisVoice.hidden = true;
    el.axisVis.hidden = true;
    el.confirmCard.hidden = true;
    el.seqPicked.hidden = true;
    el.voicePicked.hidden = true;
    el.seqState.textContent = '고르는 중';
    el.voiceState.textContent = '대기';
    el.visState.textContent = '대기';
    el.seqSub.textContent = '120가지 순서를 목적에 맞춰 살펴보고 있습니다. 1·2위는 안정된 추천, 3위는 첫 컷을 바꾼 새 시도입니다.';
    updateAxisBar();
    showStep(3);
    scrollTop();
    loadSeq();
  }

  function loadSeq() {
    var my = ++axisToken;
    state.seqTop3 = null;
    showAxisLoading(el.seqList, '배열 120가지를 목적에 맞춰 채점하고 있습니다');
    askRecommend('seq').then(function (data) {
      if (my !== axisToken) return;
      state.seqTop3 = data.seq.cards;
      state.step3At = performance.now();
      renderSeq();
    }).catch(function () {
      if (my !== axisToken) return;
      showAxisError(el.seqList, ERR_MSG, function () { loadSeq(); });
    });
  }

  function renderSeq() {
    el.seqList.innerHTML = '';
    if (!state.seqTop3) return;
    state.seqTop3.forEach(function (res) {
      var on = state.chosenSeq && state.chosenSeq.perm.join('-') === res.perm.join('-');
      var card = document.createElement('article');
      card.className = 'res' + (res.rank === 1 ? ' rank1' : '') + (on ? ' picked' : '');
      card.innerHTML =
        '<div class="res-head">' +
          '<span class="rank">' + rankLabel(res.rank) + '</span>' +
        '</div>' +
        stripHTML(res.perm, res.roles) +
        '<ul class="reasons">' + res.reasons.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' +
        '<button class="btn ' + (res.rank === 1 ? 'primary' : 'ghost') + '" type="button">' + (on ? '선택됨' : '이 순서로 선택') + '</button>';
      card.querySelector('button').addEventListener('click', function () { chooseSeq(res); });
      el.seqList.appendChild(card);
    });
  }

  function chooseSeq(res) {
    var my = ++axisToken;
    state.chosenSeq = res;
    state.chosenVoice = null;
    state.chosenVis = null;
    state.voiceTop3 = null;
    state.visTop3 = null;
    renderSeq();
    el.seqState.textContent = '선택 완료';
    el.voiceState.textContent = '고르는 중';
    el.axisVoice.hidden = false;
    el.axisVis.hidden = true;
    el.confirmCard.hidden = true;
    el.seqPicked.innerHTML = '<span class="recap-k">① 배열</span><b>' + res.perm.map(function (s) { return s + 1; }).join(' → ') + '</b>' +
      '<span class="recap-s">' + rankLabel(res.rank) + ' · ' + res.roles[0].short + ' → ' + res.roles[4].short + '</span>';
    el.seqPicked.hidden = false;
    el.voiceSub.textContent = '고른 배열에 맞춰 음성 조합을 살펴보고 있습니다.';
    updateAxisBar();
    scrollToEl(el.axisVoice);
    showAxisLoading(el.voiceList, '음성 조합을 이 배열·목적에 맞춰 채점하고 있습니다');
    askRecommend('voice', { seq_perm: res.perm }).then(function (data) {
      if (my !== axisToken) return;
      state.voiceTop3 = data.voice;
      el.voiceSub.textContent = '충돌 조합 ' + data.voice.excluded + '가지를 빼고 ' + data.voice.valid +
        '가지 음성 조합을 이 배열·목적에 맞춰 채점했습니다. 3위는 안 써 본 속성을 섞은 새 시도입니다.';
      renderVoice();
    }).catch(function () {
      if (my !== axisToken) return;
      showAxisError(el.voiceList, ERR_MSG, function () { chooseSeq(res); });
    });
  }

  function renderVoice() {
    el.voiceList.innerHTML = '';
    if (!state.voiceTop3) return;
    state.voiceTop3.cards.forEach(function (res) {
      var on = state.chosenVoice && sameAttrs(state.chosenVoice, res.attrs, VOICE_KEYS);
      var card = document.createElement('article');
      card.className = 'res' + (res.rank === 1 ? ' rank1' : '') + (on ? ' picked' : '');
      card.innerHTML =
        '<div class="res-head">' +
          '<span class="rank">' + rankLabel(res.rank) + '</span>' +
        '</div>' +
        attrsHTML(VOICE_SPEC, 'voice', res.attrs) +
        '<ul class="reasons">' + res.reasons.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' +
        '<button class="btn ' + (res.rank === 1 ? 'primary' : 'ghost') + '" type="button">' + (on ? '선택됨' : '이 음성으로 선택') + '</button>';
      card.querySelector('button').addEventListener('click', function () { chooseVoice(res); });
      el.voiceList.appendChild(card);
    });
  }

  function chooseVoice(res) {
    var my = ++axisToken;
    state.chosenVoice = res.attrs;
    state.chosenVis = null;
    state.visTop3 = null;
    renderVoice();
    el.voiceState.textContent = '선택 완료';
    el.visState.textContent = '고르는 중';
    el.axisVis.hidden = false;
    el.confirmCard.hidden = true;
    el.voicePicked.innerHTML = '<span class="recap-k">② 음성</span><b>' + voiceShort(res.attrs) + '</b>' +
      '<span class="recap-s">' + rankLabel(res.rank) + '</span>';
    el.voicePicked.hidden = false;
    el.visSub.textContent = '고른 음성·배열에 맞춰 영상 조합을 살펴보고 있습니다.';
    updateAxisBar();
    scrollToEl(el.axisVis);
    showAxisLoading(el.visList, '영상 조합을 고른 음성·목적·배열에 맞춰 채점하고 있습니다');
    askRecommend('vis', { seq_perm: state.chosenSeq.perm, voice: res.attrs }).then(function (data) {
      if (my !== axisToken) return;
      state.visTop3 = data.vis;
      el.visSub.textContent = '충돌 조합 ' + data.vis.excluded + '가지를 빼고 ' + data.vis.valid +
        '가지 영상 조합을 고른 음성·목적·배열에 맞춰 채점했습니다. 3위는 안 써 본 속성을 섞은 새 시도입니다.';
      renderVis();
    }).catch(function () {
      if (my !== axisToken) return;
      showAxisError(el.visList, ERR_MSG, function () { chooseVoice(res); });
    });
  }

  function renderVis() {
    el.visList.innerHTML = '';
    if (!state.visTop3) return;
    state.visTop3.cards.forEach(function (res) {
      var on = state.chosenVis && sameAttrs(state.chosenVis, res.attrs, VIS_KEYS);
      var card = document.createElement('article');
      card.className = 'res' + (res.rank === 1 ? ' rank1' : '') + (on ? ' picked' : '');
      card.innerHTML =
        '<div class="res-head">' +
          '<span class="rank">' + rankLabel(res.rank) + '</span>' +
        '</div>' +
        attrsHTML(VIS_SPEC, 'vis', res.attrs) +
        '<ul class="reasons">' + res.reasons.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' +
        '<button class="btn ' + (res.rank === 1 ? 'primary' : 'ghost') + '" type="button">' + (on ? '선택됨' : '이 영상으로 선택') + '</button>';
      card.querySelector('button').addEventListener('click', function () { chooseVis(res); });
      el.visList.appendChild(card);
    });
  }

  function chooseVis(res) {
    state.chosenVis = res.attrs;
    renderVis();
    el.visState.textContent = '선택 완료';
    renderConfirm();
    el.confirmCard.hidden = false;
    updateAxisBar();
    scrollToEl(el.confirmCard);
  }

  function sameAttrs(a, b, keys) {
    for (var i = 0; i < keys.length; i++) if (a[keys[i]] !== b[keys[i]]) return false;
    return true;
  }

  function attrsHTML(spec, kind, attrs) {
    var rows = '';
    if (kind === 'voice') {
      rows += '<div><dt>화자</dt><dd>' + esc(lbl(spec, 'persona', attrs.voice_persona)) + '</dd></div>';
      rows += '<div><dt>첫 3초</dt><dd>' + esc(lbl(spec, 'hook', attrs.voice_hook)) + '</dd></div>';
      rows += '<div><dt>속도·호흡</dt><dd>' + esc(lbl(spec, 'tempo', attrs.voice_tempo)) + '</dd></div>';
      rows += '<div><dt>배경음</dt><dd>' + esc(lbl(spec, 'bgm', attrs.voice_bgm)) + '</dd></div>';
    } else {
      rows += '<div><dt>자막</dt><dd>' + esc(lbl(spec, 'subtitle', attrs.vis_subtitle)) + '</dd></div>';
      rows += '<div><dt>화면 배치</dt><dd>' + esc(lbl(spec, 'layout', attrs.vis_layout)) + '</dd></div>';
      rows += '<div><dt>컷 안 움직임</dt><dd>' + esc(lbl(spec, 'motion', attrs.vis_motion)) + '</dd></div>';
      rows += '<div><dt>컷 전환</dt><dd>' + esc(lbl(spec, 'rhythm', attrs.vis_rhythm)) + '</dd></div>';
    }
    return '<dl class="attrs">' + rows + '</dl>';
  }

  function voiceShort(v) {
    return [lbl(VOICE_SPEC, 'persona', v.voice_persona), lbl(VOICE_SPEC, 'hook', v.voice_hook), lbl(VOICE_SPEC, 'tempo', v.voice_tempo)].join(' · ');
  }
  function visShort(v) {
    return [lbl(VIS_SPEC, 'layout', v.vis_layout), lbl(VIS_SPEC, 'subtitle', v.vis_subtitle), lbl(VIS_SPEC, 'rhythm', v.vis_rhythm)].join(' · ');
  }

  function renderConfirm() {
    if (!state.chosenSeq || !state.chosenVoice || !state.chosenVis) { el.confirmSum.innerHTML = ''; return; }
    var s = state.chosenSeq, v = state.chosenVoice, z = state.chosenVis;
    el.confirmSum.innerHTML =
      '<li><span class="cs-k">① 배열</span><span class="cs-v">' + s.perm.map(function (x) { return x + 1; }).join(' → ') + '</span>' +
        '<span class="cs-s">' + rankLabel(s.rank) + '</span></li>' +
      '<li><span class="cs-k">② 음성</span><span class="cs-v">' + esc(voiceShort(v)) + '</span>' +
        '<span class="cs-s">' + esc(lbl(VOICE_SPEC, 'bgm', v.voice_bgm)) + '</span></li>' +
      '<li><span class="cs-k">③ 영상</span><span class="cs-v">' + esc(visShort(z)) + '</span>' +
        '<span class="cs-s">' + esc(lbl(VIS_SPEC, 'motion', z.vis_motion)) + '</span></li>';
  }

  function updateAxisBar() {
    var pills = el.axisBar.querySelectorAll('.ab');
    for (var i = 0; i < pills.length; i++) {
      var k = pills[i].dataset.k;
      var done = (k === 'seq' && state.chosenSeq) || (k === 'voice' && state.chosenVoice) || (k === 'vis' && state.chosenVis);
      var active = (k === 'seq' && !state.chosenSeq) || (k === 'voice' && state.chosenSeq && !state.chosenVoice) || (k === 'vis' && state.chosenVoice && !state.chosenVis);
      pills[i].className = 'ab' + (done ? ' done' : '') + (active ? ' on' : '');
    }
  }

  /* ---------- 확정 ---------- */
  function confirmRecipe() {
    if (!(state.chosenSeq && state.chosenVoice && state.chosenVis)) return;
    var elapsedMs = Math.max(0, Math.round(performance.now() - state.step3At));
    var p = purposeObj(), ind = industryObj();
    var s = state.chosenSeq;

    var chosen = {
      id: newSessionId(),
      ts: Date.now(),
      schema: 'v2.1',
      purposeId: p.id,
      purposeName: p.name,
      industryId: ind ? ind.id : '',
      industryName: ind ? ind.name : '',
      catName: p.name,
      perm: s.perm,
      roles: s.roles.map(function (r) { return r.name; }),
      shorts: s.roles.map(function (r) { return r.short; }),
      rank: s.rank,
      elapsedSec: Math.round(elapsedMs / 100) / 10,
      thumbs: s.perm.map(function (x) { return state.cuts[x].thumb || state.cuts[x].src; }),
      voice: state.chosenVoice,
      visual: state.chosenVis,
      seqTop3: state.seqTop3.map(function (t) { return { rank: t.rank, perm: t.perm, explore: !!t.explore }; }),
      voiceTop3: state.voiceTop3.cards.map(function (t) { return { rank: t.rank, attrs: t.attrs, explore: !!t.explore }; }),
      visTop3: state.visTop3.cards.map(function (t) { return { rank: t.rank, attrs: t.attrs, explore: !!t.explore }; })
    };
    state.chosen = chosen;

    var sessions = lsGet(K_SESSIONS, []);
    sessions.unshift(chosen);
    if (sessions.length > MAX_SESSIONS) sessions = sessions.slice(0, MAX_SESSIONS);
    if (!lsSet(K_SESSIONS, sessions)) lsSet(K_SESSIONS, sessions.slice(0, 4));

    sendLog({
      event: 'array_confirmed',
      session_id: chosen.id,
      category: p.name + ' (' + (ind ? ind.name : '업종 미선택') + ')',
      cut_tags: chosen.roles.join(' > '),
      top3: JSON.stringify(buildRecipePayload(chosen)),
      chosen_order: s.perm.map(function (x) { return x + 1; }).join('>'),
      chosen_rank: String(s.rank),
      elapsed_sec: String(chosen.elapsedSec),
      ts: new Date().toISOString()
    });

    renderDone();
    showStep(4);
    scrollTop();
  }

  function buildRecipePayload(ch) {
    return {
      schema_version: 'v2.1',
      purpose: ch.purposeName,
      purpose_id: ch.purposeId,
      industry: ch.industryName,
      seq_selected: {
        rank: ch.rank,
        order: ch.perm.map(function (x) { return x + 1; }).join('>'),
        roles: ch.roles
      },
      seq_top3: ch.seqTop3.map(function (t) {
        return { rank: t.rank, order: t.perm.map(function (x) { return x + 1; }).join('>'), explore: t.explore };
      }),
      voice_selected: ch.voice,
      visual_selected: ch.visual,
      voice_top3: ch.voiceTop3,
      visual_top3: ch.visTop3
    };
  }

  /* ============================================================
     16. 4단계 — 확정 화면 · 복사
     ============================================================ */
  function copySummary(ch) {
    var lines = [];
    lines.push('[OrderCut] 영상 레시피 확정');
    lines.push('목적: ' + ch.purposeName + (ch.industryName ? ' · 업종: ' + ch.industryName : ' · 업종 미선택'));
    lines.push('컷 순서: ' + orderText(ch.perm));
    ch.perm.forEach(function (slot, i) {
      lines.push('  ' + (i + 1) + ') ' + (slot + 1) + '번 컷 · ' + ch.roles[i]);
    });
    lines.push('');
    lines.push('[음성]');
    lines.push('화자: ' + lbl(VOICE_SPEC, 'persona', ch.voice.voice_persona));
    lines.push('첫 3초: ' + lbl(VOICE_SPEC, 'hook', ch.voice.voice_hook));
    lines.push('속도·호흡: ' + lbl(VOICE_SPEC, 'tempo', ch.voice.voice_tempo));
    lines.push('배경음: ' + lbl(VOICE_SPEC, 'bgm', ch.voice.voice_bgm));
    lines.push('');
    lines.push('[영상]');
    lines.push('자막: ' + lbl(VIS_SPEC, 'subtitle', ch.visual.vis_subtitle));
    lines.push('화면 배치: ' + lbl(VIS_SPEC, 'layout', ch.visual.vis_layout));
    lines.push('컷 안 움직임: ' + lbl(VIS_SPEC, 'motion', ch.visual.vis_motion));
    lines.push('컷 전환: ' + lbl(VIS_SPEC, 'rhythm', ch.visual.vis_rhythm));
    lines.push('');
    lines.push('규격: 1080×1920 · 30fps · 음량 -14 LUFS / True Peak -1.0 dBTP');
    lines.push('추천 ' + ch.rank + '순위 채택 · 선택 ' + ch.elapsedSec + '초');
    lines.push('세션: ' + ch.id);
    return lines.join('\n');
  }

  function renderDone() {
    var ch = state.chosen;
    el.doneSub.textContent = ch.purposeName + (ch.industryName ? ' · ' + ch.industryName : '') +
      ' · 추천 ' + ch.rank + '순위 채택 · 선택 ' + ch.elapsedSec + '초';
    el.orderNums.textContent = ch.perm.map(function (x) { return x + 1; }).join(' → ');
    el.finalStrip.innerHTML = stripHTML(ch.perm, ch.roles.map(function (n, i) {
      return { name: n, short: ch.shorts[i] };
    }));
    el.finalRoles.innerHTML = ch.perm.map(function (slot, i) {
      return '<li><span class="fn">' + (i + 1) + '</span>' +
        '<span class="fr">' + ch.roles[i] + '</span>' +
        '<span class="fs">' + (slot + 1) + '번 컷</span></li>';
    }).join('');
    el.voiceTable.innerHTML =
      '<div><dt>화자</dt><dd>' + esc(lbl(VOICE_SPEC, 'persona', ch.voice.voice_persona)) + '</dd></div>' +
      '<div><dt>첫 3초</dt><dd>' + esc(lbl(VOICE_SPEC, 'hook', ch.voice.voice_hook)) + '</dd></div>' +
      '<div><dt>속도·호흡</dt><dd>' + esc(lbl(VOICE_SPEC, 'tempo', ch.voice.voice_tempo)) + '</dd></div>' +
      '<div><dt>배경음</dt><dd>' + esc(lbl(VOICE_SPEC, 'bgm', ch.voice.voice_bgm)) + '</dd></div>';
    el.visTable.innerHTML =
      '<div><dt>자막</dt><dd>' + esc(lbl(VIS_SPEC, 'subtitle', ch.visual.vis_subtitle)) + '</dd></div>' +
      '<div><dt>화면 배치</dt><dd>' + esc(lbl(VIS_SPEC, 'layout', ch.visual.vis_layout)) + '</dd></div>' +
      '<div><dt>컷 안 움직임</dt><dd>' + esc(lbl(VIS_SPEC, 'motion', ch.visual.vis_motion)) + '</dd></div>' +
      '<div><dt>컷 전환</dt><dd>' + esc(lbl(VIS_SPEC, 'rhythm', ch.visual.vis_rhythm)) + '</dd></div>';
    el.copyText.textContent = copySummary(ch);
  }

  function showStep(n) {
    el.step1.hidden = n !== 1;
    el.step2.hidden = n !== 2;
    el.step3.hidden = n !== 3;
    el.step4.hidden = n !== 4;
    el.hero.hidden = n !== 1;
  }

  /* ============================================================
     17. 전송
     ============================================================ */
  function formReady() {
    var f = window.ORDERCUT_FORM;
    return !!(f && f.action && f.entries && f.entries.event);
  }

  function queueLog(payload) {
    var q = lsGet(K_OUTBOX, []);
    q.push(payload);
    if (q.length > MAX_OUTBOX) q = q.slice(-MAX_OUTBOX);
    lsSet(K_OUTBOX, q);
  }

  function flushOutbox() {
    if (!formReady()) return;
    var q = lsGet(K_OUTBOX, []);
    if (!q.length) return;
    lsSet(K_OUTBOX, []);
    q.forEach(function (payload) {
      postForm(payload).then(function (ok) { if (!ok) queueLog(payload); });
    });
  }

  function postForm(payload) {
    var f = window.ORDERCUT_FORM;
    var body = new URLSearchParams();
    Object.keys(payload).forEach(function (key) {
      var entry = f.entries[key];
      if (!entry) return;
      var v = payload[key];
      if (v === undefined || v === null) return;
      body.append(entry, String(v));
    });
    return fetch(f.action, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body.toString()
    }).then(function () { return true; }).catch(function () { return false; });
  }

  function sendLog(payload) {
    if (!formReady()) { queueLog(payload); return Promise.resolve(false); }
    return postForm(payload).then(function (ok) {
      if (!ok) queueLog(payload);
      return ok;
    });
  }

  /* ============================================================
     18. 성과 기록 탭
     ============================================================ */
  function sessionOptions() {
    var sessions = lsGet(K_SESSIONS, []);
    el.sessionPick.innerHTML = '';
    var none = document.createElement('option');
    none.value = '';
    none.textContent = sessions.length ? '선택 안 함 (직접 입력)' : '아직 확정한 레시피가 없습니다';
    el.sessionPick.appendChild(none);
    sessions.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s.id;
      var name = s.purposeName || s.catName || '';
      o.textContent = fmtTime(s.ts) + ' · ' + String(name).split(' ')[0] + ' · ' +
        s.perm.map(function (p) { return p + 1; }).join('→');
      el.sessionPick.appendChild(o);
    });
  }

  function renderPerfList() {
    var list = lsGet(K_PERF, []);
    if (!list.length) {
      el.perfList.innerHTML = '<p class="perf-empty">아직 기록이 없습니다. 게시한 영상의 성과를 남기면 여기에 쌓입니다.</p>';
      return;
    }
    el.perfList.innerHTML = list.map(function (p) {
      var url = /^https?:\/\//.test(p.youtube_url || '') ? p.youtube_url : '';
      var sessions = lsGet(K_SESSIONS, []);
      var found = null;
      for (var i = 0; i < sessions.length; i++) if (sessions[i].id === p.session_id) found = sessions[i];
      var recipe = found && found.voice && found.visual
        ? '<br><span style="color:#6b727a">' + esc(voiceShort(found.voice)) + ' / ' + esc(lbl(VIS_SPEC, 'layout', found.visual.vis_layout)) + ' · ' + esc(lbl(VIS_SPEC, 'rhythm', found.visual.vis_rhythm)) + '</span>'
        : '';
      return '<div class="perf-item">' +
        '<div class="perf-top"><span class="tag">' + esc(p.reaction || '기록') + '</span>' +
          '<span>' + fmtTime(p.ts) + '</span>' +
          (p.channel ? '<span>· ' + esc(p.channel) + '</span>' : '') +
        '</div>' +
        '<div class="perf-main">' + (url
          ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(url) + '</a>'
          : esc(p.youtube_url || '')) +
          (p.tiktok_url ? '<br><span style="color:#6b727a">틱톡 ' + esc(p.tiktok_url) + '</span>' : '') +
          (p.session_id ? '<br><span style="color:#6b727a">' + esc(p.session_id) + (p.category ? ' · ' + esc(p.category) : '') + '</span>' : '') +
          recipe +
        '</div></div>';
    }).join('');
  }

  function submitPerf(e) {
    e.preventDefault();
    var yt = el.yt.value.trim();
    var tt = el.tt.value.trim();
    var ok = true;

    if (!/^https?:\/\/.+/.test(yt)) {
      el.ytErr.hidden = false;
      el.yt.classList.add('bad');
      ok = false;
    } else {
      el.ytErr.hidden = true;
      el.yt.classList.remove('bad');
    }
    if (!state.reaction) {
      el.reactErr.hidden = false;
      ok = false;
    } else {
      el.reactErr.hidden = true;
    }
    if (!ok) { el.perfMsg.hidden = true; return; }

    var sid = el.sessionPick.value || el.sessionManual.value.trim();
    var sessions = lsGet(K_SESSIONS, []);
    var found = null;
    for (var i = 0; i < sessions.length; i++) if (sessions[i].id === sid) found = sessions[i];

    var record = {
      ts: Date.now(),
      session_id: sid,
      channel: el.channel.value.trim(),
      youtube_url: yt,
      tiktok_url: tt,
      reaction: state.reaction,
      category: found ? found.purposeName || found.catName : '',
      chosen_order: found ? found.perm.map(function (p) { return p + 1; }).join('>') : '',
      chosen_rank: found ? found.rank : ''
    };

    var list = lsGet(K_PERF, []);
    list.unshift(record);
    if (list.length > 50) list = list.slice(0, 50);
    lsSet(K_PERF, list);

    sendLog({
      event: 'performance',
      session_id: record.session_id,
      category: record.category,
      chosen_order: record.chosen_order,
      chosen_rank: record.chosen_rank == null ? '' : String(record.chosen_rank),
      channel: record.channel,
      youtube_url: record.youtube_url,
      tiktok_url: record.tiktok_url,
      reaction: record.reaction,
      ts: new Date().toISOString()
    }).then(function (sent) {
      el.perfMsg.hidden = false;
      el.perfMsg.className = 'form-msg ' + (sent ? 'ok' : 'info');
      el.perfMsg.textContent = sent
        ? '기록을 보냈습니다. 다음 레시피를 맞추는 데 쓰입니다.'
        : '이 기기에 기록했습니다. 전송 설정이 켜지면 함께 보내집니다.';
    });

    renderPerfList();
    el.channel.value = '';
    el.yt.value = '';
    el.tt.value = '';
    state.reaction = null;
    var chips = el.reactionChips.querySelectorAll('.chip');
    for (var k = 0; k < chips.length; k++) chips[k].setAttribute('aria-checked', 'false');
    el.sessionManual.value = '';
    el.perfMsg.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* ============================================================
     19. 내보내기
     ============================================================ */
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportCsv() {
    var list = lsGet(K_PERF, []);
    if (!list.length) { toast('내보낼 성과 기록이 없습니다'); return; }
    var sessions = lsGet(K_SESSIONS, []);
    var byId = {};
    sessions.forEach(function (s) { byId[s.id] = s; });
    var head = ['기록시각', '세션ID', '채널', '유튜브주소', '틱톡주소', '반응', '목적', '업종', '배열',
      'voice_persona', 'voice_hook', 'voice_tempo', 'voice_bgm',
      'vis_subtitle', 'vis_layout', 'vis_motion', 'vis_rhythm'];
    var rows = [head.join(',')];
    list.forEach(function (p) {
      var s = byId[p.session_id] || {};
      var v = s.voice || {}, z = s.visual || {};
      rows.push([
        new Date(p.ts).toISOString(), p.session_id, p.channel, p.youtube_url, p.tiktok_url, p.reaction,
        p.category, s.industryName || '', p.chosen_order,
        v.voice_persona || '', v.voice_hook || '', v.voice_tempo || '', v.voice_bgm || '',
        z.vis_subtitle || '', z.vis_layout || '', z.vis_motion || '', z.vis_rhythm || ''
      ].map(csvCell).join(','));
    });
    download('ordercut-성과기록-' + new Date().toISOString().slice(0, 10) + '.csv',
      '\ufeff' + rows.join('\n'), 'text/csv;charset=utf-8');
    toast('CSV 파일을 내려받았습니다');
  }

  function exportJson() {
    var data = {
      app: 'OrderCut',
      schema_version: 'v2.0',
      exported_at: new Date().toISOString(),
      sessions: lsGet(K_SESSIONS, []),
      performances: lsGet(K_PERF, []),
      unsent: lsGet(K_OUTBOX, [])
    };
    download('ordercut-전체기록-' + new Date().toISOString().slice(0, 10) + '.json',
      JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
    toast('JSON 파일을 내려받았습니다');
  }

  /* ============================================================
     20. 탭 · 설치
     ============================================================ */
  function switchTab(name) {
    var isOrder = name === 'order';
    el.viewOrder.hidden = !isOrder;
    el.viewPerf.hidden = isOrder;
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].dataset.tab === name;
      tabs[i].classList.toggle('active', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (!isOrder) { sessionOptions(); renderPerfList(); }
    scrollTop();
  }

  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    el.installBtn.hidden = false;
  });
  window.addEventListener('appinstalled', function () {
    el.installBtn.hidden = true;
    toast('홈 화면에 추가되었습니다');
  });
  el.installBtn.addEventListener('click', function () {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt = null;
      el.installBtn.hidden = true;
      return;
    }
    toast('브라우저 메뉴에서 ‘홈 화면에 추가’를 눌러 주세요', 3200);
  });

  /* ============================================================
     21. 이벤트
     ============================================================ */
  el.toStep2.addEventListener('click', function () {
    if (!state.purposeId) return;
    renderCutGrid(true);
    showStep(2);
    scrollTop();
  });
  el.backTo1.addEventListener('click', function () { showStep(1); scrollTop(); });
  el.backTo2.addEventListener('click', function () {
    if (state.chosenVoice || state.chosenVis) {
      state.chosenVoice = null;
      state.chosenVis = null;
      state.voiceTop3 = null;
      state.visTop3 = null;
      el.axisVoice.hidden = true;
      el.axisVis.hidden = true;
      el.confirmCard.hidden = true;
      el.seqPicked.hidden = true;
      el.voicePicked.hidden = true;
      el.voiceState.textContent = '대기';
      el.visState.textContent = '대기';
      el.seqState.textContent = state.chosenSeq ? '선택 완료' : '고르는 중';
      updateAxisBar();
      if (state.chosenSeq) renderSeq();
    }
    showStep(2);
    scrollTop();
  });
  el.sampleBtn.addEventListener('click', fillSamples);
  el.toResult.addEventListener('click', function () {
    if (el.toResult.disabled) return;
    startStep3();
  });
  el.confirmBtn.addEventListener('click', confirmRecipe);

  el.copyBtn.addEventListener('click', function () {
    var text = el.copyText.textContent;
    function done() { toast('복사했습니다. 편집할 때 붙여넣으세요'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); });
    } else { fallbackCopy(text); }
  });
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('복사했습니다'); }
    catch (e) { toast('복사가 안 되면 길게 눌러 선택하세요', 3000); }
    document.body.removeChild(ta);
  }

  el.newVideo.addEventListener('click', function () {
    state.cuts = [null, null, null, null, null];
    state.seqTop3 = null; state.voiceTop3 = null; state.visTop3 = null;
    state.chosenSeq = null; state.chosenVoice = null; state.chosenVis = null;
    state.chosen = null;
    renderCutGrid(false);
    showStep(1);
    scrollTop();
  });
  el.goPerf.addEventListener('click', function () {
    switchTab('perf');
    if (state.chosen) {
      sessionOptions();
      el.sessionPick.value = state.chosen.id;
      state.perfSessionId = state.chosen.id;
    }
  });

  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () { switchTab(t.dataset.tab); });
  });

  el.sessionPick.addEventListener('change', function () {
    state.perfSessionId = el.sessionPick.value;
    el.sessionManual.hidden = !!el.sessionPick.value;
  });
  el.reactionChips.addEventListener('click', function (e) {
    var btn = e.target.closest('.chip');
    if (!btn) return;
    state.reaction = btn.dataset.v;
    var chips = el.reactionChips.querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) chips[i].setAttribute('aria-checked', chips[i] === btn ? 'true' : 'false');
    el.reactErr.hidden = true;
  });
  el.perfForm.addEventListener('submit', submitPerf);
  el.exportCsv.addEventListener('click', exportCsv);
  el.exportJson.addEventListener('click', exportJson);

  /* ============================================================
     22. 시작
     ============================================================ */
  renderPurposes();
  renderIndustries();
  renderCutGrid(false);
  sessionOptions();
  renderPerfList();
  flushOutbox();
  warmApi();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/ordercut/sw.js', { scope: '/ordercut/' }).catch(function () {});
    });
  }

  /* 검증용 훅 (채점 함수는 서버에만 있으므로 여기에 없습니다) */
  window.__oc = {
    state: state, PURPOSES: PURPOSES, INDUSTRIES: INDUSTRIES, VOICE_SPEC: VOICE_SPEC, VIS_SPEC: VIS_SPEC,
    askRecommend: askRecommend, apiBase: apiBase, biasPayload: biasPayload,
    fillSamples: fillSamples, confirmRecipe: confirmRecipe, buildRecipePayload: buildRecipePayload,
    showStep: showStep, formReady: formReady, copySummary: copySummary
  };
})();
