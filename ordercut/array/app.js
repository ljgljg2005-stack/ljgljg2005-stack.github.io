/* OrderCut app v3.6.2 — 배열오더컷
   · 가변 N컷(4~12) · 사진/동영상 업로드
   · 숏폼 주역 4블록 × 3슬롯 = 12슬롯(S01~S12)에 배치한 배열 3가지 중 1개 선택
   · 추천은 Apps Script 중계(RELAY → api.ordercut.kr)에서 받습니다. 점수·가중치·수식은
     이 파일에 없습니다. 중계가 닿지 않으면 같은 규칙의 배열 3가지를 브라우저에서
     만들어(점수 없음) 화면이 멈추지 않게 합니다.
   · v3.6.2: 채점 Apps Script·비공개 Google Form 전송을 중계로 이전 —
     recommend(추천) · select(확정) · outcome(?tab=d3 성과) 세 가지를 보냅니다.
     받은 session_id 는 localStorage(ordercut_shared_session)로 음성·영상오더컷과 나눕니다.
   · v3.2: ‘배열 잡기’ 한 화면에 집중 — 탭 바·도래 배너·숙제 박스를 걷어냈습니다.
     ‘개선 추천 동의’는 최초 1회만 묻고 localStorage(ordercut_d3_consent)에
     기억합니다. 성과 기록 화면은 최하단 보조 링크와 ?tab=d3&sid=… 로만 엽니다
     (피클 자동 수집용).
   · v3.4.0: 동의할 때 유튜브 채널 주소(필수)와 틱톡 주소(선택)를 한 번에 받아
     localStorage(ordercut_yt_channel / ordercut_tt_channel)에 기억하고, 확정 시
     폼의 youtube_url·tiktok_url 과 top3(channel)로 함께 보냅니다.
   · v3.5.0: 3개 추천 카드를 'A안·B안·C안'으로 부르고, 화면에 놓는 순서를 매 요청마다
     무작위로 섞습니다(위치 편향 방지). 표시 라벨은 자리 이름일 뿐이고, 기록·전송에는
     엔진 순위(array_engine_rank / display_order)가 함께 남아 정확히 구분됩니다.
   · v3.5.2: 동의 시 채널 주소를 유튜브·인스타그램·틱톡 3개 모두 필수로 받습니다
     (localStorage ordercut_yt_channel / ordercut_ig_channel / ordercut_tt_channel,
     음성오더컷과 같은 열쇠를 씁니다). 인스타그램 주소는 top3 JSON(instagram_channel)과
     폼 전송 데이터(instagram_url)에 함께 담고, 기존 youtube_url·tiktok_url 은 그대로 둡니다.
   · v3.6.0: 홈페이지(/ordercut/)와 배열오더컷(/ordercut/array/)을 나눕니다. 앱·서비스워커·
     매니페스트·성과 기록 링크가 모두 /ordercut/array/ 기준으로 동작합니다.
   · v3.6.1: Step 1 ‘이번 영상 제목’ 안에 영상 성격 4칩(일반·소개 기본 · 신상·오픈 ·
     할인·특가 · 계절·유행)을 말머리처럼 붙입니다. 칩을 고르면 제목 입력칸 예시 문구가
     그 성격에 맞게 바로 바뀌고, 고른 성격(content_type / content_type_label)은
     top3 JSON·폼 전송 payload·이 기기 기록·복사본에 함께 남습니다.
*/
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

  var APP_VER = 'v3.6.2';
  var SCHEMA_VER = 'v3.6.1';   /* 서버가 아는 웹앱 버전 이름 그대로 (v2.4 로 기록됨) */
  var SITE_URL = 'https://ljgljg2005-stack.github.io/ordercut/array/';
  var D3_MS = 72 * 60 * 60 * 1000;   /* 게시 3일(72시간) 뒤 성과 기록 */

  var MIN_CUTS = 4;
  var MAX_CUTS = 12;
  var DEFAULT_CUTS = 5;
  var BLOCKS = 4;
  var SLOTS_PER_BLOCK = 3;

  /* v3.6.1 — 영상 성격 4칩 (소재 성격을 한 번만 골라 두면 제목 예시가 따라 바뀝니다) */
  var CONTENT_TYPES = [
    { id: 'general', label: '일반·소개', ph: '예: 패딩 슬립온 착용감 · 감자탕 대표 메뉴' },
    { id: 'new', label: '신상·오픈', ph: '예: 이번 주 출시 신상 슬립온 · 신규 오픈 매장' },
    { id: 'promo', label: '할인·특가', ph: '예: 패딩 슬립온 2만원대 특가 · 오늘만 반값' },
    { id: 'season', label: '계절·유행', ph: '예: 영하 10도 한파 대비 슬립온 · 올겨울 유행' }
  ];
  var DEFAULT_CONTENT_TYPE = 'general';

  /* ============================================================
     1. 영상 목적 4종 — 목적별 컷 역할 12개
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
        { name: '오시는 길·간판', short: '위치' },
        { name: '메뉴판·가격', short: '메뉴판' },
        { name: '직원·응대', short: '응대' },
        { name: '재료·준비', short: '재료' },
        { name: '조리·제작', short: '조리' },
        { name: '디테일 클로즈업', short: '디테일' },
        { name: '신메뉴·이벤트', short: '이벤트' },
        { name: '마무리 인사·로고', short: '마무리' }
      ],
      hints: ['여는 장면 · 시선 잡기', '무엇을 파는 곳인지', '왜 가야 하는지 · 분위기', '어디로 어떻게 갈지 · 행동']
    },
    {
      id: 'sell', emoji: '🛒', name: '상품 판매형', short: '상품 판매',
      desc: '상품을 바로 사게 하는 영상', goal: '구매·주문·문의',
      roles: [
        { name: '완성·사용 장면', short: '완성' },
        { name: '개봉·구성', short: '구성' },
        { name: '사용·조리 과정', short: '과정' },
        { name: '가격·혜택', short: '가격' },
        { name: '구매·배송 안내', short: '구매' },
        { name: '크기·무게 비교', short: '크기' },
        { name: '재질·디테일', short: '재질' },
        { name: '사용 전 모습', short: '사용전' },
        { name: '후기·평점', short: '후기' },
        { name: '비교·타사', short: '비교' },
        { name: '주의·보관', short: '보관' },
        { name: '주문·문의', short: '주문' }
      ],
      hints: ['결과·완성 먼저', '무엇이 오는지 · 구성', '어떻게 쓰는지 · 과정', '얼마 · 어떻게 사는지']
    },
    {
      id: 'proof', emoji: '✨', name: '전후 입증형', short: '전후 입증',
      desc: '전후 차이를 증명하는 영상', goal: '신뢰·예약',
      roles: [
        { name: '전후 비교', short: '전후' },
        { name: '고치기 전 문제', short: '문제' },
        { name: '작업·해결 과정', short: '과정' },
        { name: '결과 디테일', short: '결과' },
        { name: '비용·예약 안내', short: '비용' },
        { name: '사용 도구·재료', short: '도구' },
        { name: '작업 시간', short: '시간' },
        { name: '고객 반응', short: '반응' },
        { name: '재발 방지 팁', short: '팁' },
        { name: '보증·A/S', short: '보증' },
        { name: '예약 방법', short: '예약' },
        { name: '마무리 인사', short: '마무리' }
      ],
      hints: ['전후 결과 먼저', '무엇이 문제였는지', '어떻게 고쳤는지', '비용 · 예약 · 마무리']
    },
    {
      id: 'trust', emoji: '📋', name: '정보·신뢰형', short: '정보·신뢰',
      desc: '과정과 근거로 믿게 하는 영상', goal: '신뢰·상담',
      roles: [
        { name: '신뢰 포인트', short: '신뢰' },
        { name: '과정·원리 설명', short: '원리' },
        { name: '시설·장비·자격', short: '시설' },
        { name: '후기·사례', short: '후기' },
        { name: '상담·위치 안내', short: '상담' },
        { name: '숫자·실적', short: '실적' },
        { name: '비교 기준', short: '기준' },
        { name: '자주 묻는 질문', short: 'FAQ' },
        { name: '하루 일과', short: '일과' },
        { name: '협업·거래처', short: '협업' },
        { name: '비용 구조', short: '비용' },
        { name: '연락·마무리', short: '연락' }
      ],
      hints: ['신뢰 한 줄', '원리 · 과정', '근거 · 사례', '상담 · 연락']
    }
  ];

  /* ============================================================
     2. 5대 업종 — 선택형 참고 태그 (고르면 컷 역할 이름이 바뀜)
     ============================================================ */
  var INDUSTRIES = [
    {
      id: 'food', emoji: '🍽️', name: '음식 · 카페 · 주점',
      roles: [
        { name: '완성 클로즈업', short: '완성' },
        { name: '먹는·자르는 장면', short: '먹방' },
        { name: '메뉴·가격', short: '가격' },
        { name: '분위기', short: '분위기' },
        { name: '간판·위치', short: '위치' },
        { name: '재료 손질', short: '재료' },
        { name: '조리 과정', short: '조리' },
        { name: '플레이팅', short: '플레이팅' },
        { name: '손님 테이블', short: '테이블' },
        { name: '직원 서빙', short: '서빙' },
        { name: '신메뉴·이벤트', short: '이벤트' },
        { name: '마무리 인사', short: '마무리' }
      ]
    },
    {
      id: 'beauty', emoji: '💇', name: '뷰티 · 헬스 · 병의원',
      roles: [
        { name: '결과·전후 비교', short: '결과' },
        { name: '케어·시술 장면', short: '시술' },
        { name: '시설·디테일', short: '시설' },
        { name: '가격·혜택', short: '가격' },
        { name: '간판·위치', short: '위치' },
        { name: '상담 장면', short: '상담' },
        { name: '사용 제품', short: '제품' },
        { name: '손·도구 클로즈업', short: '도구' },
        { name: '고객 후기', short: '후기' },
        { name: '관리 전 상태', short: '전' },
        { name: '예약 안내', short: '예약' },
        { name: '마무리 인사', short: '마무리' }
      ]
    },
    {
      id: 'repair', emoji: '🔧', name: '수리 · 청소 · 시공 · 학원',
      roles: [
        { name: '해결 전·후', short: '전후' },
        { name: '작업하는 손', short: '작업' },
        { name: '신뢰 포인트', short: '신뢰' },
        { name: '비용·시간', short: '비용' },
        { name: '명함·위치', short: '명함' },
        { name: '문제 진단', short: '진단' },
        { name: '사용 장비', short: '장비' },
        { name: '작업 전 상태', short: '전' },
        { name: '완료 검수', short: '검수' },
        { name: '고객 반응', short: '반응' },
        { name: 'A/S 안내', short: 'AS' },
        { name: '마무리 인사', short: '마무리' }
      ]
    },
    {
      id: 'retail', emoji: '🛍️', name: '소매매장 · 꽃 · 반려동물',
      roles: [
        { name: '대표 상품', short: '상품' },
        { name: '진열·공간감', short: '진열' },
        { name: '추천 디테일', short: '추천' },
        { name: '가격·이벤트', short: '가격' },
        { name: '간판·위치', short: '위치' },
        { name: '신상품 입고', short: '신상' },
        { name: '포장 장면', short: '포장' },
        { name: '고객 픽업', short: '픽업' },
        { name: '후기·리뷰', short: '후기' },
        { name: '계절 추천', short: '계절' },
        { name: '배송·문의', short: '문의' },
        { name: '마무리 인사', short: '마무리' }
      ]
    },
    {
      id: 'seller', emoji: '📦', name: '온라인 상품 판매 (셀러)',
      roles: [
        { name: '사용·조리 결과', short: '완성' },
        { name: '개봉·구성', short: '개봉' },
        { name: '손 크기·단면', short: '크기' },
        { name: '사용 과정', short: '과정' },
        { name: '가격·구매 안내', short: '구매' },
        { name: '재질·스펙', short: '스펙' },
        { name: '포장 상태', short: '포장' },
        { name: '비교·타사', short: '비교' },
        { name: '후기·평점', short: '후기' },
        { name: '주의·보관', short: '보관' },
        { name: '배송 안내', short: '배송' },
        { name: '주문·문의', short: '주문' }
      ]
    }
  ];

  /* ============================================================
     3. 제작 기본 세팅 — 확정 화면에 참고로만 보여 줍니다
        (음성·영상은 지금 화면에서 고르지 않습니다)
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
      { v: '상단고정+하단요약', label: '상단 고정 + 하단 요약 (안전영역)' },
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

  /* 2026-12-05 확정: 캡컷 '언니' 1.10배속 · 자막 안전영역 */
  var DEFAULT_PROD = {
    voice: {
      voice_persona: '청년여성',
      voice_hook: '질문·공감',
      voice_tempo: '1.10x_경쾌(0.15s)',
      voice_bgm: '경쾌·리듬(-22dB)'
    },
    visual: {
      vis_subtitle: '상단고정+하단요약',
      vis_layout: '풀스크린(9:16)',
      vis_motion: '점진줌인',
      vis_rhythm: '중간컷(2.5~3.5s+깔끔컷)'
    }
  };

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
  var K_CONSENT = 'ordercut_d3_consent'; /* 'granted' | 'declined' | (미설정) */
  var K_YT_CH = 'ordercut_yt_channel';    /* 동의 시 한 번 받은 유튜브 채널 주소 (v3.4.0) */
  var K_IG_CH = 'ordercut_ig_channel';    /* 인스타그램 주소 (필수, v3.5.2) */
  var K_TT_CH = 'ordercut_tt_channel';    /* 틱톡 채널 주소 (v3.5.2부터 필수) */
  var K_SHARE = 'ordercut_shared_session'; /* v3.6.2 — 음성·영상오더컷이 같은 session_id 를 쓰도록 공유 */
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
  /* 개선 추천 동의 — 최초 1회만 묻고 이 기기에 기억합니다 */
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

  /* 채널 주소 — 동의할 때 한 번만 받아 이 기기에 기억합니다 (v3.4.0) */
  function readChannel(key) {
    try { return String(localStorage.getItem(key) || '').trim(); } catch (e) { return ''; }
  }
  /* 같은 영상의 session_id · 확정 배열을 음성·영상오더컷과 나눕니다 */
  function saveShared(o) { lsSet(K_SHARE, o); }
  function readShared() { return lsGet(K_SHARE, null); }
  function saveChannel(key, v) {
    try {
      var s = String(v || '').trim();
      if (s) localStorage.setItem(key, s); else localStorage.removeItem(key);
    } catch (e) {}
  }
  /* 화면 표시용 짧은 이름 — '@내채널' (주소로 넣어도 핸들만 남깁니다) */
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
  /* 보낼 때는 주소 형태로 — '@내채널' → 'https://www.youtube.com/@내채널'
     영문 핸들일 때만 주소를 만듭니다. 한글 채널명처럼 주소가 아닌 값은 적은 그대로 둡니다. */
  function normChannel(v, kind) {
    var raw = String(v || '').trim();
    var s = raw.replace(/\s+/g, '');
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    if (/^(www\.)?(youtube\.com|m\.youtube\.com|youtu\.be)\//i.test(s)) return 'https://' + s;
    if (/^(www\.)?(tiktok\.com|vt\.tiktok\.com)\//i.test(s)) return 'https://' + s;
    if (/^(www\.)?(instagram\.com)\//i.test(s)) return 'https://' + s;
    var h = s.charAt(0) === '@' ? s.slice(1) : s;
    if (!/^[A-Za-z0-9._\-]+$/.test(h)) return raw;   /* 주소가 아니면 적은 그대로 */
    if (kind === 'ig') return 'https://www.instagram.com/' + h;
    return kind === 'tt' ? 'https://www.tiktok.com/@' + h : 'https://www.youtube.com/@' + h;
  }

  /* ============================================================
     5. DOM
     ============================================================ */
  function $(sel, root) { return (root || document).querySelector(sel); }
  var el = {
    hero: $('#hero'),
    step1: $('#step1'), step2: $('#step2'), step3: $('#step3'), step4: $('#step4'),
    purposeList: $('#purposeList'), indChips: $('#indChips'), pickSummary: $('#pickSummary'), toStep2: $('#toStep2'),
    cutGrid: $('#cutGrid'), cutCount: $('#cutCount'), addCut: $('#addCut'),
    roleHint: $('#roleHint'), sampleBtn: $('#sampleBtn'),
    modeSeg: $('#modeSeg'), step2Title: $('#step2Title'), step2Sub: $('#step2Sub'),
    step3Title: $('#step3Title'), doneTitle: $('#doneTitle'), copyLabel: $('#copyLabel'),
    toResult: $('#toResult'), backTo1: $('#backTo1'), backTo2: $('#backTo2'),
    resSub: $('#resSub'), flowLegend: $('#flowLegend'), seqList: $('#seqList'),
    doneSub: $('#doneSub'), finalBoard: $('#finalBoard'), orderNums: $('#orderNums'),
    finalRoles: $('#finalRoles'), voiceTable: $('#voiceTable'), visTable: $('#visTable'), prodBox: $('#prodBox'),
    copyText: $('#copyText'), copyBtn: $('#copyBtn'), newVideo: $('#newVideo'),
    viewOrder: $('#view-order'), viewPerf: $('#view-perf'),
    perfForm: $('#perfForm'), sessionPick: $('#sessionPick'), sessionManual: $('#sessionManual'),
    channel: $('#channel'), yt: $('#yt'), tt: $('#tt'), ytErr: $('#ytErr'), reactErr: $('#reactErr'),
    views: $('#views'), viewsErr: $('#viewsErr'), chType: $('#chType'), sendState: $('#sendState'),
    reactionChips: $('#reactionChips'), perfSubmit: $('#perfSubmit'), perfMsg: $('#perfMsg'),
    perfList: $('#perfList'), exportCsv: $('#exportCsv'), exportJson: $('#exportJson'),
    installBtn: $('#installBtn'), toast: $('#toast'),
    memoInput: $('#memoInput'), memoDone: $('#memoDone'),   /* v3.3.1에서 입력칸 제거 — 남는 참조는 null */
    videoName: $('#videoName'), contentTypeChips: $('#contentTypeChips'),
    foot: $('#foot'), toPerf: $('#toPerf'), backToOrder: $('#backToOrder')
  };

  /* ============================================================
     6. 상태
     ============================================================ */
  function emptyCuts(n) {
    var a = [];
    for (var i = 0; i < (n || DEFAULT_CUTS); i++) a.push(null);
    return a;
  }

  var state = {
    purposeId: null,
    industryId: '',
    mode: 'real',                /* 'real' = 찍어 둔 파일 있음(실사) · 'plan' = 아직 촬영 전(촬영표) */
    cuts: emptyCuts(DEFAULT_CUTS),
    cards: [],                 /* 엔진 순위 순서(1·2·3순위) — 기록·전송은 이 순서를 씁니다 */
    view: [],                  /* 화면 표시 순서(무작위로 섞인 사본) — A/B/C안 라벨은 여기에 붙습니다 */
    cardsFrom: '',
    pickIdx: -1,               /* 고른 카드의 '화면 자리'(0=A, 1=B, 2=C) */
    step3At: 0,
    chosen: null,
    memo: '',
    contentType: DEFAULT_CONTENT_TYPE,   /* v3.6.1 — 영상 성격(일반·소개 기본) */
    reaction: null,
    perfSessionId: '',
    consent: readConsent(),      /* true | false | null(아직 안 물음) */
    consentEditing: false,       /* ‘변경’을 눌러 동의 줄을 다시 연 상태 */
    ytChannel: readChannel(K_YT_CH),   /* 저장된 유튜브 채널 주소 */
    igChannel: readChannel(K_IG_CH),   /* 저장된 인스타그램 주소 */
    ttChannel: readChannel(K_TT_CH),   /* 저장된 틱톡 채널 주소 */
    ytDraft: readChannel(K_YT_CH),     /* 입력 중인 값 (다시 그려도 남도록) */
    igDraft: readChannel(K_IG_CH),
    ttDraft: readChannel(K_TT_CH)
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
  function roleOf(cutIdx) {
    var roles = roleSet() || [];
    var c = state.cuts[cutIdx];
    var r = c && typeof c.role === 'number' ? c.role : cutIdx;
    if (r < 0 || r >= roles.length) r = 0;
    return roles[r] || { name: (cutIdx + 1) + '번 장면', short: (cutIdx + 1) + '번' };
  }

  /* 제작 방식 — 'real' = 찍어 둔 파일 있음(실사 · 편집 순서) / 'plan' = 아직 촬영 전(촬영표) */
  function isPlan() { return state.mode === 'plan'; }
  function modeWordsReal() {
    return {
      title: '[OrderCut] 편집 순서표', label: '편집할 때 이 순서대로 이어 붙이세요', btn: '편집 순서 복사하기',
      copied: '편집 순서를 복사했습니다. 편집할 때 붙여넣으세요', name: '실사 · 편집 순서표'
    };
  }
  function modeWordsPlan() {
    return {
      title: '[OrderCut] 촬영표', label: '촬영할 때 이 순서대로 찍으세요', btn: '촬영표 복사하기',
      copied: '촬영표를 복사했습니다. 촬영할 때 붙여넣으세요', name: '촬영 전 · 촬영표'
    };
  }
  function modeWords() { return isPlan() ? modeWordsPlan() : modeWordsReal(); }

  function renderModeUI() {
    var plan = isPlan();
    var nodes = el.modeSeg ? el.modeSeg.querySelectorAll('.mode-btn') : [];
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute('aria-checked', nodes[i].getAttribute('data-mode') === state.mode ? 'true' : 'false');
    }
    if (el.step2Title) el.step2Title.textContent = plan ? '찍을 장면을 먼저 짜 두세요' : '컷을 올려 주세요';
    if (el.step2Sub) {
      el.step2Sub.textContent = plan
        ? '파일 없이 컷 개수와 장면만 정하면 됩니다. 촬영표로 바로 씁니다.'
        : '사진도 동영상도 됩니다. 동영상은 첫 장면을 이 기기에서 꺼내 씁니다.';
    }
    if (el.sampleBtn) el.sampleBtn.hidden = plan;
    if (el.step3Title) el.step3Title.textContent = plan ? '촬영표 A·B·C안 중 하나를 고르세요' : '배열 A·B·C안 중 하나를 고르세요';
  }

  function setMode(m) {
    state.mode = (m === 'plan') ? 'plan' : 'real';
    state.cards = [];
    state.view = [];
    state.pickIdx = -1;
    axisToken++;
    renderModeUI();
    renderCutGrid(true);
    toast(isPlan() ? '촬영표 모드 — 촬영할 장면 순서를 짜 드립니다' : '실사 모드 — 찍어 둔 파일로 편집 순서를 짜 드립니다', 2600);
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
  function fmtDay(ts) {
    var d = new Date(ts);
    return pad2(d.getMonth() + 1) + '/' + pad2(d.getDate());
  }

  /* ============================================================
     7-1. 성과 기록 링크 · 도래 세션 (보조 경로)
     ============================================================ */
  function d3Link(sid) {
    return SITE_URL + '?tab=d3&sid=' + encodeURIComponent(sid);
  }
  function recordedIds() {
    var list = lsGet(K_PERF, []);
    var m = {};
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].session_id) m[list[i].session_id] = 1;
    return m;
  }
  /* 만든 지 72시간이 지났는데 성과 기록이 없는 확정 세션 */
  function dueSessions() {
    var sessions = lsGet(K_SESSIONS, []);
    var done = recordedIds();
    var now = Date.now();
    var out = [];
    for (var i = 0; i < sessions.length; i++) {
      var s = sessions[i];
      if (!s || !s.id || done[s.id]) continue;
      if (now - (s.ts || 0) >= D3_MS) out.push(s);
    }
    return out;
  }
  /* 이번 영상 이름 — Step 1에서 받아 기록·복사본·top3에 그대로 넣습니다 */
  function setMemo(v) {
    var m = String(v == null ? '' : v).replace(/\s+/g, ' ').slice(0, 40);
    state.memo = m.trim();
    var ch = state.chosen;
    if (!ch || (ch.memo || '') === state.memo) return;
    ch.memo = state.memo;
    var sessions = lsGet(K_SESSIONS, []);
    for (var i = 0; i < sessions.length; i++) {
      if (sessions[i] && sessions[i].id === ch.id) sessions[i].memo = ch.memo;
    }
    lsSet(K_SESSIONS, sessions);
    if (el.copyText) el.copyText.textContent = copySummary(ch);
    sessionOptions();
  }

  function videoNameOk() {
    return String(state.memo || '').trim().length >= 2;
  }

  /* ---------- v3.6.1: 영상 성격 4칩 ---------- */
  function contentObj(id) {
    for (var i = 0; i < CONTENT_TYPES.length; i++) if (CONTENT_TYPES[i].id === id) return CONTENT_TYPES[i];
    return CONTENT_TYPES[0];
  }
  function contentLabel() { return contentObj(state.contentType).label; }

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
    var c = contentObj(id);
    state.contentType = c.id;
    renderContentChips();
    var ch = state.chosen;
    if (!ch || (ch.contentType === c.id && ch.contentTypeLabel === c.label)) return;
    if (ch) {
      ch.contentType = c.id;
      ch.contentTypeLabel = c.label;
      var sessions = lsGet(K_SESSIONS, []);
      for (var i = 0; i < sessions.length; i++) {
        if (sessions[i] && sessions[i].id === ch.id) {
          sessions[i].contentType = c.id;
          sessions[i].contentTypeLabel = c.label;
        }
      }
      lsSet(K_SESSIONS, sessions);
      if (el.copyText) el.copyText.textContent = copySummary(ch);
    }
  }

  /* 다음 버튼 — 목적 선택 + 이번 영상 이름(2글자 이상)이 모두 되어야 열립니다 */
  function refreshNextState() {
    if (el.toStep2) el.toStep2.disabled = !(state.purposeId && videoNameOk());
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
  function slotId(i) { return 'S' + pad2(i + 1); }

  /* ============================================================
     8. 추천 서버 — Apps Script 중계(RELAY)로 op:'recommend' 를 보내고
        응답 top[] 로 A·B·C안 카드를 그립니다. 점수·가중치·공식은 서버에만 있습니다.
     ============================================================ */
  var RELAY_TIMEOUT_MS = (window.ORDERCUT_RELAY && window.ORDERCUT_RELAY.timeoutMs) || 22000;
  var axisToken = 0;

  function relayConf() { return window.ORDERCUT_RELAY || {}; }
  function relayUrl() { return String(relayConf().url || ''); }
  function relayData() { return String(relayConf().dataSource || 'webapp'); }

  function relayError(code, status) {
    var e = new Error(code || 'relay_fail');
    e.code = code || 'relay_fail';
    e.status = status || 0;
    return e;
  }

  /* 중계 호출 — 본문은 {op, body} 하나뿐입니다(키는 중계 서버에만). */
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

  /* 중계·API 가 잠깐 막힐 때 한 번 더 (4xx 는 값이 틀린 것이라 다시 보내지 않습니다) */
  function relayPostOnce(op, body) {
    return relayPost(op, body).catch(function (err) {
      if (err.status >= 400 && err.status < 500) throw err;
      return new Promise(function (r) { setTimeout(r, 900); }).then(function () { return relayPost(op, body); });
    });
  }

  /* 서버를 미리 깨워 둡니다(첫 호출 지연 방지). 결과는 쓰지 않습니다. */
  function warmApi() {
    var url = relayUrl();
    if (!url) return;
    try { fetch(url, { method: 'GET', cache: 'no-store' }).catch(function () {}); } catch (e) {}
  }

  /* 사용자에게 보일 한 줄 — 서버 오류 코드는 화면에 그대로 내보내지 않습니다 */
  /* 웹앱 업종 'seller' 는 서버 표기 'online' 과 같은 뜻입니다 */
  function indCode(id) {
    var v = String(id || '').trim();
    return v === 'seller' ? 'online' : v;
  }

  function relayHint(err) {
    var c = err && err.code ? String(err.code) : '';
    if (c === 'no_relay') return '중계 주소가 설정되지 않았습니다';
    if (c === 'rate_limited') return '요청이 잠깐 몰렸습니다. 잠시 뒤 다시 시도해 주세요';
    if (c === 'unknown_session') return '서버에 없는 세션입니다. 배열을 다시 확정해 주세요';
    if (c === 'bad_value' || c === 'missing_field' || c === 'bad_schema_version') return '보낸 값 중 서버가 받지 못한 항목이 있습니다';
    if (c === 'edge_blocked') return '서버 쪽 연결 설정이 맞지 않습니다';
    return '서버에 잠시 연결되지 않습니다. 이 기기에 저장해 두고 다시 보냅니다';
  }

  /* 컷 역할은 글자로 — [{index, role}] (숫자 아님) */
  function cutsPayload() {
    var out = [];
    for (var i = 0; i < state.cuts.length; i++) {
      out.push({ index: i + 1, role: roleOf(i).name });
    }
    return out;
  }

  function recommendBody() {
    var p = purposeObj(), ind = industryObj();
    return {
      schema_version: SCHEMA_VER,
      app_version: APP_VER,
      data_source: relayData(),
      purpose: p.id,
      industry: ind ? indCode(ind.id) : null,
      cuts: cutsPayload(),
      shoot_mode: isPlan() ? 'plan' : 'real',
      video_title: String(state.memo || '').slice(0, 40),
      content_type: contentObj(state.contentType).id
    };
  }

  /* 추천 + 받은 session_id 를 음성·영상오더컷과 공유 */
  function askRecommend() {
    return relayPostOnce('recommend', recommendBody()).then(function (data) {
      state.srvSession = data.session_id || '';
      state.srvTop = (data.top || []).slice();
      saveShared({
        sid: state.srvSession,
        rank: null,
        array: null,
        top0: (state.srvTop[0] && state.srvTop[0].array) || null,
        title: state.memo || '',
        purpose_id: purposeObj().id,
        industry_id: state.industryId || '',
        content_type: contentObj(state.contentType).id,
        cut_count: state.cuts.length,
        at: Date.now()
      });
      return data;
    });
  }

  /* ============================================================
     9. 이미지·동영상 처리 (기기 안에서만)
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
          resolve({ src: src, thumb: thumb, kind: 'image' });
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
        if (!ok) { reject(new Error('영상에서 첫 장면을 꺼내지 못했습니다')); return; }
        try {
          var src = drawScaled(v, v.videoWidth, v.videoHeight, 900, 0.86);
          var thumb = drawScaled(v, v.videoWidth, v.videoHeight, 220, 0.62);
          resolve({ src: src, thumb: thumb, kind: 'video' });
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
     10. 1단계 — 영상 목적 + 참고 업종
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
        refreshNextState();
        refreshPickSummary();
        renderCutGrid(true);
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
    renderCutGrid(true);
  }

  function refreshPickSummary() {
    var p = purposeObj(), ind = industryObj();
    if (!p) { el.pickSummary.textContent = ''; return; }
    el.pickSummary.innerHTML = '이번 영상: <b>' + esc(p.name) + '</b>' +
      (ind ? ' · 업종 <b>' + esc(ind.name) + '</b>' : ' · 업종 미선택') +
      ' — 컷 역할은 ' + (ind ? esc(ind.name) : '목적') + ' 기준으로 붙습니다.';
  }

  /* ============================================================
     11. 2단계 — 가변 컷(4~12) 업로드
     ============================================================ */
  function renderCutGrid(keepData) {
    if (!roleSet()) return;
    var roles = roleSet();
    var n = state.cuts.length;
    var plan = isPlan();
    el.cutGrid.innerHTML = '';
    el.cutCount.textContent = String(n);

    for (var i = 0; i < n; i++) {
      (function (idx) {
        var slot = document.createElement('div');
        slot.className = 'slot' + (plan ? ' plan' : '');
        slot.dataset.idx = String(idx);

        var opts = roles.map(function (r, j) {
          return '<option value="' + j + '">' + esc(r.name) + '</option>';
        }).join('');

        /* 촬영 전 모드에서는 역할만 고르면 되므로 빈 컷도 바로 기록해 둡니다 */
        if (plan && !state.cuts[idx]) {
          state.cuts[idx] = { src: '', thumb: '', kind: 'plan', role: Math.min(idx, roles.length - 1) };
        }

        slot.innerHTML =
          '<span class="slot-n">' + (idx + 1) + '번 컷</span>' +
          '<button class="slot-del" type="button" aria-label="' + (idx + 1) + '번 컷 지우기" title="이 컷 지우기">' +
            '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>' +
          '</button>' +
          (plan ? '' :
            '<label class="drop"><span class="ph">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>' +
              '<span>사진·영상 추가</span>' +
            '</span><input type="file" accept="image/*,video/*" aria-label="' + (idx + 1) + '번 컷 사진 또는 동영상"></label>') +
          '<div class="role-wrap"><label>' + (plan ? '이 컷에 찍을 장면' : '이 컷의 역할') + '</label><select aria-label="' + (idx + 1) + '번 컷 역할">' + opts + '</select></div>';

        var input = slot.querySelector('input[type=file]');
        var select = slot.querySelector('select');
        var delBtn = slot.querySelector('.slot-del');

        var cur = state.cuts[idx];
        select.value = String(cur && typeof cur.role === 'number' ? cur.role : Math.min(idx, roles.length - 1));

        if (input) {
          input.addEventListener('change', function () {
            var file = input.files && input.files[0];
            if (!file) return;
            slot.classList.add('loading');
            readCut(file).then(function (media) {
              state.cuts[idx] = {
                src: media.src,
                thumb: media.thumb,
                kind: media.kind,
                role: select.value ? Number(select.value) : Math.min(idx, roles.length - 1),
                name: file.name || ''
              };
              slot.classList.remove('loading');
              paintSlot(slot, idx);
              updateReady();
            }).catch(function (err) {
              slot.classList.remove('loading');
              toast(err && err.message ? err.message : '파일을 읽지 못했습니다');
              input.value = '';
            });
          });
        }

        select.addEventListener('change', function () {
          if (!state.cuts[idx]) state.cuts[idx] = { src: '', thumb: '', kind: 'image', role: Number(select.value) };
          state.cuts[idx].role = Number(select.value);
          updateReady();
        });

        delBtn.addEventListener('click', function (e) {
          e.preventDefault();
          removeCut(idx);
        });

        el.cutGrid.appendChild(slot);
        if (state.cuts[idx]) paintSlot(slot, idx);
      })(i);
    }

    el.addCut.disabled = n >= MAX_CUTS;
    el.addCut.textContent = n >= MAX_CUTS ? '컷은 최대 12개까지입니다' : '+ 컷 추가 (최대 12컷)';

    var set = industryObj() ? industryObj().name : (purposeObj() ? purposeObj().name : '');
    el.roleHint.textContent = plan
      ? set + ' 기준으로 장면 이름을 붙여 두었습니다. 순서대로 찍을 장면으로 바꾸세요. 컷을 추가하면 마지막 칸에 이어 붙습니다.'
      : set + ' 기준으로 컷 역할을 붙여 두었습니다. 다르면 각 칸에서 바꾸세요. 컷을 추가하면 마지막 칸에 이어 붙습니다.';
    updateReady();
  }

  function paintSlot(slot, idx) {
    var cut = state.cuts[idx];
    var drop = slot.querySelector('.drop');
    if (!drop) return;   /* 촬영 전 모드에는 업로드 칸이 없습니다 */
    if (!cut || !cut.src) {
      drop.classList.remove('filled');
      var img = drop.querySelector('img');
      if (img) img.remove();
      var badge = drop.querySelector('.kind');
      if (badge) badge.remove();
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
    var b2 = drop.querySelector('.kind');
    if (cut.kind === 'video') {
      if (!b2) {
        b2 = document.createElement('span');
        b2.className = 'kind';
        b2.textContent = '동영상';
        drop.appendChild(b2);
      }
    } else if (b2) { b2.remove(); }
    var sel = slot.querySelector('select');
    if (sel && typeof cut.role === 'number') sel.value = String(cut.role);
  }

  function updateReady() {
    if (isPlan()) {
      /* 촬영 전 모드 — 역할만 고르면 바로 배열을 볼 수 있습니다 */
      el.toResult.disabled = state.cuts.length < MIN_CUTS;
      el.toResult.textContent = '촬영표 3가지 보기';
      return;
    }
    var filled = 0;
    for (var i = 0; i < state.cuts.length; i++) if (state.cuts[i] && state.cuts[i].src) filled++;
    var need = state.cuts.length;
    el.toResult.disabled = filled !== need;
    el.toResult.textContent = filled === need ? '배열 3가지 보기' : '배열 3가지 보기 (' + filled + '/' + need + ')';
  }

  function addCut() {
    if (state.cuts.length >= MAX_CUTS) { toast('컷은 최대 12개까지입니다'); return; }
    state.cuts.push(null);
    renderCutGrid(true);
    var slots = el.cutGrid.querySelectorAll('.slot');
    if (slots.length) scrollToEl(slots[slots.length - 1]);
  }

  function removeCut(idx) {
    if (state.cuts.length <= MIN_CUTS) { toast('컷은 최소 4개가 필요합니다'); return; }
    state.cuts.splice(idx, 1);
    state.cards = [];
    state.view = [];
    state.pickIdx = -1;
    renderCutGrid(true);
  }

  /* ---------- 예시 컷 ---------- */
  function sampleCut(idx, role) {
    var pals = [
      ['#e8402a', '#ff9d6b'],
      ['#1d2b45', '#4b648f'],
      ['#275c43', '#7cbb95'],
      ['#5f2a52', '#b06a9a'],
      ['#7a4d16', '#d7a75d'],
      ['#2a4a63', '#6fa3c2'],
      ['#4a3320', '#c09155'],
      ['#3d2c52', '#8f79b8'],
      ['#1f4a3a', '#67b19a'],
      ['#5a2a2a', '#c97a6f'],
      ['#2b3a2b', '#8aa87a'],
      ['#333a43', '#9aa4b1']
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

    return { src: c.toDataURL('image/jpeg', 0.82), thumb: drawScaled(c, 720, 960, 220, 0.62), kind: 'image' };
  }

  function fillSamples() {
    var roles = roleSet();
    if (!roles) return;
    if (isPlan()) { toast('촬영 전 모드에서는 예시 컷 없이 장면만 정하면 됩니다'); return; }
    var n = state.cuts.length;
    for (var i = 0; i < n; i++) {
      var s = sampleCut(i, roles[Math.min(i, roles.length - 1)]);
      state.cuts[i] = { src: s.src, thumb: s.thumb, kind: 'image', role: Math.min(i, roles.length - 1), name: 'sample-' + (i + 1) };
    }
    renderCutGrid(true);
    toast('예시 컷 ' + n + '장을 채웠습니다. 실제 사진·영상으로 바꿔 보세요.');
  }

  /* ============================================================
     12. 12슬롯 배열 만들기
        4블록 × 3슬롯(S01~S12)에 컷을 배치합니다. 빈 칸은 여백입니다.
     ============================================================ */
  function allocate(n) {
    var base = Math.floor(n / BLOCKS);
    var rem = n % BLOCKS;
    var out = [];
    for (var b = 0; b < BLOCKS; b++) out.push(base + (b < rem ? 1 : 0));
    return out;
  }

  /* mode 'tail' = 블록 앞에서부터 채우고 뒤를 여백, 'head' = 뒤에서부터 채우고 앞을 여백 */
  function fillSlots(order, mode) {
    var counts = allocate(order.length);
    var slots = [];
    for (var z = 0; z < BLOCKS * SLOTS_PER_BLOCK; z++) slots.push(null);
    var p = 0;
    for (var b = 0; b < BLOCKS; b++) {
      var c = counts[b];
      var start = b * SLOTS_PER_BLOCK;
      var offset = mode === 'head' ? (SLOTS_PER_BLOCK - c) : 0;
      for (var k = 0; k < c; k++) slots[start + offset + k] = order[p++];
    }
    return { slots: slots, counts: counts };
  }

  function patternOrders(n) {
    var seq = [];
    for (var i = 0; i < n; i++) seq.push(i);
    var standard = seq.slice();
    var hookFirst = [n - 1].concat(seq.slice(0, n - 1));
    var woven = [];
    var lo = 0, hi = n - 1;
    while (lo <= hi) {
      woven.push(seq[lo]);
      if (lo !== hi) woven.push(seq[hi]);
      lo++; hi--;
    }
    return [standard, hookFirst, woven];
  }

  function orderOf(slots) {
    var out = [];
    for (var i = 0; i < slots.length; i++) if (slots[i] != null) out.push(slots[i]);
    return out;
  }

  /* ---------- 위치 편향 방지: 표시 순서 무작위 · 라벨 A/B/C ----------
     엔진 순위(state.cards 의 순서 = 1·2·3순위)는 그대로 두고,
     화면에 그리는 순서만 매번 섞습니다. A/B/C안은 '보이는 자리' 이름이고,
     기록·전송에는 원래 순위(rank)가 함께 남아 정확히 구분됩니다. */
  var CARD_LETTERS = ['A안', 'B안', 'C안'];

  /* 배열 모양으로만 붙이는 이름 — 순위를 암시하지 않습니다 */
  function cardName(order) {
    var n = order.length, i;
    var asc = true;
    for (i = 0; i < n; i++) if (order[i] !== i) { asc = false; break; }
    if (asc) return '표준 흐름';
    if (order[0] === n - 1) return '결과 선공개';
    var weave = true, lo = 0, hi = n - 1, p = 0;
    while (lo <= hi) {
      if (order[p++] !== lo) { weave = false; break; }
      lo++;
      if (lo <= hi) {
        if (order[p++] !== hi) { weave = false; break; }
        hi--;
      }
    }
    return weave ? '교차 배치' : '혼합 구성';
  }

  /* 표시 순서 섞기 (Fisher–Yates) */
  function shuffleIdx(len) {
    var idx = [], i, j, k, t;
    for (i = 0; i < len; i++) idx.push(i);
    for (j = len - 1; j > 0; j--) {
      k = Math.floor(Math.random() * (j + 1));
      t = idx[j]; idx[j] = idx[k]; idx[k] = t;
    }
    return idx;
  }

  /* state.cards(엔진 순위) → state.view(표시 순서)로 사본을 만들고 A/B/C안 라벨을 붙입니다 */
  function arrangeCards() {
    var cu = state.cards;
    state.view = shuffleIdx(cu.length).map(function (i) { return cu[i]; });
    /* 같은 설명이 두 번 나오면(예: 혼합 구성 · 혼합 구성) 첫 컷 번호로 구분합니다 */
    var seen = {};
    state.view.forEach(function (card) { seen[card.name] = (seen[card.name] || 0) + 1; });
    state.view.forEach(function (card, j) {
      card.disp = CARD_LETTERS[j] || ((j + 1) + '안');
      card.dispPos = j + 1;
      var name = card.name || '';
      if (name && seen[name] > 1) name += ' · 첫 컷 ' + (card.order[0] + 1) + '번';
      card.label = card.disp + (name ? ' · ' + name : '');
    });
  }

  function cardOf(order, mode, name, reasons) {
    var f = fillSlots(order, mode);
    return {
      rank: 0,
      name: name,
      label: name,          /* arrangeCards()가 'A안 · 이름'으로 바꿉니다 */
      mode: mode,
      order: order.slice(),
      slots: f.slots,
      counts: f.counts,
      rhythm: f.counts.join('-'),
      reasons: reasons || [],
      source: 'local'
    };
  }

  function buildLocalCards() {
    var n = state.cuts.length;
    var ords = patternOrders(n);
    var hasEmpty = n < BLOCKS * SLOTS_PER_BLOCK;
    var cards = [
      cardOf(ords[0], 'tail', '표준 흐름', hasEmpty ? [
        '올린 순서 그대로 4블록에 고르게 나눠 장면이 자연스럽게 이어집니다.',
        '블록마다 남는 칸은 여백으로 두어 숨 고를 틈을 만듭니다.'
      ] : [
        '올린 순서 그대로 4블록 × 3슬롯을 꽉 채웁니다.',
        '장면이 끊김 없이 이어지는 기본 구성입니다.'
      ]),
      cardOf(ords[1], 'tail', '결과 선공개', [
        '마지막 컷을 S01로 끌어올려 결과를 먼저 보여 주는 구성입니다.',
        '첫 3초에 결론을 던지고 나머지 컷으로 이유를 쌓습니다.'
      ]),
      cardOf(ords[2], 'head', hasEmpty ? '리듬 변주' : '교차 배치', hasEmpty ? [
        '앞뒤 컷을 번갈아 놓고 블록 앞칸을 여백으로 비운 변주입니다.',
        '같은 컷으로 다른 호흡을 시험할 때 씁니다.'
      ] : [
        '앞뒤 컷을 번갈아 놓아 중간에 장면이 크게 바뀝니다.',
        '같은 컷으로 다른 호흡을 시험할 때 씁니다.'
      ])
    ];
    cards.forEach(function (c, i) {
      c.rank = i + 1;
      c.source = 'local';
    });
    return cards;
  }

  /* 서버 응답 top[] → 카드. array 는 컷 번호(1부터)의 순서입니다. 점수는 오지 않습니다. */
  function cardsFromApi(top) {
    var cards = [];
    var seen = {};
    (top || []).forEach(function (item, i) {
      var arr = item && item.array ? item.array : null;
      if (!arr || arr.length !== state.cuts.length) return;
      var perm = [], bag = {};
      for (var k = 0; k < arr.length; k++) {
        var v = arr[k] - 1;
        if (typeof v !== 'number' || v < 0 || v >= state.cuts.length || bag[v]) return;
        bag[v] = 1;
        perm.push(v);
      }
      var key = perm.join(',');
      if (seen[key]) return;
      seen[key] = 1;
      var f = fillSlots(perm, 'tail');
      cards.push({
        rank: (typeof item.rank === 'number' && item.rank > 0) ? item.rank : (cards.length + 1),
        name: cardName(perm),
        label: cardName(perm),   /* arrangeCards()가 'A안 · 이름'으로 바꿉니다 */
        mode: 'tail',
        order: perm,
        slots: f.slots,
        counts: f.counts,
        rhythm: f.counts.join('-'),
        reasons: item.reason ? [String(item.reason)] : [],
        source: 'api',
        srvLabel: item.label || ''
      });
    });
    return cards;
  }

  /* ============================================================
     13. 3단계 — 배열 3가지 보여 주기 · 1개 선택
     ============================================================ */
  function cellsHTML(slots, lg) {
    var html = '<div class="board' + (lg ? ' board-lg' : '') + '">';
    for (var b = 0; b < BLOCKS; b++) {
      var from = b * SLOTS_PER_BLOCK;
      html += '<div class="blk">' +
        '<div class="blk-h"><b>블록 ' + (b + 1) + '</b><i>' + slotId(from) + '~' + slotId(from + SLOTS_PER_BLOCK - 1) + '</i></div>';
      for (var k = 0; k < SLOTS_PER_BLOCK; k++) {
        var gi = from + k;
        var cut = slots[gi];
        var sid = slotId(gi);
        if (cut == null || !state.cuts[cut]) {
          html += '<div class="cell empty"><span class="c-sid">' + sid + '</span><span class="c-empty">여백</span></div>';
        } else {
          var c = state.cuts[cut];
          var role = roleOf(cut);
          var img = c.thumb || c.src;
          html += '<div class="cell' + (img ? '' : ' cell-plan') + '">' +
            (img ? '<img src="' + img + '" alt="' + (cut + 1) + '번 컷" loading="lazy">' : '') +
            '<span class="c-sid">' + sid + '</span>' +
            '<span class="c-num">' + (cut + 1) + '</span>' +
            '<span class="c-role">' + esc(role.short) + '</span>' +
          '</div>';
        }
      }
      html += '</div>';
    }
    return html + '</div>';
  }

  function orderText(card) {
    var parts = [];
    for (var i = 0; i < card.slots.length; i++) {
      var s = card.slots[i];
      if (s != null) parts.push(String(s + 1));
    }
    return parts.join(' → ');
  }

  function emptyCount(card) {
    var n = 0;
    for (var i = 0; i < card.slots.length; i++) if (card.slots[i] == null) n++;
    return n;
  }

  function renderLegend() {
    var p = purposeObj();
    var hints = p && p.hints ? p.hints : ['여는 장면', '내용', '근거', '마무리'];
    var html = '<span class="lg-t">블록 흐름 힌트</span>';
    for (var b = 0; b < BLOCKS; b++) {
      html += '<span class="lg-i"><b>' + (b + 1) + '</b>' + esc(hints[b]) + '</span>';
    }
    el.flowLegend.innerHTML = html;
  }

  function startStep3() {
    state.cards = [];
    state.view = [];
    state.pickIdx = -1;
    state.cardsFrom = '';
    updateReady();
    renderLegend();
    el.step3Title.textContent = isPlan() ? '촬영표 A·B·C안 중 하나를 고르세요' : '배열 A·B·C안 중 하나를 고르세요';
    el.seqList.innerHTML = '<div class="axis-note"><span class="spin" aria-hidden="true"></span><p>' +
      (isPlan()
        ? '찍을 순서를 4블록으로 나눈 촬영표 3가지를 만들고 있습니다'
        : '목적에 맞는 배열 3가지를 만들고 있습니다') + '…</p></div>';
    el.resSub.textContent = isPlan()
      ? '4블록 × 3슬롯(' + slotId(0) + '~' + slotId(11) + ')에 촬영 순서를 배치한 3가지 안입니다. 컷 ' +
        state.cuts.length + '개 · 여백은 ‘여백’으로 표시됩니다.'
      : '4블록 × 3슬롯(' + slotId(0) + '~' + slotId(11) + ')에 컷을 배치한 3가지 안입니다. 컷 ' +
        state.cuts.length + '개 · 여백은 ‘여백’으로 표시됩니다.';
    showStep(3);
    scrollTop();
    state.step3At = performance.now();
    loadCards();
  }

  function loadCards() {
    var my = ++axisToken;
    var n = state.cuts.length;

    function local(msg) {
      if (my !== axisToken) return;
      state.cards = buildLocalCards();
      state.cardsFrom = 'local';
      arrangeCards();
      renderCards();
      if (msg) toast(msg, 3200);
    }

    askRecommend().then(function (data) {
      if (my !== axisToken) return;
      var cards = cardsFromApi(data && data.top);
      if (!cards.length) { local('추천을 받지 못해 기본 배열 3가지로 구성했습니다'); return; }
      state.cards = cards;
      state.cardsFrom = 'api';
      arrangeCards();
      renderCards();
    }).catch(function (err) {
      if (my !== axisToken) return;
      state.srvSession = '';
      local(relayHint(err));
    });
  }

  /* ---------- 개선 추천 동의 — 최초 1회만 묻고, 이후엔 상태 한 줄 ---------- */
  /* v3.5.2: 동의할 때 유튜브 · 인스타그램 · 틱톡 3개 채널 주소를 모두 받아 기억합니다 */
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
  /* 세 채널이 모두 기억되어 있는지 */
  function hasAllChannels() {
    for (var i = 0; i < CH_FIELDS.length; i++) {
      if (!draftOf(CH_FIELDS[i].key) && !savedOf(CH_FIELDS[i].key)) return false;
    }
    return true;
  }
  /* 재방문 한 줄 — @유튜브 · @인스타 · @틱톡 */
  function channelSummaryLine() {
    var hs = CH_FIELDS.map(function (f) { return channelHandle(savedOf(f.key)); }).filter(Boolean);
    return hs.length === 3 ? '(' + hs.join(' · ') + ')' : (hs.length ? '(채널 ' + hs.length + '개 기억)' : '');
  }

  function consentRowHTML() {
    var c = state.consent;
    var granted = c === true;
    var hasAll = hasAllChannels();

    /* 한 번 받아 둔 뒤에는 묻지 않고 한 줄로 — 3개 채널 중 빈 것이 있으면(구버전 동의) 한 번 더 받습니다 */
    if (!state.consentEditing && c !== null && (!granted || hasAll)) {
      var sum = granted ? channelSummaryLine() : '';
      return '<div class="consent-state">' +
        (granted
          ? '<b class="on">✓ 3일 뒤 성과 기반 맞춤 추천 적용 중' + (sum ? ' ' + esc(sum) : '') + '</b>'
          : '<b>기본 추천 적용 중</b>') +
        ' <button type="button" class="consent-edit" data-act="consent-edit">변경</button>' +
      '</div>';
    }

    var open = c !== false;        /* 체크 상태 — 미동의(declined)일 때만 꺼짐 */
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
            '<p class="ch-intro">영상은 보통 유튜브·인스타그램·틱톡 세 곳에 올리십니다. 세 채널의 3일 뒤 조회수를 함께 보면 다음 배열을 더 정확하게 골라 드립니다.</p>' +
            fieldsHTML +
            '<p class="ch-hint">한 번 넣으면 이 기기에서 다시 묻지 않습니다.</p>' +
          '</div>'
        : '') +
      (state.consentEditing ? '<button type="button" class="consent-close" data-act="consent-close">닫기</button>' : '') +
    '</div>';
  }

  function renderCards() {
    el.seqList.innerHTML = '';
    var view = state.view.length ? state.view : state.cards;
    view.forEach(function (card, i) {
      var on = state.pickIdx === i;
      var article = document.createElement('article');
      /* 위치·순위를 암시하는 강조는 쓰지 않습니다(맨 위 카드가 늘 좋아 보이는 편향 방지) */
      article.className = 'res array-card' + (on ? ' picked' : '');
      article.tabIndex = 0;
      article.setAttribute('role', 'radio');
      article.setAttribute('aria-checked', on ? 'true' : 'false');

      var reasons = (card.reasons && card.reasons.length ? card.reasons : ['컷을 12슬롯에 배치한 안입니다.']).slice(0, 2);

      article.innerHTML =
        '<div class="res-head">' +
          '<span class="pick-dot" aria-hidden="true"></span>' +
          '<b class="arr-label">' + esc(card.label) + '</b>' +
          '<span class="arr-meta">' + card.order.length + '컷 · 리듬 ' + card.rhythm + '</span>' +
        '</div>' +
        cellsHTML(card.slots, false) +
        '<div class="order-line small"><span class="ol-label">컷 번호 순서</span><b>' + orderText(card) + '</b></div>' +
        '<p class="arr-note">여백 ' + emptyCount(card) + '칸 · ' + card.order.length + '컷을 4블록에 나눠 배치</p>' +
        '<ul class="reasons">' + reasons.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
        (on ? consentRowHTML() : '') +
        '<button class="btn card-go ' + (on ? 'primary' : 'ghost') + '" type="button">' +
          (on ? '이 배열로 확정' : '이 배열 선택') + '</button>';

      function pick() { pickCard(i); }
      article.addEventListener('click', function (e) {
        if (e.target.closest('button, .consent, .consent-state')) return;
        pick();
      });
      article.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
      });
      var btn = article.querySelector('.card-go');
      btn.addEventListener('click', function () {
        if (state.pickIdx === i) { confirmArray(); return; }
        pick();
        toast('‘' + card.label + '’을 골랐습니다. 한 번 더 누르면 확정됩니다', 2200);
      });

      el.seqList.appendChild(article);
    });
  }

  function pickCard(i) {
    state.pickIdx = i;
    renderCards();
    var nodes = el.seqList.querySelectorAll('.array-card');
    if (nodes[i]) scrollToEl(nodes[i]);
  }

  /* ---------- 확정 ---------- */
  function confirmArray() {
    var card = (state.view.length ? state.view : state.cards)[state.pickIdx];
    if (!card) return;

    /* 동의는 최초 1회만 묻고 기억합니다. 확정 시점의 체크 상태를 그대로 저장합니다. */
    var cb = el.seqList.querySelector('#consentD3');
    if (cb) state.consent = !!cb.checked;
    if (state.consent === null) state.consent = false;

    /* v3.5.2 — 동의 ON이면 유튜브 · 인스타그램 · 틱톡 3개 채널 주소가 모두 필수 */
    var vDraft = {
      yt: el.seqList.querySelector('#ytChannel'),
      ig: el.seqList.querySelector('#igChannel'),
      tt: el.seqList.querySelector('#ttChannel')
    };
    if (vDraft.yt) state.ytDraft = String(vDraft.yt.value || '').trim();
    if (vDraft.ig) state.igDraft = String(vDraft.ig.value || '').trim();
    if (vDraft.tt) state.ttDraft = String(vDraft.tt.value || '').trim();
    if (state.consent === true) {
      for (var fi = 0; fi < CH_FIELDS.length; fi++) {
        var f = CH_FIELDS[fi];
        if (draftOf(f.key)) continue;
        var fErr = el.seqList.querySelector('#' + f.err);
        if (fErr) fErr.hidden = false;
        var fIn = vDraft[f.key];
        if (fIn) {
          fIn.classList.add('bad');
          try { fIn.focus(); scrollToEl(fIn); } catch (e1) {}
        }
        toast('동의 시 ' + f.label + '를 입력해 주세요', 3000);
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
    state.consentEditing = false;

    var elapsedMs = Math.max(0, Math.round(performance.now() - state.step3At));
    if (el.videoName) state.memo = String(el.videoName.value || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    var p = purposeObj(), ind = industryObj();

    var chosen = {
      id: state.srvSession || newSessionId(),   /* 서버가 만든 session_id 가 있으면 그값 */
      ts: Date.now(),
      schema: 'v3.6.1',
      appVersion: APP_VER,
      shootMode: state.mode,
      memo: state.memo || '',
      contentType: contentObj(state.contentType).id,
      contentTypeLabel: contentLabel(),
      consentD3: state.consent === true,
      youtubeChannel: state.consent === true ? normChannel(state.ytChannel, 'yt') : '',
      instagramChannel: state.consent === true ? normChannel(state.igChannel, 'ig') : '',
      tiktokChannel: state.consent === true ? normChannel(state.ttChannel, 'tt') : '',
      purposeId: p.id,
      purposeName: p.name,
      industryId: ind ? ind.id : '',
      industryName: ind ? ind.name : '',
      catName: p.name,
      cutCount: state.cuts.length,
      arrayLabel: card.label,
      rank: card.rank,                 /* 엔진 추천 순위 (1·2·3) — 고른 카드가 화면 몇 번째였든 이 값이 진짜 순위 */
      disp: card.disp || '',           /* 화면에서 본 이름 (A안/B안/C안) */
      dispPos: card.dispPos || 0,      /* 화면 몇 번째 카드였는지 (1·2·3) */
      displayOrder: (state.view.length ? state.view : state.cards).map(function (c) { return c.rank; }),
      rhythm: card.rhythm,
      counts: card.counts.slice(),
      order: card.order.slice(),
      perm: card.order.slice(),
      slots: card.slots.slice(),
      slotsText: slotsText(card),
      roles: card.order.map(function (ci) { return roleOf(ci).name; }),
      shorts: card.order.map(function (ci) { return roleOf(ci).short; }),
      cutRoles: state.cuts.map(function (c, i) { return (i + 1) + '번 ' + roleOf(i).name; }),
      elapsedSec: Math.round(elapsedMs / 100) / 10,
      thumbs: card.order.map(function (ci) {
        var c = state.cuts[ci];
        return c ? (c.thumb || c.src) : '';
      }),
      voice: DEFAULT_PROD.voice,
      visual: DEFAULT_PROD.visual,
      cards: state.cards.map(function (c) {
        return {
          rank: c.rank, label: c.label, name: c.name || '',
          disp: c.disp || '', dispPos: c.dispPos || 0,
          order: c.order.slice(), rhythm: c.rhythm,
          slots: c.slots.slice(), reasons: c.reasons.slice()
        };
      }),
      cardsFrom: state.cardsFrom
    };
    state.chosen = chosen;

    var sessions = lsGet(K_SESSIONS, []);
    sessions.unshift(chosen);
    if (sessions.length > MAX_SESSIONS) sessions = sessions.slice(0, MAX_SESSIONS);
    if (!lsSet(K_SESSIONS, sessions)) lsSet(K_SESSIONS, sessions.slice(0, 4));

    saveShared({
      sid: chosen.id,
      rank: chosen.rank,
      array: chosen.order.map(function (x) { return x + 1; }),
      top0: (state.srvTop && state.srvTop[0] && state.srvTop[0].array) || null,
      title: chosen.memo || '',
      purpose_id: chosen.purposeId,
      industry_id: chosen.industryId || '',
      content_type: chosen.contentType,
      cut_count: chosen.cutCount,
      at: Date.now()
    });

    renderDone();
    showStep(4);
    scrollTop();
    pushSelect(chosen);      /* 서버 기록은 화면을 막지 않고 뒤에서 보냅니다 */
  }

  function slotsText(card) {
    var out = [];
    for (var i = 0; i < card.slots.length; i++) {
      var v = card.slots[i];
      out.push(v == null ? '-' : String(v + 1));
    }
    return out.join(',');
  }

  function buildConfirmLog(ch) {
    return {
      event: 'array_confirmed',
      session_id: ch.id,
      shoot_mode: ch.shootMode === 'plan' ? 'plan' : 'real',
      category: ch.purposeName + ' (' + (ch.industryName || '업종 미선택') + ')',
      cut_tags: ch.roles.join(' > ') + ' | ' + ch.cutCount + '컷 · 리듬 ' + ch.rhythm,
      top3: JSON.stringify(buildRecipePayload(ch)),
      chosen_order: ch.order.map(function (x) { return x + 1; }).join('>') +
        ' | rhythm ' + ch.rhythm +
        ' | slots ' + ch.slotsText,
      chosen_rank: String(ch.rank),
      chosen_display: ch.disp || '',
      elapsed_sec: String(ch.elapsedSec),
      youtube_url: ch.youtubeChannel || '',
      instagram_url: ch.instagramChannel || '',
      tiktok_url: ch.tiktokChannel || '',
      ts: new Date().toISOString()
    };
  }

  function buildRecipePayload(ch) {
    var slotArr = [];
    for (var i = 0; i < ch.slots.length; i++) {
      var v = ch.slots[i];
      slotArr.push({
        s: slotId(i),
        block: Math.floor(i / SLOTS_PER_BLOCK) + 1,
        cut: v == null ? null : v + 1,
        role: v == null ? null : roleOf(v).name
      });
    }
    return {
      schema_version: 'v3.6.1',
      app_version: APP_VER,
      shoot_mode: ch.shootMode === 'plan' ? 'plan' : 'real',
      session_id: ch.id,
      memo: ch.memo || '',
      content_type: ch.contentType || DEFAULT_CONTENT_TYPE,
      content_type_label: ch.contentTypeLabel || contentObj(ch.contentType).label,
      consent_d3: ch.consentD3 === true,
      youtube_channel: ch.youtubeChannel || '',
      instagram_channel: ch.instagramChannel || '',
      tiktok_channel: ch.tiktokChannel || '',
      d3_link: ch.consentD3 ? d3Link(ch.id) : '',
      cut_count: ch.cutCount,
      purpose: ch.purposeName,
      purpose_id: ch.purposeId,
      industry: ch.industryName,
      order: ch.order.map(function (x) { return x + 1; }).join('>'),
      rhythm: ch.rhythm,
      slots_compact: ch.slotsText,
      array_label: ch.arrayLabel,
      array_engine_rank: ch.rank,
      display_letter: ch.disp || '',
      display_position: ch.dispPos || 0,
      display_order: (ch.displayOrder || []).join('>'),
      array_selected: {
        label: ch.arrayLabel,
        rank: ch.rank,
        display: ch.disp || '',
        display_position: ch.dispPos || 0,
        order: ch.order.map(function (x) { return x + 1; }).join('>'),
        rhythm: ch.rhythm,
        counts: ch.counts,
        slots: slotArr,
        empty_slots: ch.slots.filter(function (v) { return v == null; }).length
      },
      cut_roles: ch.cutRoles,
      array_cards: ch.cards.map(function (c) {
        return {
          rank: c.rank, label: c.label,
          display: c.disp || '', display_position: c.dispPos || 0,
          order: c.order.map(function (x) { return x + 1; }).join('>'),
          rhythm: c.rhythm, slots: c.slots.map(function (v) { return v == null ? null : v + 1; }),
          reasons: c.reasons
        };
      }),
      cards_source: ch.cardsFrom,
      prod_default: { voice: ch.voice, visual: ch.visual },
      elapsed_sec: ch.elapsedSec,
      session_id: ch.id
    };
  }

  /* ============================================================
     14. 4단계 — 확정 화면 · 복사
     ============================================================ */
  function copySummary(ch) {
    var w = ch.shootMode === 'plan' ? modeWordsPlan() : modeWordsReal();
    var lines = [];
    lines.push(w.title + ' — ' + ch.arrayLabel);
    lines.push('제작 방식: ' + w.name);
    lines.push('목적: ' + ch.purposeName + (ch.industryName ? ' · 업종: ' + ch.industryName : ' · 업종 미선택'));
    lines.push('컷 ' + ch.cutCount + '개 · 리듬 ' + ch.rhythm + ' · 여백 ' +
      ch.slots.filter(function (v) { return v == null; }).length + '칸');
    lines.push('');
    lines.push('[12슬롯 배치]');
    for (var b = 0; b < BLOCKS; b++) {
      var row = [];
      for (var k = 0; k < SLOTS_PER_BLOCK; k++) {
        var gi = b * SLOTS_PER_BLOCK + k;
        var v = ch.slots[gi];
        row.push(slotId(gi) + ' ' + (v == null ? '여백' : (v + 1) + '번·' + roleOf(v).short));
      }
      lines.push('블록 ' + (b + 1) + ': ' + row.join(' / '));
    }
    lines.push('');
    lines.push('컷 순서: ' + ch.order.map(function (x) { return (x + 1) + '번 컷'; }).join(' → '));
    ch.order.forEach(function (ci, i) {
      lines.push('  ' + (i + 1) + ') ' + (ci + 1) + '번 컷 · ' + roleOf(ci).name);
    });
    lines.push('');
    lines.push('[제작 기본 세팅]');
    lines.push('화자: ' + lbl(VOICE_SPEC, 'persona', ch.voice.voice_persona) + ' · ' + lbl(VOICE_SPEC, 'tempo', ch.voice.voice_tempo));
    lines.push('첫 3초: ' + lbl(VOICE_SPEC, 'hook', ch.voice.voice_hook) + ' · 배경음: ' + lbl(VOICE_SPEC, 'bgm', ch.voice.voice_bgm));
    lines.push('자막: ' + lbl(VIS_SPEC, 'subtitle', ch.visual.vis_subtitle));
    lines.push('화면: ' + lbl(VIS_SPEC, 'layout', ch.visual.vis_layout) + ' · ' +
      lbl(VIS_SPEC, 'motion', ch.visual.vis_motion) + ' · ' + lbl(VIS_SPEC, 'rhythm', ch.visual.vis_rhythm));
    lines.push('규격: 1080×1920 · 30fps · 음량 -14 LUFS / True Peak -1.0 dBTP');
    if (ch.memo) lines.push('이번 영상: ' + ch.memo);
    lines.push('영상 성격: ' + (ch.contentTypeLabel || contentObj(ch.contentType).label));
    lines.push('');
    lines.push(ch.consentD3
      ? '[세션 ID: ' + ch.id + ' | 성과 자동 기록: ' + d3Link(ch.id) + ']'
      : '[세션 ID: ' + ch.id + ' | 성과 기록 미동의 · 기본 추천]');
    if (ch.consentD3) {
      var chs = [];
      if (ch.youtubeChannel) chs.push('유튜브 ' + (channelHandle(ch.youtubeChannel) || '-'));
      if (ch.instagramChannel) chs.push('인스타그램 ' + (channelHandle(ch.instagramChannel) || '-'));
      if (ch.tiktokChannel) chs.push('틱톡 ' + (channelHandle(ch.tiktokChannel) || '-'));
      lines.push('성과 확인 채널: ' + chs.join(' · '));
    }
    return lines.join('\n');
  }

  function renderDone() {
    var ch = state.chosen;
    var w = ch.shootMode === 'plan' ? modeWordsPlan() : modeWordsReal();
    if (el.doneTitle) el.doneTitle.textContent = ch.shootMode === 'plan' ? '촬영표를 확정했습니다' : '편집 순서를 확정했습니다';
    if (el.copyLabel) el.copyLabel.textContent = w.label;
    if (el.copyBtn) el.copyBtn.textContent = w.btn;
    var summary = [ch.purposeName + (ch.industryName ? ' · ' + ch.industryName : '')];
    if (ch.memo) summary.push(ch.memo);
    summary.push(ch.cutCount + '컷');
    el.doneSub.textContent = summary.join(' · ');
    el.orderNums.textContent = orderText({ slots: ch.slots });
    el.finalBoard.innerHTML = cellsHTML(ch.slots, true);
    el.finalRoles.innerHTML = (function () {
      var html = '';
      for (var i = 0; i < ch.slots.length; i++) {
        var v = ch.slots[i];
        if (v == null) {
          html += '<li class="blank"><span class="fn">' + slotId(i) + '</span>' +
            '<span class="fr">여백</span><span class="fs">비워 둠</span></li>';
        } else {
          html += '<li><span class="fn">' + slotId(i) + '</span>' +
            '<span class="fr">' + esc(roleOf(v).name) + '</span>' +
            '<span class="fs">' + (v + 1) + '번 컷</span></li>';
        }
      }
      return html;
    })();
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
    el.prodBox.open = false;

    state.memo = ch.memo || '';
    if (el.videoName) el.videoName.value = ch.memo || '';
  }

  function showStep(n) {
    el.step1.hidden = n !== 1;
    el.step2.hidden = n !== 2;
    el.step3.hidden = n !== 3;
    el.step4.hidden = n !== 4;
    el.hero.hidden = n !== 1;
  }

  /* ============================================================
     15. 전송 (Apps Script 중계 — select · outcome)
        화면은 먼저 그려 두고, 실패하면 기기에 쌓아 두었다가 다음에 다시 보냅니다.
     ============================================================ */
  function relayReady() { return !!relayUrl(); }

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
    if (!relayReady()) return;
    var q = lsGet(K_OUTBOX, []).filter(function (x) { return x && typeof x.op === 'string'; });
    if (!q.length) { lsSet(K_OUTBOX, []); return; }
    lsSet(K_OUTBOX, []);
    q.forEach(function (item) {
      relayPostOnce(item.op, item.body).catch(function (err) {
        /* 값 자체가 틀려 거절된 것은 다시 쌓지 않습니다 */
        if (err && err.status >= 400 && err.status < 500) return;
        queueLog(item);
      });
    });
  }

  /* 확정 → op:'select' (동의했을 때만 3채널 주소를 함께) */
  function selectBody(ch) {
    var body = {
      schema_version: SCHEMA_VER,
      app_version: APP_VER,
      data_source: relayData(),
      session_id: ch.id,
      chosen_rank: ch.rank,
      array: ch.order.map(function (x) { return x + 1; }),
      elapsed_sec: ch.elapsedSec,
      consent_d3: ch.consentD3 === true,
      video_title: ch.memo || ''
    };
    if (ch.consentD3 === true) {
      body.youtube_channel = ch.youtubeChannel || '';
      body.instagram_channel = ch.instagramChannel || '';
      body.tiktok_channel = ch.tiktokChannel || '';
    }
    return body;
  }

  function pushSelect(ch) {
    if (!relayReady()) { setSendState('기기 저장만', '서버 주소가 비어 있습니다'); return Promise.resolve(false); }
    setSendState('서버 기록 중', ch.id);
    return relayPostOnce('select', selectBody(ch)).then(function (d) {
      setSendState('서버 기록 완료', (d && d.session_id ? d.session_id : ch.id) +
        (ch.consentD3 === true && d && d.channel_recorded === false ? ' · 채널 주소는 저장되지 않았습니다' : ''));
      return true;
    }).catch(function (err) {
      queueLog({ op: 'select', body: selectBody(ch), at: Date.now() });
      setSendState('기기 저장 · 전송 대기', relayHint(err));
      return false;
    });
  }

  /* ============================================================
     16. 성과 기록 탭
     ============================================================ */
  function sessionLabel(s, due) {
    var parts = [s.id];
    if (s.memo) parts.push(s.memo);
    var name = String(s.purposeName || s.catName || '').split(' ')[0];
    parts.push(fmtDay(s.ts) + (name ? ' ' + name : ''));
    if (due) parts.push('기록 필요');
    return parts.join(' · ');
  }

  function sessionOptions() {
    var sessions = lsGet(K_SESSIONS, []);
    var due = dueSessions();
    var dueIds = {};
    for (var d = 0; d < due.length; d++) dueIds[due[d].id] = 1;
    var keep = el.sessionPick.value;
    el.sessionPick.innerHTML = '';
    var none = document.createElement('option');
    none.value = '';
    none.textContent = sessions.length ? '선택 안 함 (직접 입력)' : '아직 확정한 배열이 없습니다';
    el.sessionPick.appendChild(none);
    sessions.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s.id;
      o.textContent = sessionLabel(s, !!dueIds[s.id]);
      el.sessionPick.appendChild(o);
    });
    if (keep) {
      for (var i = 0; i < el.sessionPick.options.length; i++) {
        if (el.sessionPick.options[i].value === keep) { el.sessionPick.value = keep; break; }
      }
    }
  }

  function renderPerfList() {
    var list = lsGet(K_PERF, []);
    if (!list.length) {
      el.perfList.innerHTML = '<p class="perf-empty">아직 기록이 없습니다. 게시한 영상의 성과를 남기면 여기에 쌓입니다.</p>';
      return;
    }
    var sessions = lsGet(K_SESSIONS, []);
    el.perfList.innerHTML = list.map(function (p) {
      var url = /^https?:\/\//.test(p.youtube_url || '') ? p.youtube_url : '';
      var found = null;
      for (var i = 0; i < sessions.length; i++) if (sessions[i].id === p.session_id) found = sessions[i];
      var recipe = found && found.voice && found.visual
        ? '<br><span style="color:#6b727a">' + esc(lbl(VOICE_SPEC, 'tempo', found.voice.voice_tempo)) + ' / ' +
          esc(lbl(VIS_SPEC, 'layout', found.visual.vis_layout)) + ' · ' + esc(lbl(VIS_SPEC, 'rhythm', found.visual.vis_rhythm)) + '</span>'
        : '';
      return '<div class="perf-item">' +
        '<div class="perf-top"><span class="tag">' + esc(p.reaction || '기록') + '</span>' +
          '<span>' + fmtTime(p.ts) + '</span>' +
          (typeof p.views === 'number' ? '<span>· 조회 ' + p.views.toLocaleString('ko-KR') + '</span>' : '') +
          (p.channel ? '<span>· ' + esc(p.channel) + '</span>' : '') +
        '</div>' +
        '<div class="perf-main">' + (url
          ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(url) + '</a>'
          : esc(p.youtube_url || '')) +
          (p.tiktok_url ? '<br><span style="color:#6b727a">틱톡 ' + esc(p.tiktok_url) + '</span>' : '') +
          (p.session_id ? '<br><span style="color:#6b727a">' + esc(p.session_id) + (found && found.memo ? ' · ' + esc(found.memo) : '') + (p.category ? ' · ' + esc(p.category) : '') + '</span>' : '') +
          recipe +
        '</div></div>';
    }).join('');
  }

  function submitPerf(e) {
    e.preventDefault();
    var yt = el.yt.value.trim();
    var tt = el.tt.value.trim();
    var viewsRaw = el.views ? String(el.views.value || '').replace(/[,\s]/g, '') : '';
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
    /* 조회수 — 서버 학습에는 이 숫자만 들어갑니다(주소·채널명은 보내지 않음) */
    if (!/^\d{1,9}$/.test(viewsRaw)) {
      if (el.viewsErr) el.viewsErr.hidden = false;
      if (el.views) el.views.classList.add('bad');
      ok = false;
    } else {
      if (el.viewsErr) el.viewsErr.hidden = true;
      if (el.views) el.views.classList.remove('bad');
    }
    if (!ok) { el.perfMsg.hidden = true; return; }

    var sid = el.sessionPick.value || el.sessionManual.value.trim();
    if (!sid) {
      el.perfMsg.hidden = false;
      el.perfMsg.className = 'form-msg info';
      el.perfMsg.textContent = '어떤 영상인지(세션)를 먼저 골라 주세요.';
      return;
    }
    var views = Number(viewsRaw);
    var chType = el.chType && el.chType.value ? el.chType.value : 'youtube_shorts';
    var sessions = lsGet(K_SESSIONS, []);
    var found = null;
    for (var i = 0; i < sessions.length; i++) if (sessions[i].id === sid) found = sessions[i];

    var record = {
      ts: Date.now(),
      session_id: sid,
      channel: el.channel.value.trim(),
      channel_type: chType,
      views: views,
      youtube_url: yt,
      tiktok_url: tt,
      reaction: state.reaction,
      category: found ? (found.purposeName || found.catName) : '',
      chosen_order: found ? (found.order || found.perm || []).map(function (p) { return p + 1; }).join('>') : '',
      chosen_rank: found ? found.rank : ''
    };

    var list = lsGet(K_PERF, []);
    list.unshift(record);
    if (list.length > 50) list = list.slice(0, 50);
    lsSet(K_PERF, list);
    sessionOptions();

    /* op:'outcome' — 조회수·유형만 보냅니다(주소·채널명은 이 기기에만) */
    var outcome = {
      schema_version: SCHEMA_VER,
      app_version: APP_VER,
      data_source: relayData(),
      session_id: sid,
      d_plus: 3,
      measured_at: new Date().toISOString(),
      channel: { type: chType },
      metrics: { views: views }
    };
    if (found && found.rank) {
      outcome.chosen_rank = found.rank;
      outcome.array = (found.order || found.perm || []).map(function (x) { return x + 1; });
    }

    relayPostOnce('outcome', outcome).then(function (d) {
      el.perfMsg.hidden = false;
      el.perfMsg.className = 'form-msg ok';
      el.perfMsg.textContent = '기록을 보냈습니다. 다음 배열을 맞추는 데 쓰입니다.' +
        (d && typeof d.relative_score === 'number' ? ' (상대 성과 ' + d.relative_score + '배)' : '');
    }).catch(function (err) {
      var rejected = err && err.status >= 400 && err.status < 500;
      if (!rejected) queueLog({ op: 'outcome', body: outcome, at: Date.now() });
      el.perfMsg.hidden = false;
      el.perfMsg.className = 'form-msg ' + (rejected ? 'info' : 'ok');
      el.perfMsg.textContent = (err && err.code === 'unknown_session')
        ? '이 기기에는 남겼습니다. 다만 서버에 없는 세션이라 학습에는 쓰이지 않습니다.'
        : '이 기기에 기록했습니다. 서버가 켜지면 함께 보내집니다.';
    });

    renderPerfList();
    el.channel.value = '';
    el.yt.value = '';
    el.tt.value = '';
    state.reaction = null;
    var chips = el.reactionChips.querySelectorAll('.chip');
    for (var k = 0; k < chips.length; k++) chips[k].setAttribute('aria-checked', 'false');
    el.sessionManual.value = '';
    try { el.perfMsg.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {}
  }

  /* ============================================================
     17. 내보내기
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
      '컷수', '리듬', '슬롯', 'voice_persona', 'voice_tempo', 'vis_subtitle', 'vis_layout', 'vis_rhythm'];
    var rows = [head.join(',')];
    list.forEach(function (p) {
      var s = byId[p.session_id] || {};
      var v = s.voice || {}, z = s.visual || {};
      rows.push([
        new Date(p.ts).toISOString(), p.session_id, p.channel, p.youtube_url, p.tiktok_url, p.reaction,
        p.category, s.industryName || '', p.chosen_order,
        s.cutCount || '', s.rhythm || '', s.slotsText || '',
        v.voice_persona || '', v.voice_tempo || '', z.vis_subtitle || '', z.vis_layout || '', z.vis_rhythm || ''
      ].map(csvCell).join(','));
    });
    download('ordercut-성과기록-' + new Date().toISOString().slice(0, 10) + '.csv',
      '\ufeff' + rows.join('\n'), 'text/csv;charset=utf-8');
    toast('CSV 파일을 내려받았습니다');
  }

  function exportJson() {
    var data = {
      app: 'OrderCut',
      schema_version: 'v3.6.1',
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
     18. 탭 · 설치
     ============================================================ */
  function switchTab(name) {
    var isOrder = name === 'order';
    el.viewOrder.hidden = !isOrder;
    el.viewPerf.hidden = isOrder;
    if (el.foot) el.foot.hidden = !isOrder;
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
     19. 이벤트
     ============================================================ */
  el.toStep2.addEventListener('click', function () {
    if (!state.purposeId || !videoNameOk()) return;
    renderCutGrid(true);
    showStep(2);
    scrollTop();
  });
  el.backTo1.addEventListener('click', function () { showStep(1); scrollTop(); });
  el.backTo2.addEventListener('click', function () {
    state.cards = [];
    state.view = [];
    state.pickIdx = -1;
    axisToken++;
    showStep(2);
    scrollTop();
  });
  el.sampleBtn.addEventListener('click', fillSamples);
  el.addCut.addEventListener('click', addCut);
  if (el.modeSeg) {
    el.modeSeg.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.mode-btn') : null;
      if (!btn) return;
      var m = btn.getAttribute('data-mode');
      if (m === state.mode) return;
      setMode(m);
    });
  }
  el.toResult.addEventListener('click', function () {
    if (el.toResult.disabled) return;
    startStep3();
  });

  el.copyBtn.addEventListener('click', function () {
    var text = el.copyText.textContent;
    var w = modeWords();
    function done() { toast(w.copied, 2800); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); });
    } else { fallbackCopy(text); }
  });
  function copyPlain(text, msg) {
    function done() { toast(msg || '복사했습니다', 2800); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); });
    } else { fallbackCopy(text); }
  }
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
    state.cuts = emptyCuts(DEFAULT_CUTS);
    state.cards = [];
    state.view = [];
    state.pickIdx = -1;
    state.chosen = null;
    state.srvSession = '';
    state.srvTop = [];
    state.memo = '';
    state.contentType = DEFAULT_CONTENT_TYPE;
    state.cardsFrom = '';
    state.consentEditing = false;
    state.memo = '';
    if (el.videoName) el.videoName.value = '';
    renderContentChips();
    refreshNextState();
    renderCutGrid(false);
    showStep(1);
    scrollTop();
  });

  /* 숨김 보조 경로 — 최하단 링크로 성과 기록 화면 열기/되돌아오기 */
  el.toPerf.addEventListener('click', function () {
    switchTab('perf');
    if (state.chosen) {
      sessionOptions();
      el.sessionPick.value = state.chosen.id;
      state.perfSessionId = state.chosen.id;
    }
  });
  el.backToOrder.addEventListener('click', function () { switchTab('order'); });

  /* ---------- v3.3.1: 이번 영상 이름(Step 1 필수) · 개선 추천 동의(최초 1회) ---------- */
  if (el.videoName) {
    el.videoName.addEventListener('input', function () {
      setMemo(el.videoName.value);
      refreshNextState();
    });
  }

  /* v3.6.1 — 영상 성격 4칩 (하나만 선택) */
  if (el.contentTypeChips) {
    el.contentTypeChips.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.ct-chip') : null;
      if (!btn) return;
      setContentType(btn.getAttribute('data-ct'));
    });
  }

  el.seqList.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'ytChannel') {
      state.ytDraft = String(t.value || '').trim();
      t.classList.remove('bad');
      var ytErr = el.seqList.querySelector('#ytChErr');
      if (ytErr && state.ytDraft) ytErr.hidden = true;
    } else if (t.id === 'igChannel') {
      state.igDraft = String(t.value || '').trim();
      t.classList.remove('bad');
      var igErr = el.seqList.querySelector('#igChErr');
      if (igErr && state.igDraft) igErr.hidden = true;
    } else if (t.id === 'ttChannel') {
      state.ttDraft = String(t.value || '').trim();
      t.classList.remove('bad');
      var ttErr = el.seqList.querySelector('#ttChErr');
      if (ttErr && state.ttDraft) ttErr.hidden = true;
    }
  });

  el.seqList.addEventListener('change', function (e) {
    var cb = e.target.closest ? e.target.closest('#consentD3') : null;
    if (!cb) return;
    state.consent = !!cb.checked;
    state.consentEditing = false;
    saveConsent(state.consent);
    renderCards();
    toast(state.consent
      ? '3일 뒤 성과 기반 맞춤 추천을 적용합니다. 유튜브·인스타그램·틱톡 주소를 넣어 주세요'
      : '기본 추천으로 진행합니다. 언제든 변경할 수 있어요', 2800);
  });
  el.seqList.addEventListener('click', function (e) {
    var act = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!act) return;
    if (act.getAttribute('data-act') === 'consent-edit') {
      state.consentEditing = true;
      renderCards();
      scrollToEl(el.seqList.querySelector('.consent'));
    } else if (act.getAttribute('data-act') === 'consent-close') {
      state.consentEditing = false;
      renderCards();
    }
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
     20. 시작
     ============================================================ */
  /* ---------- 링크로 열린 세션 선택 (?tab=d3&sid=…) ---------- */
  function prefSession(sid) {
    if (!sid) return;
    sessionOptions();
    var hit = false;
    for (var i = 0; i < el.sessionPick.options.length; i++) {
      if (el.sessionPick.options[i].value === sid) { hit = true; break; }
    }
    state.perfSessionId = sid;
    if (hit) {
      el.sessionPick.value = sid;
      el.sessionManual.hidden = true;
      el.sessionManual.value = '';
    } else {
      el.sessionPick.value = '';
      el.sessionManual.hidden = false;
      el.sessionManual.value = sid;
      toast('이 기기에 없는 세션입니다. 세션 ID는 그대로 두었습니다', 3400);
    }
  }

  function applyQuery() {
    var params;
    try { params = new URLSearchParams(location.search); } catch (e) { return; }
    var tab = String(params.get('tab') || '').toLowerCase();
    var sid = String(params.get('sid') || '').trim().slice(0, 40);
    if (sid) state.perfSessionId = sid;
    var wantPerf = (tab === 'd3' || tab === 'perf' || tab === 'performance');
    if (!wantPerf) return;
    switchTab('perf');
    if (sid) { prefSession(sid); return; }
    var due = dueSessions();
    if (due.length) prefSession(due[due.length - 1].id);
  }

  renderPurposes();
  renderIndustries();
  renderContentChips();
  renderModeUI();
  renderCutGrid(false);
  sessionOptions();
  renderPerfList();
  applyQuery();
  flushOutbox();
  warmApi();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/ordercut/array/sw.js', { scope: '/ordercut/array/' }).catch(function () {});
    });
  }

  /* 검증용 훅 (채점 함수·가중치는 서버에만 있으므로 여기에 없습니다) */
  window.__oc = {
    state: state, PURPOSES: PURPOSES, INDUSTRIES: INDUSTRIES,
    VOICE_SPEC: VOICE_SPEC, VIS_SPEC: VIS_SPEC, DEFAULT_PROD: DEFAULT_PROD,
    MIN_CUTS: MIN_CUTS, MAX_CUTS: MAX_CUTS,
    addCut: addCut, removeCut: removeCut, fillSamples: fillSamples,
    startStep3: startStep3, pickCard: pickCard, confirmArray: confirmArray,
    buildLocalCards: buildLocalCards, buildRecipePayload: buildRecipePayload,
    arrangeCards: arrangeCards, shuffleIdx: shuffleIdx, cardName: cardName,
    buildConfirmLog: buildConfirmLog, copySummary: copySummary,
    showStep: showStep, relayReady: relayReady, relayUrl: relayUrl, relayPost: relayPost,
    askRecommend: askRecommend, recommendBody: recommendBody, selectBody: selectBody, pushSelect: pushSelect,
    APP_VER: APP_VER, dueSessions: dueSessions,
    d3Link: d3Link, prefSession: prefSession,
    setMemo: setMemo, copySummaryOf: copySummary,
    CONTENT_TYPES: CONTENT_TYPES, setContentType: setContentType, contentLabel: contentLabel,
    readConsent: readConsent, saveConsent: saveConsent, renderCards: renderCards,
    consentRowHTML: consentRowHTML, channelHandle: channelHandle, normChannel: normChannel,
    readChannel: readChannel, saveChannel: saveChannel,
    readShared: readShared, saveShared: saveShared
  };
})();
