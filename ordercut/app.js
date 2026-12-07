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
        { name: '매장 첫인상', short: '첫인상', hook: 9, close: 3, beat: 3, kind: 'hook', tags: ['space'], closeWhy: '매장 인상을 남깁니다' },
        { name: '대표 메뉴·상품', short: '대표', hook: 7, close: 4, beat: 4, kind: 'body', tags: ['product'], closeWhy: '대표 메뉴를 다시 보여 줍니다' },
        { name: '공간·분위기', short: '분위기', hook: 5, close: 4, beat: 5, kind: 'body', tags: ['space'], closeWhy: '머물고 싶은 분위기를 남깁니다' },
        { name: '손님 반응·현장', short: '현장', hook: 6, close: 5, beat: 6, kind: 'body', tags: ['buzz'], closeWhy: '사람이 찾는 곳임을 보여 줍니다' },
        { name: '오시는 길·간판', short: '위치', hook: 2, close: 10, beat: 1, kind: 'close', tags: ['loc'], closeWhy: '찾아오는 길까지 남겨 망설임을 줄입니다' }
      ]
    },
    {
      id: 'sell', emoji: '🛒', name: '상품 판매형', short: '상품 판매',
      desc: '상품을 바로 사게 하는 영상', goal: '구매·주문·문의',
      roles: [
        { name: '완성·사용 장면', short: '완성', hook: 10, close: 4, beat: 4, kind: 'hook', tags: ['finish', 'product'], closeWhy: '완성된 모습을 다시 남깁니다' },
        { name: '개봉·구성', short: '구성', hook: 7, close: 3, beat: 2, kind: 'body', tags: ['detail'], closeWhy: '구성을 남깁니다' },
        { name: '사용·조리 과정', short: '과정', hook: 6, close: 4, beat: 3, kind: 'body', tags: ['process'], closeWhy: '쓰는 방법을 남깁니다' },
        { name: '가격·혜택', short: '가격', hook: 3, close: 10, beat: 6, kind: 'close', tags: ['price'], closeWhy: '가격과 혜택을 마지막에 확실히 남깁니다' },
        { name: '구매·배송 안내', short: '구매', hook: 2, close: 9, beat: 2, kind: 'close', tags: ['order'], closeWhy: '구매 방법과 배송을 남깁니다' }
      ]
    },
    {
      id: 'proof', emoji: '✨', name: '전후 입증형', short: '전후 입증',
      desc: '전후 차이를 증명하는 영상', goal: '신뢰·예약',
      roles: [
        { name: '전후 비교', short: '전후', hook: 10, close: 4, beat: 4, kind: 'hook', tags: ['proof'], closeWhy: '달라진 모습을 다시 보여 줍니다' },
        { name: '고치기 전 문제', short: '문제', hook: 6, close: 3, beat: 2, kind: 'body', tags: ['problem'], closeWhy: '문제를 되짚어 줍니다' },
        { name: '작업·해결 과정', short: '과정', hook: 6, close: 4, beat: 3, kind: 'body', tags: ['process'], closeWhy: '해결 과정을 남깁니다' },
        { name: '결과 디테일', short: '결과', hook: 5, close: 7, beat: 5, kind: 'body', tags: ['result'], closeWhy: '결과의 디테일을 남깁니다' },
        { name: '비용·예약 안내', short: '비용', hook: 2, close: 10, beat: 2, kind: 'close', tags: ['price', 'order'], closeWhy: '비용과 예약 방법을 남겨 문의를 유도합니다' }
      ]
    },
    {
      id: 'trust', emoji: '📋', name: '정보·신뢰형', short: '정보·신뢰',
      desc: '과정과 근거로 믿게 하는 영상', goal: '신뢰·상담',
      roles: [
        { name: '신뢰 포인트', short: '신뢰', hook: 8, close: 5, beat: 3, kind: 'hook', tags: ['trust'], closeWhy: '믿을 이유를 남깁니다' },
        { name: '과정·원리 설명', short: '원리', hook: 6, close: 4, beat: 4, kind: 'body', tags: ['process'], closeWhy: '어떻게 하는지 남깁니다' },
        { name: '시설·장비·자격', short: '시설', hook: 5, close: 5, beat: 5, kind: 'body', tags: ['facility'], closeWhy: '갖춘 시설을 남깁니다' },
        { name: '후기·사례', short: '후기', hook: 7, close: 6, beat: 4, kind: 'body', tags: ['case'], closeWhy: '다른 손님의 사례를 남깁니다' },
        { name: '상담·위치 안내', short: '상담', hook: 2, close: 9, beat: 1, kind: 'close', tags: ['loc', 'contact'], closeWhy: '상담 방법과 위치를 남깁니다' }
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
        { name: '완성 클로즈업', short: '완성', hook: 9, close: 4, beat: 2, kind: 'hook', tags: ['finish', 'product'], closeWhy: '먹고 싶은 마음을 끝까지 남깁니다' },
        { name: '먹는·자르는 장면', short: '먹방', hook: 8, close: 3, beat: 3, kind: 'body', tags: ['process', 'buzz'], closeWhy: '먹는 순간을 보여 줍니다' },
        { name: '메뉴·가격', short: '가격', hook: 3, close: 10, beat: 5, kind: 'close', tags: ['price'], closeWhy: '가격 확인과 방문 결정을 유도합니다' },
        { name: '분위기', short: '분위기', hook: 6, close: 4, beat: 4, kind: 'body', tags: ['space'], closeWhy: '매장 분위기를 남깁니다' },
        { name: '간판·위치', short: '위치', hook: 2, close: 9, beat: 1, kind: 'close', tags: ['loc'], closeWhy: '찾아오는 길까지 남겨 망설임을 줄입니다' }
      ]
    },
    {
      id: 'beauty', emoji: '💇', name: '뷰티 · 헬스 · 병의원',
      roles: [
        { name: '결과·전후 비교', short: '결과', hook: 10, close: 4, beat: 4, kind: 'hook', tags: ['proof', 'result'], closeWhy: '달라진 모습을 다시 한 번 보여 줍니다' },
        { name: '케어·시술 장면', short: '시술', hook: 7, close: 3, beat: 3, kind: 'body', tags: ['process'], closeWhy: '관리 과정을 남깁니다' },
        { name: '시설·디테일', short: '시설', hook: 5, close: 5, beat: 5, kind: 'body', tags: ['facility', 'space'], closeWhy: '매장의 청결함을 남깁니다' },
        { name: '가격·혜택', short: '가격', hook: 3, close: 10, beat: 6, kind: 'close', tags: ['price'], closeWhy: '가격과 혜택을 보여 예약을 유도합니다' },
        { name: '간판·위치', short: '위치', hook: 2, close: 8, beat: 1, kind: 'close', tags: ['loc'], closeWhy: '매장 위치를 남겨 예약 전 망설임을 줄입니다' }
      ]
    },
    {
      id: 'repair', emoji: '🔧', name: '수리 · 청소 · 시공 · 학원',
      roles: [
        { name: '해결 전·후', short: '전후', hook: 10, close: 3, beat: 3, kind: 'hook', tags: ['proof'], closeWhy: '해결된 모습을 남깁니다' },
        { name: '작업하는 손', short: '작업', hook: 7, close: 3, beat: 2, kind: 'body', tags: ['process'], closeWhy: '손끝의 일을 남깁니다' },
        { name: '신뢰 포인트', short: '신뢰', hook: 5, close: 6, beat: 4, kind: 'body', tags: ['trust'], closeWhy: '믿을 수 있는 이유를 남깁니다' },
        { name: '비용·시간', short: '비용', hook: 3, close: 9, beat: 5, kind: 'close', tags: ['price', 'order'], closeWhy: '비용과 시간을 확정해 문의를 유도합니다' },
        { name: '명함·위치', short: '명함', hook: 2, close: 9, beat: 1, kind: 'close', tags: ['loc', 'contact'], closeWhy: '연락처와 위치를 남겨 바로 문의하게 합니다' }
      ]
    },
    {
      id: 'retail', emoji: '🛍️', name: '소매매장 · 꽃 · 반려동물',
      roles: [
        { name: '대표 상품', short: '상품', hook: 9, close: 4, beat: 2, kind: 'hook', tags: ['product', 'finish'], closeWhy: '대표 상품을 한 번 더 남깁니다' },
        { name: '진열·공간감', short: '진열', hook: 6, close: 4, beat: 4, kind: 'body', tags: ['space'], closeWhy: '매장 공간을 남깁니다' },
        { name: '추천 디테일', short: '추천', hook: 7, close: 5, beat: 3, kind: 'body', tags: ['detail', 'trust'], closeWhy: '추천 이유를 남깁니다' },
        { name: '가격·이벤트', short: '가격', hook: 3, close: 10, beat: 5, kind: 'close', tags: ['price'], closeWhy: '가격과 이벤트로 매장 방문을 유도합니다' },
        { name: '간판·위치', short: '위치', hook: 2, close: 8, beat: 1, kind: 'close', tags: ['loc'], closeWhy: '매장 위치를 남겨 방문 결정을 돕습니다' }
      ]
    },
    {
      id: 'seller', emoji: '📦', name: '온라인 상품 판매 (셀러)',
      roles: [
        { name: '사용·조리 결과', short: '완성', hook: 10, close: 4, beat: 4, kind: 'hook', tags: ['finish', 'result'], closeWhy: '완성된 모습을 다시 남깁니다' },
        { name: '개봉·구성', short: '개봉', hook: 7, close: 3, beat: 2, kind: 'body', tags: ['detail'], closeWhy: '구성을 남깁니다' },
        { name: '손 크기·단면', short: '크기', hook: 6, close: 5, beat: 3, kind: 'body', tags: ['detail', 'proof'], closeWhy: '실제 크기를 남깁니다' },
        { name: '사용 과정', short: '과정', hook: 6, close: 4, beat: 3, kind: 'body', tags: ['process'], closeWhy: '쓰는 방법을 남깁니다' },
        { name: '가격·구매 안내', short: '구매', hook: 3, close: 10, beat: 5, kind: 'close', tags: ['price', 'order'], closeWhy: '가격과 구매 방법을 남겨 주문을 유도합니다' }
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
  function hasTag(role, t) {
    return !!(role && role.tags && role.tags.indexOf(t) >= 0);
  }
  function permute5() {
    var out = [], a = [0, 1, 2, 3, 4];
    (function rec(cur, rest) {
      if (!rest.length) { out.push(cur.slice()); return; }
      for (var i = 0; i < rest.length; i++) {
        var next = rest.slice(0, i).concat(rest.slice(i + 1));
        rec(cur.concat([rest[i]]), next);
      }
    })([], a);
    return out;
  }
  var ALL_PERMS = permute5();

  /* ============================================================
     8. 배열(순서) 채점 — 120순열 · 목적 가중 · 1·2위 안정 + 3위 탐색
     ============================================================ */
  function seqPurposeBonus(r, pid) {
    var b = 0, i;
    if (pid === 'visit') {
      if (hasTag(r[3], 'loc') || hasTag(r[4], 'loc')) b += 2.4;
      if (hasTag(r[0], 'space') || hasTag(r[1], 'space')) b += 1.6;
      if (hasTag(r[3], 'buzz')) b += 1.0;
    } else if (pid === 'sell') {
      if (hasTag(r[4], 'price')) b += 2.6;
      if (hasTag(r[4], 'order')) b += 1.2;
      if (hasTag(r[0], 'product') || hasTag(r[0], 'finish')) b += 1.8;
      for (i = 1; i < 4; i++) if (hasTag(r[i], 'process')) b += 0.6;
    } else if (pid === 'proof') {
      if (hasTag(r[0], 'proof')) b += 3.0;
      if (hasTag(r[1], 'problem')) b += 1.2;
      if (hasTag(r[3], 'result')) b += 1.4;
    } else if (pid === 'trust') {
      var trustHit = false, procHit = false;
      for (i = 0; i < 3; i++) if (hasTag(r[i], 'trust') || hasTag(r[i], 'facility')) trustHit = true;
      for (i = 1; i < 4; i++) if (hasTag(r[i], 'process') || hasTag(r[i], 'case')) procHit = true;
      if (trustHit) b += 2.0;
      if (procHit) b += 1.0;
    }
    return b;
  }

  function scoreOf(r, pid) {
    var s = 8;
    s += r[0].hook * 3.4;
    s += r[4].close * 3.0;
    s += r[1].hook * 0.8;
    var flow = 0;
    for (var i = 0; i < 4; i++) {
      var d = r[i + 1].beat - r[i].beat;
      flow += d > 0 ? 1 : (d === 0 ? 0.35 : 0);
    }
    s += flow * 3.5;
    for (var j = 0; j < 4; j++) {
      if (r[j].kind === 'close') {
        var exempt = (j === 3 && r[4].close >= 9);
        if (!exempt) s -= 3.5;
      }
    }
    if (r[4].kind !== 'close') s -= 5;
    for (var k = 2; k < 5; k++) {
      if (r[k].hook >= 8) s -= (k - 1) * 2.5;
    }
    s += seqPurposeBonus(r, pid);
    return s;
  }

  function invCount(r) {
    var n = 0;
    for (var i = 0; i < 5; i++) for (var j = i + 1; j < 5; j++) if (r[i].beat > r[j].beat) n++;
    return n;
  }

  function byScore(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    if (a.inv !== b.inv) return a.inv - b.inv;
    return a.key < b.key ? -1 : 1;
  }

  function fitIn(list, mn, mx) {
    var span = mx - mn || 1;
    list.forEach(function (x) {
      x.fit = Math.max(1, Math.min(99, Math.round(56 + 43 * (x.score - mn) / span)));
    });
  }

  function buildSeq(rolesBySlot, pid) {
    var list = ALL_PERMS.map(function (perm) {
      var roles = perm.map(function (slot) { return rolesBySlot[slot]; });
      return { perm: perm, roles: roles, score: scoreOf(roles, pid), inv: invCount(roles), key: perm.join('-') };
    });
    list.sort(byScore);
    fitIn(list, list[list.length - 1].score, list[0].score);

    var r1 = list[0], r2 = list[1], r3 = null, i;
    for (i = 2; i < list.length; i++) {
      if (list[i].perm[0] !== r1.perm[0] && list[i].perm[0] !== r2.perm[0]) { r3 = list[i]; break; }
    }
    if (!r3) {
      for (i = 2; i < list.length; i++) {
        if (list[i].perm[0] !== r1.perm[0]) { r3 = list[i]; break; }
      }
    }
    if (!r3) r3 = list[2];

    return [r1, r2, r3].map(function (x, idx) {
      return {
        rank: idx + 1,
        perm: x.perm,
        roles: x.roles,
        score: x.fit,
        explore: idx === 2,
        reasons: seqReasons(x.roles, idx === 2, x.perm, r1.perm)
      };
    });
  }

  function seqReasons(r, explore, perm, firstPerm) {
    var out = [];
    if (explore) {
      out.push('1·2위는 ‘' + (firstPerm[0] + 1) + '번 컷’으로 시작합니다. 이 안은 첫 컷을 ‘' + (perm[0] + 1) + '번 컷’으로 바꾼 새로운 시도입니다.');
    }
    out.push(r[0].hook >= 8
      ? '첫 컷 ‘' + r[0].name + '’' + ro(r[0].name) + ' 3초 안에 시선을 잡습니다.'
      : '첫 컷 ‘' + r[0].name + '’' + ro(r[0].name) + ' 무엇을 하는 곳인지 바로 보여 줍니다.');
    var rising = r[1].beat <= r[2].beat && r[2].beat <= r[3].beat;
    out.push(rising
      ? '2~4번은 ‘' + r[1].short + ' → ' + r[2].short + ' → ' + r[3].short + '’ 순서로 장면이 자연스럽게 쌓입니다.'
      : '2~4번은 ‘' + r[1].short + ' → ' + r[2].short + ' → ' + r[3].short + '’ 순서로 중간에 장면을 크게 바꿔 지루할 틈을 줄입니다.');
    out.push('마지막 ‘' + r[4].name + '’' + ro(r[4].name) + ' ' + r[4].closeWhy + '.');
    return out;
  }

  /* ============================================================
     9. D+3 성과 가중치 (이 기기에 쌓인 확정·성과 기록에서)
     ============================================================ */
  function buildBias() {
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
  function biasOf(store, key, value) {
    var cell = store[key + '|' + value];
    if (!cell || !cell.n) return 0;
    return Math.max(-2.5, Math.min(2.5, (cell.sum / cell.n) * 2.2));
  }

  /* ============================================================
     10. 음성 채점 — 180조합 · 충돌 제외 · 1·2위 안정 + 3위 탐색
     ============================================================ */
  function voiceBlocked(c) {
    if (c.voice_persona === '아나운서' && c.voice_hook === '반전·속삭임') return '아나운서 톤과 속삭임은 어울리지 않습니다';
    if ((c.voice_persona === '중년남성' || c.voice_persona === '아나운서') && c.voice_tempo === '1.20x_압축(0s)') return '고속 발성에서 발음이 뭉개집니다';
    if ((c.voice_hook === '차분·검증' || c.voice_hook === '반전·속삭임') && c.voice_tempo === '1.20x_압축(0s)') return '차분한 톤이 급해져 신뢰감이 깨집니다';
    if (c.voice_hook === '반전·속삭임' && c.voice_bgm === '경쾌·리듬(-22dB)') return '속삭임이 배경음에 묻힙니다';
    return '';
  }

  function voiceCombos() {
    var out = [], excluded = 0, total = 0;
    VOICE_SPEC.persona.opts.forEach(function (p) {
      VOICE_SPEC.hook.opts.forEach(function (h) {
        VOICE_SPEC.tempo.opts.forEach(function (t) {
          VOICE_SPEC.bgm.opts.forEach(function (b) {
            total++;
            var c = { voice_persona: p.v, voice_hook: h.v, voice_tempo: t.v, voice_bgm: b.v };
            if (voiceBlocked(c)) { excluded++; return; }
            out.push(c);
          });
        });
      });
    });
    return { list: out, excluded: excluded, total: total };
  }

  function voicePurposeScore(c, pid) {
    var s = 0;
    if (pid === 'visit') {
      if (c.voice_persona === '청년여성') s += 1.4;
      else if (c.voice_persona === '중년여성') s += 0.8;
      if (c.voice_hook === '질문·공감') s += 3.0;
      else if (c.voice_hook === '결론·혜택직구') s += 1.0;
      if (c.voice_tempo === '1.10x_경쾌(0.15s)') s += 1.6;
      else if (c.voice_tempo === '1.20x_압축(0s)') s += 0.6;
      if (c.voice_bgm === '경쾌·리듬(-22dB)') s += 2.0;
      else if (c.voice_bgm === '차분·감성(-22dB)') s += 0.4;
    } else if (pid === 'sell') {
      if (c.voice_persona === '청년여성' || c.voice_persona === '청년남성') s += 1.0;
      if (c.voice_hook === '결론·혜택직구') s += 3.4;
      else if (c.voice_hook === '질문·공감') s += 1.2;
      if (c.voice_tempo === '1.20x_압축(0s)') s += 2.0;
      else if (c.voice_tempo === '1.10x_경쾌(0.15s)') s += 1.2;
      if (c.voice_bgm === '경쾌·리듬(-22dB)') s += 1.6;
    } else if (pid === 'proof') {
      if (c.voice_persona === '청년여성') s += 0.8;
      if (c.voice_hook === '반전·속삭임') s += 2.6;
      else if (c.voice_hook === '결론·혜택직구') s += 1.4;
      if (c.voice_tempo === '1.00x_여유(0.3s)') s += 1.2;
      else if (c.voice_tempo === '1.10x_경쾌(0.15s)') s += 0.8;
      if (c.voice_bgm === '무BGM') s += 1.6;
      else if (c.voice_bgm === '차분·감성(-22dB)') s += 0.8;
    } else if (pid === 'trust') {
      if (c.voice_persona === '아나운서') s += 2.2;
      else if (c.voice_persona === '중년남성') s += 1.8;
      else if (c.voice_persona === '중년여성') s += 1.2;
      if (c.voice_hook === '차분·검증') s += 3.4;
      if (c.voice_tempo === '1.00x_여유(0.3s)') s += 1.8;
      else if (c.voice_tempo === '1.10x_경쾌(0.15s)') s += 0.4;
      if (c.voice_bgm === '차분·감성(-22dB)') s += 2.2;
      else if (c.voice_bgm === '무BGM') s += 0.8;
    }
    return s;
  }

  function voiceArrayScore(c, roles) {
    if (!roles) return 0;
    var b = 0, closeCount = 0, i;
    for (i = 0; i < 5; i++) if (roles[i].kind === 'close') closeCount++;
    if (closeCount >= 2 && c.voice_hook === '결론·혜택직구') b += 1.4;
    if (roles[0].hook >= 9 && c.voice_hook === '질문·공감') b += 1.0;
    if (roles[0].hook <= 3 && c.voice_hook === '결론·혜택직구') b += 1.2;
    if (roles[4].kind === 'close' && c.voice_tempo === '1.10x_경쾌(0.15s)') b += 0.6;
    return b;
  }

  function newMixValues(c, a, b, keys) {
    var out = [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (c[k] !== a[k] && c[k] !== b[k]) out.push(k);
    }
    return out;
  }

  function buildVoice(pid, roles) {
    var set = voiceCombos();
    var bias = buildBias();
    var scored = set.list.map(function (c) {
      var s = 10 + voicePurposeScore(c, pid) + voiceArrayScore(c, roles);
      s += biasOf(bias.voice, 'voice_persona', c.voice_persona);
      s += biasOf(bias.voice, 'voice_hook', c.voice_hook);
      s += biasOf(bias.voice, 'voice_tempo', c.voice_tempo);
      s += biasOf(bias.voice, 'voice_bgm', c.voice_bgm);
      return { c: c, score: s };
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    fitIn(scored, scored[scored.length - 1].score, scored[0].score);

    var r1 = scored[0], r2 = scored[1], r3 = null, i;
    for (i = 2; i < scored.length; i++) {
      if (newMixValues(scored[i].c, r1.c, r2.c, VOICE_KEYS).length) { r3 = scored[i]; break; }
    }
    if (!r3) r3 = scored[2];

    var cards = [r1, r2, r3].map(function (x, idx) {
      var mix = idx === 2 ? newMixValues(x.c, r1.c, r2.c, VOICE_KEYS) : null;
      return {
        rank: idx + 1,
        attrs: x.c,
        score: x.fit,
        explore: idx === 2,
        mix: mix,
        reasons: voiceReasons(x.c, pid, roles, mix, idx === 2)
      };
    });
    return { cards: cards, excluded: set.excluded, total: set.total, valid: set.total - set.excluded };
  }

  var PERSONA_NOTE = {
    '청년여성': '밝고 또렷한 20~30대 여성 목소리로 짧은 문장을 살립니다',
    '청년남성': '힘 있고 빠른 20~30대 남성 목소리로 추진력을 줍니다',
    '중년남성': '낮고 안정된 40~60대 남성 목소리로 신뢰를 줍니다',
    '중년여성': '차분하고 정다운 40~60대 여성 목소리로 편안하게 합니다',
    '아나운서': '또박또박한 아나운서 톤으로 정보를 정확히 전합니다'
  };
  var HOOK_NOTE = {
    '질문·공감': '손님이 자기 일처럼 느끼는 질문으로 시작합니다',
    '결론·혜택직구': '혜택을 첫 문장에 바로 꺼내 스크롤을 붙잡습니다',
    '차분·검증': '숫자와 근거를 차분히 말해 믿음을 먼저 쌓습니다',
    '반전·속삭임': '결과를 살짝만 보여 줘 끝까지 보게 만듭니다'
  };
  var TEMPO_NOTE = {
    '1.00x_여유(0.3s)': '1.0배속으로 문장 사이 0.3초를 쉬어 또박또박 들립니다',
    '1.10x_경쾌(0.15s)': '1.1배속에 0.15초 호흡으로 지루할 틈 없이 넘깁니다',
    '1.20x_압축(0s)': '1.2배속으로 쉼 없이 몰아 5컷을 짧게 압축합니다'
  };
  var BGM_NOTE = {
    '무BGM': '배경음 없이 목소리와 현장음만 남겨 발음과 신뢰를 지킵니다',
    '경쾌·리듬(-22dB)': '경쾌한 리듬을 음성보다 22dB 낮게 깔아 발음을 가리지 않습니다',
    '차분·감성(-22dB)': '차분한 감성을 22dB 낮게 깔아 정보에 집중하게 합니다'
  };

  function voiceReasons(c, pid, roles, mix, explore) {
    var out = [];
    if (explore) {
      var names = (mix || []).map(function (k) {
        if (k === 'voice_persona') return '화자';
        if (k === 'voice_hook') return '첫 3초';
        if (k === 'voice_tempo') return '속도';
        return '배경음';
      });
      var nv = names.join('·') || '속성';
      out.push('앞의 두 후보에 없던 ' + nv + eul(nv) + ' 섞어 본 새 시도입니다.');
    }
    out.push('첫 3초 ‘' + lbl(VOICE_SPEC, 'hook', c.voice_hook) + '’ — ' + HOOK_NOTE[c.voice_hook] + '.');
    out.push('화자 ‘' + lbl(VOICE_SPEC, 'persona', c.voice_persona) + '’ — ' + PERSONA_NOTE[c.voice_persona] + '. ' + TEMPO_NOTE[c.voice_tempo] + '.');
    out.push('배경음은 ' + BGM_NOTE[c.voice_bgm] + '.');
    if (roles) {
      var closeCount = 0;
      for (var i = 0; i < 5; i++) if (roles[i].kind === 'close') closeCount++;
      if (closeCount >= 2 && c.voice_hook === '결론·혜택직구') out.push('5컷에 가격·위치처럼 결정을 돕는 컷이 많아, 결론을 먼저 말하는 편이 이탈을 줄입니다.');
      else if (roles[0].hook <= 3 && c.voice_hook === '결론·혜택직구') out.push('첫 컷이 조용한 편이라 말로 먼저 혜택을 잡아 주는 편이 좋습니다.');
      else if (roles[0].hook >= 9 && c.voice_hook === '질문·공감') out.push('첫 컷의 장면이 강해 질문으로 한 번 더 붙잡아도 힘이 빠지지 않습니다.');
    }
    return out;
  }

  /* ============================================================
     11. 영상 채점 — 180조합 · 충돌 제외 · 음성 연동 · 3위 탐색
     ============================================================ */
  function visBlocked(c) {
    if (c.vis_layout === '분할비교(전→후)' && c.vis_motion !== '정지·미세호흡') return '분할 비교는 비교 대상이 흔들리지 않게 정지·미세 호흡만 씁니다';
    if (c.vis_subtitle === '순차리듬' && c.vis_rhythm === '빠른컷(1.5~2.5s+플래시/줌)') return '순차 자막은 컷이 2.5초 이상일 때만 읽힙니다';
    return '';
  }

  function visCombos() {
    var out = [], excluded = 0, total = 0;
    VIS_SPEC.subtitle.opts.forEach(function (s) {
      VIS_SPEC.layout.opts.forEach(function (l) {
        VIS_SPEC.motion.opts.forEach(function (m) {
          VIS_SPEC.rhythm.opts.forEach(function (r) {
            total++;
            var c = { vis_subtitle: s.v, vis_layout: l.v, vis_motion: m.v, vis_rhythm: r.v };
            if (visBlocked(c)) { excluded++; return; }
            out.push(c);
          });
        });
      });
    });
    return { list: out, excluded: excluded, total: total };
  }

  function visPurposeScore(c, pid) {
    var s = 0;
    if (pid === 'visit') {
      if (c.vis_layout === '풀스크린(9:16)') s += 1.6;
      else if (c.vis_layout === '상단제목바+중앙실사') s += 0.8;
      if (c.vis_subtitle === '상단고정+하단요약') s += 1.4;
      if (c.vis_motion === '가로·세로팬') s += 1.2;
      if (c.vis_rhythm === '중간컷(2.5~3.5s+깔끔컷)') s += 0.8;
    } else if (pid === 'sell') {
      if (c.vis_subtitle === '키워드강조') s += 3.0;
      if (c.vis_motion === '점진줌인') s += 1.8;
      if (c.vis_rhythm === '빠른컷(1.5~2.5s+플래시/줌)') s += 2.0;
      if (c.vis_layout === '상단제목바+중앙실사') s += 0.8;
    } else if (pid === 'proof') {
      if (c.vis_layout === '분할비교(전→후)') s += 4.2;
      if (c.vis_subtitle === '상단고정+하단요약') s += 1.4;
      if (c.vis_rhythm === '중간컷(2.5~3.5s+깔끔컷)') s += 0.8;
    } else if (pid === 'trust') {
      if (c.vis_subtitle === '순차리듬') s += 2.4;
      if (c.vis_layout === '상단제목바+중앙실사') s += 2.0;
      if (c.vis_motion === '정지·미세호흡') s += 2.0;
      if (c.vis_rhythm === '안정컷(3.5s++페이드)') s += 1.8;
    }
    return s;
  }

  function visVoiceScore(c, v) {
    if (!v) return 0;
    var b = 0;
    var fast = (v.voice_tempo === '1.20x_압축(0s)' || v.voice_hook === '결론·혜택직구');
    var calm = (v.voice_tempo === '1.00x_여유(0.3s)' || v.voice_hook === '차분·검증' || v.voice_hook === '반전·속삭임');
    var bright = (v.voice_tempo === '1.10x_경쾌(0.15s)');
    if (fast) {
      if (c.vis_rhythm === '빠른컷(1.5~2.5s+플래시/줌)') b += 2.0;
      if (c.vis_motion === '점진줌인') b += 1.4;
      if (c.vis_subtitle === '키워드강조') b += 1.6;
    }
    if (calm) {
      if (c.vis_rhythm === '안정컷(3.5s++페이드)') b += 2.0;
      if (c.vis_motion === '정지·미세호흡' || c.vis_motion === '점진줌아웃') b += 1.2;
    }
    if (bright) {
      if (c.vis_rhythm === '중간컷(2.5~3.5s+깔끔컷)') b += 1.4;
      else if (c.vis_rhythm === '빠른컷(1.5~2.5s+플래시/줌)') b += 0.8;
    }
    return b;
  }

  function visArrayScore(c, roles) {
    if (!roles) return 0;
    var b = 0;
    if (roles[0].hook >= 9 && c.vis_motion === '초반1.5초펀치') b += 1.2;
    if (roles[0].kind === 'close' && c.vis_subtitle === '키워드강조') b += 1.4;
    if (roles[4].kind === 'close' && c.vis_subtitle === '상단고정+하단요약') b += 0.6;
    return b;
  }

  function buildVis(pid, voice, roles) {
    var set = visCombos();
    var bias = buildBias();
    var scored = set.list.map(function (c) {
      var s = 10 + visPurposeScore(c, pid) + visVoiceScore(c, voice) + visArrayScore(c, roles);
      s += biasOf(bias.vis, 'vis_subtitle', c.vis_subtitle);
      s += biasOf(bias.vis, 'vis_layout', c.vis_layout);
      s += biasOf(bias.vis, 'vis_motion', c.vis_motion);
      s += biasOf(bias.vis, 'vis_rhythm', c.vis_rhythm);
      return { c: c, score: s };
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    fitIn(scored, scored[scored.length - 1].score, scored[0].score);

    var r1 = scored[0], r2 = scored[1], r3 = null, i;
    for (i = 2; i < scored.length; i++) {
      if (newMixValues(scored[i].c, r1.c, r2.c, VIS_KEYS).length) { r3 = scored[i]; break; }
    }
    if (!r3) r3 = scored[2];

    var cards = [r1, r2, r3].map(function (x, idx) {
      var mix = idx === 2 ? newMixValues(x.c, r1.c, r2.c, VIS_KEYS) : null;
      return {
        rank: idx + 1,
        attrs: x.c,
        score: x.fit,
        explore: idx === 2,
        mix: mix,
        reasons: visReasons(x.c, pid, voice, roles, mix, idx === 2)
      };
    });
    return { cards: cards, excluded: set.excluded, total: set.total, valid: set.total - set.excluded };
  }

  var SUB_NOTE = {
    '상단고정+하단요약': '상단에 무엇인지 고정하고 하단에 한 줄 요약을 붙여 정보를 놓치지 않게 합니다',
    '키워드강조': '가격·혜택 키워드만 크게 튀게 해 눈이 먼저 걸리게 합니다',
    '순차리듬': '말하는 순서대로 자막이 따라와 귀와 눈이 같이 움직입니다',
    '미니멀단일줄': '한 줄만 남겨 화면과 제품이 가려지지 않게 합니다'
  };
  var LAYOUT_NOTE = {
    '풀스크린(9:16)': '화면을 꽉 채워 현장감을 그대로 전합니다',
    '상단제목바+중앙실사': '상단 20% 제목, 중앙 60% 실사, 하단 20% 자막으로 정보를 정리합니다',
    '분할비교(전→후)': '바뀐 모습을 나란히 붙여 차이를 한눈에 보여 줍니다'
  };
  var MOTION_NOTE = {
    '정지·미세호흡': '컷을 거의 멈춰 두고 아주 작은 움직임만 줍니다',
    '점진줌인': '천천히 다가가듯 줌인해 시선을 핵심으로 모읍니다',
    '점진줌아웃': '천천히 물러나며 전체 모습을 보여 줍니다',
    '가로·세로팬': '화면을 훑듯 팬해 공간과 구성을 보여 줍니다',
    '초반1.5초펀치': '첫 1.5초에 힘 있게 밀어 스크롤을 멈추게 합니다'
  };
  var RHYTHM_NOTE = {
    '빠른컷(1.5~2.5s+플래시/줌)': '1.5~2.5초로 빠르게 넘겨 템포를 끌어올립니다',
    '중간컷(2.5~3.5s+깔끔컷)': '2.5~3.5초로 끊어 자막과 장면을 함께 소화하게 합니다',
    '안정컷(3.5s++페이드)': '3.5초 이상 길게 두고 부드럽게 넘겨 읽을 시간을 줍니다'
  };

  function visReasons(c, pid, voice, roles, mix, explore) {
    var out = [];
    if (explore) {
      var names = (mix || []).map(function (k) {
        if (k === 'vis_subtitle') return '자막';
        if (k === 'vis_layout') return '배치';
        if (k === 'vis_motion') return '움직임';
        return '전환';
      });
      var nv = names.join('·') || '속성';
      out.push('앞의 두 후보에 없던 ' + nv + eul(nv) + ' 섞어 본 새 시도입니다.');
    }
    out.push('‘' + lbl(VIS_SPEC, 'layout', c.vis_layout) + '’ 배치 — ' + LAYOUT_NOTE[c.vis_layout] + '.');
    out.push('자막은 ‘' + lbl(VIS_SPEC, 'subtitle', c.vis_subtitle) + '’ — ' + SUB_NOTE[c.vis_subtitle] + '.');
    out.push('컷 안에서는 ‘' + lbl(VIS_SPEC, 'motion', c.vis_motion) + '’ — ' + MOTION_NOTE[c.vis_motion] + '. 전환은 ' + RHYTHM_NOTE[c.vis_rhythm] + '.');
    if (voice) {
      var line = '';
      if (voice.voice_tempo === '1.20x_압축(0s)' || voice.voice_hook === '결론·혜택직구') line = '빠른 음성과 맞물려 자막·전환도 빠르게 가져가 리듬을 맞춥니다.';
      else if (voice.voice_tempo === '1.00x_여유(0.3s)' || voice.voice_hook === '차분·검증' || voice.voice_hook === '반전·속삭임') line = '차분한 음성과 맞물려 서두르지 않고 장면을 읽게 합니다.';
      else line = '1.1배속 경쾌한 음성과 중간 컷 호흡을 맞춰 자연스럽게 이어집니다.';
      out.push(line);
    }
    return out;
  }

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
    if (n === 2) return '2위 안정';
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
    var p = purposeObj();
    var bySlot = {};
    for (var i = 0; i < 5; i++) bySlot[i] = roleSet()[state.cuts[i].role];
    state.seqTop3 = buildSeq(bySlot, p.id);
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
    el.seqSub.textContent = '120가지 순서를 목적에 맞춰 채점했습니다. 1·2위는 안정된 추천, 3위는 첫 컷을 바꾼 새 시도입니다.';
    renderSeq();
    updateAxisBar();
    showStep(3);
    state.step3At = performance.now();
    scrollTop();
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
          '<span class="score">적합도 <b>' + res.score + '</b> / 100</span>' +
        '</div>' +
        stripHTML(res.perm, res.roles) +
        '<ul class="reasons">' + res.reasons.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' +
        '<button class="btn ' + (res.rank === 1 ? 'primary' : 'ghost') + '" type="button">' + (on ? '선택됨' : '이 순서로 선택') + '</button>';
      card.querySelector('button').addEventListener('click', function () { chooseSeq(res); });
      el.seqList.appendChild(card);
    });
  }

  function chooseSeq(res) {
    state.chosenSeq = res;
    state.chosenVoice = null;
    state.chosenVis = null;
    state.voiceTop3 = buildVoice(purposeObj().id, res.roles);
    state.visTop3 = null;
    renderSeq();
    el.seqState.textContent = '선택 완료';
    el.voiceState.textContent = '고르는 중';
    el.axisVoice.hidden = false;
    el.axisVis.hidden = true;
    el.confirmCard.hidden = true;
    el.voiceSub.textContent = '충돌 조합 ' + state.voiceTop3.excluded + '가지를 빼고 ' + state.voiceTop3.valid +
      '가지 음성 조합을 이 배열·목적에 맞춰 채점했습니다. 3위는 안 써 본 속성을 섞은 새 시도입니다.';
    el.seqPicked.innerHTML = '<span class="recap-k">① 배열</span><b>' + res.perm.map(function (s) { return s + 1; }).join(' → ') + '</b>' +
      '<span class="recap-s">' + rankLabel(res.rank) + ' · ' + res.roles[0].short + ' → ' + res.roles[4].short + '</span>';
    el.seqPicked.hidden = false;
    renderVoice();
    updateAxisBar();
    scrollToEl(el.axisVoice);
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
          '<span class="score">적합도 <b>' + res.score + '</b> / 100</span>' +
        '</div>' +
        attrsHTML(VOICE_SPEC, 'voice', res.attrs) +
        '<ul class="reasons">' + res.reasons.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' +
        '<button class="btn ' + (res.rank === 1 ? 'primary' : 'ghost') + '" type="button">' + (on ? '선택됨' : '이 음성으로 선택') + '</button>';
      card.querySelector('button').addEventListener('click', function () { chooseVoice(res); });
      el.voiceList.appendChild(card);
    });
  }

  function chooseVoice(res) {
    state.chosenVoice = res.attrs;
    state.chosenVis = null;
    state.visTop3 = buildVis(purposeObj().id, res.attrs, state.chosenSeq.roles);
    renderVoice();
    el.voiceState.textContent = '선택 완료';
    el.visState.textContent = '고르는 중';
    el.axisVis.hidden = false;
    el.confirmCard.hidden = true;
    el.visSub.textContent = '충돌 조합 ' + state.visTop3.excluded + '가지를 빼고 ' + state.visTop3.valid +
      '가지 영상 조합을 고른 음성·목적·배열에 맞춰 채점했습니다. 3위는 안 써 본 속성을 섞은 새 시도입니다.';
    el.voicePicked.innerHTML = '<span class="recap-k">② 음성</span><b>' + voiceShort(res.attrs) + '</b>' +
      '<span class="recap-s">' + rankLabel(res.rank) + '</span>';
    el.voicePicked.hidden = false;
    renderVis();
    updateAxisBar();
    scrollToEl(el.axisVis);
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
          '<span class="score">적합도 <b>' + res.score + '</b> / 100</span>' +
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
      schema: 'v2.0',
      purposeId: p.id,
      purposeName: p.name,
      industryId: ind ? ind.id : '',
      industryName: ind ? ind.name : '',
      catName: p.name,
      perm: s.perm,
      roles: s.roles.map(function (r) { return r.name; }),
      shorts: s.roles.map(function (r) { return r.short; }),
      rank: s.rank,
      score: s.score,
      elapsedSec: Math.round(elapsedMs / 100) / 10,
      thumbs: s.perm.map(function (x) { return state.cuts[x].thumb || state.cuts[x].src; }),
      voice: state.chosenVoice,
      visual: state.chosenVis,
      seqTop3: state.seqTop3.map(function (t) { return { rank: t.rank, score: t.score, perm: t.perm, explore: !!t.explore }; }),
      voiceTop3: state.voiceTop3.cards.map(function (t) { return { rank: t.rank, score: t.score, attrs: t.attrs, explore: !!t.explore }; }),
      visTop3: state.visTop3.cards.map(function (t) { return { rank: t.rank, score: t.score, attrs: t.attrs, explore: !!t.explore }; })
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
      schema_version: 'v2.0',
      purpose: ch.purposeName,
      purpose_id: ch.purposeId,
      industry: ch.industryName,
      seq_selected: {
        rank: ch.rank,
        score: ch.score,
        order: ch.perm.map(function (x) { return x + 1; }).join('>'),
        roles: ch.roles
      },
      seq_top3: ch.seqTop3.map(function (t) {
        return { rank: t.rank, score: t.score, order: t.perm.map(function (x) { return x + 1; }).join('>'), explore: t.explore };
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

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/ordercut/sw.js', { scope: '/ordercut/' }).catch(function () {});
    });
  }

  /* 검증용 훅 */
  window.__oc = {
    state: state, PURPOSES: PURPOSES, INDUSTRIES: INDUSTRIES,
    scoreOf: scoreOf, buildSeq: buildSeq, buildVoice: buildVoice, buildVis: buildVis,
    fillSamples: fillSamples, confirmRecipe: confirmRecipe, buildRecipePayload: buildRecipePayload,
    showStep: showStep, formReady: formReady, copySummary: copySummary
  };
})();
