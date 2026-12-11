/* ============================================================
   OrderCut · 음성오더컷 (v1.0.6)
   · 화면에는 목소리 선택만 제시합니다(배열·영상 선택 없음).
   · 목적·업종에 어울리는 한국어 목소리 3가지를 'A안 · B안 · C안'으로 보여 주고,
     표시 순서는 화면에 그릴 때마다 Fisher–Yates로 섞습니다(위치 편향 방지).
     내부 추천 순위(engine_rank)는 상태·요청 데이터에 그대로 보존합니다.
   · 각 카드의 '5초 미리듣기'는 브라우저 Web Speech API로 실제 발성하고,
     음성을 못 쓰는 환경에서는 Web Audio 톤으로 대신하며 UI 상태는 같게 동작합니다.
   · 첫 3초 훅 톤·말속도·BGM은 사용자가 고르지 않습니다. 목적에 맞춰 자동으로 정합니다.
   · 음성 전용 백엔드 연결 전이므로 확정 시 이 기기에 저장하고,
     추후 API 연동용 payload 구조를 화면에 함께 보여 줍니다. (Google Form 전송 없음)
   · v1.0.2: 동의 시 채널 주소를 유튜브·인스타그램·틱톡 3개 모두 필수로 받고,
     /ordercut/ 배열 화면과 같은 열쇠(ordercut_yt_channel / ordercut_ig_channel /
     ordercut_tt_channel)로 기억합니다. Step 3 요약·JSON payload(channel.instagram_url)에도 담습니다.
   · v1.0.3: Step 1 ‘이번 영상 제목’ 안에 영상 성격 4칩(일반·소개 기본 · 신상·오픈 ·
     할인·특가 · 계절·유행)을 붙입니다. 칩을 고르면 제목 입력칸 예시 문구가 그 성격에
     맞게 바로 바뀌고, 고른 성격(content_type / content_type_label)은 Step 3 요약·
     복사 텍스트·JSON payload에 함께 남습니다.
   · v1.0.4: Step 1에 '사용 중인 TTS' 4칩(타입캐스트 · 일레븐랩스 · 캡컷 · 무료, 기본 무료)을
     넣습니다. 고른 환경은 이 기기에 기억하고(ordercut.voice.tts_env), Step 3 요약·복사
     텍스트·JSON payload(tts_env / tts_env_label / voice.tts_provider / tts_params.env)에
     담아 그 환경에서 실제로 쓸 수 있는 목소리로 입히게 합니다. 목소리 성격(persona)은
     TTS 회사가 바뀌어도 그대로 쓰고, 실제 voice_id는 연결 시 확정합니다.
   · v1.0.5: TTS 칩을 5개(타입캐스트 · 일레븐랩스 · 캡컷 · 무료 · 기타)로 늘리고 단일 선택에서
     복수 선택(토글)으로 바꿉니다. 최소 1개는 항상 켜 둡니다(마지막 한 개는 꺼지지 않음).
     고른 환경은 배열로 기기에 기억하고(ordercut.voice.tts_envs, 예전 키 호환),
     Step 3 요약·복사 텍스트·JSON payload에 tts_env(배열) · tts_env_label(s)(배열)로 담습니다.
     서버가 하나만 받던 자리(voice.tts_provider / tts_params.env)는 품질 순 첫 환경을 주(主)로
     두고 tts_envs · tts_providers · tts_params.envs 에 고른 환경 전부를 함께 실어 보냅니다.
   · v1.0.6: 확정하면 Apps Script 중계(RELAY)로 op:'select' 를 보냅니다. session_id 는
     같은 영상의 배열오더컷 확정에서 받은 값을 쓰고(ordercut_shared_session), 없으면
     먼저 op:'recommend' 로 새 세션을 받습니다. 대본 원문(script.text)과 웹앱 자체
     순위(engine_rank)는 보내지 않습니다 — engine_rank 는 서버 음성 TOP3 순위가 아닙니다.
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

  var APP_VER = 'v1.0.6';
  var SCHEMA = 'voice-1.2.0';   /* v1.0.5 — tts_env / tts_env_label 이 배열로 바뀜(기존 단일 값은 주 선택으로 유지) */
  var PREVIEW_MS = 5000;
  var BASE_CPS = 5.5;              /* 1.0배속에서 1초에 읽는 글자 수(한국어 기준) */
  var LETTERS = ['A', 'B', 'C'];

  /* v1.0.3 — 영상 성격 4칩 (소재 성격을 한 번만 골라 두면 제목 예시가 따라 바뀝니다) */
  var CONTENT_TYPES = [
    { id: 'general', label: '일반·소개', ph: '예: 패딩 슬립온 착용감 · 감자탕 대표 메뉴' },
    { id: 'new', label: '신상·오픈', ph: '예: 이번 주 출시 신상 슬립온 · 신규 오픈 매장' },
    { id: 'promo', label: '할인·특가', ph: '예: 패딩 슬립온 2만원대 특가 · 오늘만 반값' },
    { id: 'season', label: '계절·유행', ph: '예: 영하 10도 한파 대비 슬립온 · 올겨울 유행' }
  ];
  var DEFAULT_CONTENT_TYPE = 'general';

  /* v1.0.5 — 사용 중인 TTS 5칩 (한국어 숏폼 음성 품질 순서, 사용자 확정 · 복수 선택)
     · 목소리 성격(persona)은 어느 회사에서나 그대로 쓰고, provider·model만 환경에 맞춥니다.
     · voice_id는 백엔드가 붙일 때 확정하므로 여기서는 타입캐스트 후보 id만 그대로 넘깁니다.
     · 이 배열의 순서가 곧 칩 표시 순서이자 '주(主) 환경' 우선순위입니다(복수 선택 시 첫 번째). */
  var TTS_ENVS = [
    { id: 'typecast',   label: '타입캐스트', provider: 'typecast',   model: 'ssfm-v31' },
    { id: 'elevenlabs', label: '일레븐랩스', provider: 'elevenlabs', model: 'eleven_multilingual_v2' },
    { id: 'capcut',     label: '캡컷',       provider: 'capcut',     model: '' },
    { id: 'free',       label: '무료',       provider: 'free',       model: 'edge-tts' },
    { id: 'other',      label: '기타',       provider: 'other',      model: '' }
  ];
  var DEFAULT_TTS_ENVS = ['free'];   /* 최초 기본값 — 무료 1개 */

  /* ============================================================
     1. 영상 목적 4종 — 목소리 추천의 첫 기준
     ============================================================ */
  var PURPOSES = [
    {
      id: 'visit', emoji: '🚪', name: '방문·유입형', desc: '가게에 사람을 부르는 영상', goal: '저장·방문·길찾기',
      reason: '가게 위치와 첫인상을 남기는 영상에 어울립니다.',
      hookId: '질문·공감', hookLabel: '질문으로 여는 첫 3초',
      tempo: 1.15, bgm: '경쾌·리듬(-22dB)', bgmLabel: '경쾌한 BGM',
      sample: '여기, 아직 잘 모르는 우리 동네 맛집입니다. 오늘 꼭 한 번 와 보세요.'
    },
    {
      id: 'sell', emoji: '🛒', name: '상품 판매형', desc: '상품을 바로 사게 하는 영상', goal: '구매·주문·문의',
      reason: '가격과 혜택을 또렷하게 전하는 영상에 어울립니다.',
      hookId: '결론·혜택직구', hookLabel: '혜택부터 꺼내는 첫 3초',
      tempo: 1.20, bgm: '경쾌·리듬(-22dB)', bgmLabel: '경쾌한 BGM',
      sample: '이거 하나면 끝입니다. 지금 주문하시면 오늘 바로 보내 드립니다.'
    },
    {
      id: 'proof', emoji: '✨', name: '전후 입증형', desc: '전후 차이를 증명하는 영상', goal: '신뢰·예약',
      reason: '바뀐 결과를 믿게 만드는 영상에 어울립니다.',
      hookId: '차분·검증', hookLabel: '결과를 먼저 보여 주는 첫 3초',
      tempo: 1.10, bgm: '차분·감성(-22dB)', bgmLabel: '잔잔한 BGM',
      sample: '보세요. 이렇게 달라졌습니다. 같은 자리인데 결과가 이렇게 다릅니다.'
    },
    {
      id: 'trust', emoji: '📋', name: '정보·신뢰형', desc: '과정과 근거로 믿게 하는 영상', goal: '신뢰·상담',
      reason: '과정과 근거를 차분히 쌓아 믿음을 만드는 영상에 어울립니다.',
      hookId: '차분·검증', hookLabel: '근거를 짚는 차분한 첫 3초',
      tempo: 1.05, bgm: '차분·감성(-22dB)', bgmLabel: '잔잔한 BGM',
      sample: '십 년 동안 같은 자리에서 일해 왔습니다. 작업 과정을 그대로 보여 드립니다.'
    }
  ];

  /* ============================================================
     2. 참고 업종 — 선택형 태그 (고르면 추천이 업종에 더 맞춰짐)
     ============================================================ */
  var INDUSTRIES = [
    { id: 'food',     emoji: '🍽️', name: '음식 · 카페 · 주점' },
    { id: 'beauty',   emoji: '💇', name: '뷰티 · 헬스 · 병의원' },
    { id: 'repair',   emoji: '🔧', name: '수리 · 청소 · 시공 · 학원' },
    { id: 'retail',   emoji: '🛍️', name: '소매매장 · 꽃 · 반려동물' },
    { id: 'seller',   emoji: '📦', name: '온라인 상품 판매 (셀러)' }
  ];

  /* ============================================================
     3. 한국어 목소리 후보
     · persona/tone/gender/age = 목소리 성격(공통 속성, TTS 회사가 바뀌어도 유지)
     · provider/voiceId = 실제 연결할 TTS 목소리 자리 (백엔드 연결 시 확정)
     · purpose = 목적별 궁합, ind = 업종별 보정, confidence = 검증/새 후보
     ============================================================ */
  var VOICES = [
    {
      id: 'cand_f20_bright', provider: 'typecast', providerLabel: '타입캐스트', voiceId: 'cand_f20_bright_v1',
      persona: '밝고 경쾌한 20대 여성', gender: 'female', age: '20대', tone: '밝고 경쾌한',
      traits: ['밝고 경쾌한', '또렷한 발음', '짧게 끊는 호흡'],
      pitch: 1.16, rate: 1.12, confidence: 'verified',
      purpose: { visit: 8, sell: 8, proof: 3, trust: 2 },
      ind: { food: 2, beauty: 1, repair: 0, retail: 2, seller: 2 },
      reason: '밝은 톤이 첫 3초에 시선을 붙잡아 끝까지 보게 만듭니다.'
    },
    {
      id: 'cand_f30_calm', provider: 'typecast', providerLabel: '타입캐스트', voiceId: 'cand_f30_calm_v1',
      persona: '차분하고 신뢰감 있는 30대 여성', gender: 'female', age: '30대', tone: '차분하고 신뢰감 있는',
      traits: ['차분한 말투', '안정된 호흡', '정확한 발음'],
      pitch: 1.00, rate: 0.98, confidence: 'verified',
      purpose: { visit: 3, sell: 3, proof: 8, trust: 8 },
      ind: { food: 1, beauty: 2, repair: 1, retail: 0, seller: 0 },
      reason: '차분한 말투가 믿음을 만들어 상담·예약으로 이어지기 쉽습니다.'
    },
    {
      id: 'cand_m30_strong', provider: 'typecast', providerLabel: '타입캐스트', voiceId: 'cand_m30_strong_v1',
      persona: '힘 있고 또렷한 30대 남성', gender: 'male', age: '30대', tone: '힘 있고 또렷한',
      traits: ['힘 있는 발성', '또렷한 발음', '단단한 마무리'],
      pitch: 0.86, rate: 1.06, confidence: 'verified',
      purpose: { visit: 5, sell: 7, proof: 7, trust: 5 },
      ind: { food: 0, beauty: 0, repair: 2, retail: 1, seller: 1 },
      reason: '힘 있고 또렷한 발음이 핵심을 또박또박 전합니다.'
    },
    {
      id: 'cand_f40_warm', provider: 'typecast', providerLabel: '타입캐스트', voiceId: 'cand_f40_warm_v1',
      persona: '다정하고 편안한 40대 여성', gender: 'female', age: '40대', tone: '다정하고 편안한',
      traits: ['다정한 말투', '편안한 속도', '따뜻한 끝음'],
      pitch: 1.02, rate: 0.96, confidence: 'verified',
      purpose: { visit: 7, sell: 4, proof: 5, trust: 5 },
      ind: { food: 2, beauty: 2, repair: 1, retail: 1, seller: 0 },
      reason: '편안한 말투라 손님과 거리가 가까워지고 끝까지 듣게 합니다.'
    },
    {
      id: 'cand_m40_deep', provider: 'typecast', providerLabel: '타입캐스트', voiceId: 'cand_m40_deep_v1',
      persona: '낮고 믿음직한 40대 남성', gender: 'male', age: '40대', tone: '낮고 믿음직한',
      traits: ['낮은 음색', '안정된 속도', '전문적인 어조'],
      pitch: 0.78, rate: 0.96, confidence: 'verified',
      purpose: { visit: 2, sell: 3, proof: 7, trust: 8 },
      ind: { food: 0, beauty: 0, repair: 2, retail: 0, seller: 0 },
      reason: '낮고 안정된 목소리가 전문성과 신뢰를 함께 전합니다.'
    },
    {
      id: 'cand_f20_lively', provider: 'typecast', providerLabel: '타입캐스트', voiceId: 'cand_f20_lively_v1',
      persona: '생기발랄한 20대 여성', gender: 'female', age: '20대', tone: '생기발랄한',
      traits: ['생기 있는 톤', '가벼운 리듬', '친근한 말투'],
      pitch: 1.20, rate: 1.14, confidence: 'new',
      purpose: { visit: 8, sell: 8, proof: 2, trust: 1 },
      ind: { food: 2, beauty: 1, repair: 0, retail: 2, seller: 2 },
      reason: '생기 있는 톤이 짧은 영상에 리듬을 만들어 스크롤을 멈춥니다.'
    },
    {
      id: 'cand_m20_fresh', provider: 'typecast', providerLabel: '타입캐스트', voiceId: 'cand_m20_fresh_v1',
      persona: '맑고 경쾌한 20대 남성', gender: 'male', age: '20대', tone: '맑고 경쾌한',
      traits: ['맑은 음색', '빠른 호흡', '가벼운 끝음'],
      pitch: 0.95, rate: 1.10, confidence: 'new',
      purpose: { visit: 6, sell: 7, proof: 3, trust: 2 },
      ind: { food: 1, beauty: 0, repair: 0, retail: 2, seller: 2 },
      reason: '맑고 가벼운 톤이라 젊은 고객에게 부담 없이 다가갑니다.'
    },
    {
      id: 'cand_f30_announcer', provider: 'typecast', providerLabel: '타입캐스트', voiceId: 'cand_f30_announcer_v1',
      persona: '또박또박한 아나운서 톤 30대 여성', gender: 'female', age: '30대', tone: '또박또박한',
      traits: ['정확한 발음', '고른 속도', '신뢰감 있는 어조'],
      pitch: 1.05, rate: 1.00, confidence: 'new', announcer: true,
      purpose: { visit: 4, sell: 4, proof: 6, trust: 8 },
      ind: { food: 0, beauty: 1, repair: 1, retail: 0, seller: 0 },
      reason: '또박또박한 발음으로 정보가 한 번에 들어옵니다.'
    }
  ];

  /* ============================================================
     4. 저장소 — /ordercut/ 배열 화면과 같은 열쇠를 씁니다
     ============================================================ */
  var K_CONSENT = 'ordercut_d3_consent';
  var K_YT_CH = 'ordercut_yt_channel';
  var K_IG_CH = 'ordercut_ig_channel';
  var K_TT_CH = 'ordercut_tt_channel';
  var K_LAST = 'ordercut.voice.last.v1';
  var K_TTS = 'ordercut.voice.tts_env';       /* v1.0.4 키 — 주 환경 1개(이전 화면 호환용으로 계속 씀) */
  var K_TTS_LIST = 'ordercut.voice.tts_envs'; /* v1.0.5 — 사용 중인 TTS 배열(기기에 기억) */
  var K_SHARE = 'ordercut_shared_session';    /* v1.0.6 — 배열오더컷이 만든 session_id 공유 */
  var K_OUTBOX = 'ordercut.voice.outbox.v1';
  var MAX_OUTBOX = 20;
  var SHARE_TTL_MS = 12 * 60 * 60 * 1000;     /* 같은 영상으로 보는 시간 — 12시간 지나면 새 세션 */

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
  function ttsEnvExists(id) {
    for (var i = 0; i < TTS_ENVS.length; i++) if (TTS_ENVS[i].id === id) return true;
    return false;
  }
  /* v1.0.5 — 배열로 읽기. 새 키(ordercut.voice.tts_envs) → 예전 키(단일 문자열) 순으로 호환 */
  function readTtsEnvs() {
    try {
      var raw = localStorage.getItem(K_TTS_LIST);
      if (raw) {
        var arr = JSON.parse(raw);
        if (Object.prototype.toString.call(arr) !== '[object Array]') arr = [String(arr)];
        var ids = [];
        for (var i = 0; i < arr.length; i++) {
          var id = String(arr[i] == null ? '' : arr[i]).trim();
          if (ttsEnvExists(id) && ids.indexOf(id) < 0) ids.push(id);
        }
        if (ids.length) return sortTtsEnvIds(ids);
      }
      var old = String(localStorage.getItem(K_TTS) || '').trim();
      if (ttsEnvExists(old)) return [old];
    } catch (e) {}
    return DEFAULT_TTS_ENVS.slice();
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
  /* 보낼 때는 주소 형태로 — '@내채널' → 'https://www.youtube.com/@내채널' */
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
    step1: $('#step1'), step2: $('#step2'), step3: $('#step3'),
    videoName: $('#videoName'), purposeList: $('#purposeList'), indChips: $('#indChips'),
    contentTypeChips: $('#contentTypeChips'), ttsChips: $('#ttsChips'),
    sumTts: $('#sumTts'),
    scriptInput: $('#scriptInput'), scriptCount: $('#scriptCount'), sampleScript: $('#sampleScript'),
    consentBox: $('#consentBox'), pickSummary: $('#pickSummary'), toStep2: $('#toStep2'),
    step2Sub: $('#step2Sub'), voiceList: $('#voiceList'), backTo1: $('#backTo1'),
    doneSub: $('#doneSub'), sumVoice: $('#sumVoice'), sumTrait: $('#sumTrait'),
    sumContentType: $('#sumContentType'),
    sumAI: $('#sumAI'), sumDensity: $('#sumDensity'), sumMeta: $('#sumMeta'), sumChannel: $('#sumChannel'),
    sendState: $('#sendState'),
    copyText: $('#copyText'), copyBtn: $('#copyBtn'), jsonText: $('#jsonText'),
    again: $('#again'), newVideo: $('#newVideo'), toast: $('#toast')
  };

  var initTtsEnvs = readTtsEnvs();
  var state = {
    videoName: '',
    contentType: DEFAULT_CONTENT_TYPE,   /* v1.0.3 — 영상 성격(일반·소개 기본) */
    ttsEnvs: initTtsEnvs,                /* v1.0.5 — 사용 중인 TTS 복수 선택(무료 기본) */
    ttsEnv: initTtsEnvs[0],              /* 주(主) 환경 — 품질 순 첫 번째(이전 버전 호환) */
    purposeId: null,
    industryId: '',
    script: '',
    consent: readConsent(),
    consentEditing: false,
    ytChannel: readChannel(K_YT_CH),
    igChannel: readChannel(K_IG_CH),
    ttChannel: readChannel(K_TT_CH),
    ytDraft: readChannel(K_YT_CH),
    igDraft: readChannel(K_IG_CH),
    ttDraft: readChannel(K_TT_CH),
    cards: [],                 /* 엔진 추천 순서(1·2·3순위) */
    view: [],                  /* 화면 표시 순서(무작위 섞은 사본) */
    pickIdx: -1,
    chosen: null
  };

  function purposeObj() {
    for (var i = 0; i < PURPOSES.length; i++) if (PURPOSES[i].id === state.purposeId) return PURPOSES[i];
    return null;
  }

  /* ---------- v1.0.3: 영상 성격 4칩 ---------- */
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
    state.contentType = contentObj(id).id;
    renderContentChips();
  }

  /* ---------- v1.0.5: 사용 중인 TTS 5칩 · 복수 선택(최소 1개) ---------- */
  function ttsEnvObj(id) {
    var key = String(id || state.ttsEnv || '');
    for (var i = 0; i < TTS_ENVS.length; i++) if (TTS_ENVS[i].id === key) return TTS_ENVS[i];
    for (var j = 0; j < TTS_ENVS.length; j++) if (TTS_ENVS[j].id === DEFAULT_TTS_ENVS[0]) return TTS_ENVS[j];
    return TTS_ENVS[TTS_ENVS.length - 1];
  }

  /* 고른 환경을 칩 순서(품질 순)대로 정돈 — 주 환경은 언제나 이 배열의 첫 번째 */
  function sortTtsEnvIds(ids) {
    var list = ids || [];
    var out = [];
    for (var i = 0; i < TTS_ENVS.length; i++) {
      for (var j = 0; j < list.length; j++) {
        if (TTS_ENVS[i].id === list[j] && out.indexOf(list[j]) < 0) { out.push(list[j]); break; }
      }
    }
    return out.length ? out : DEFAULT_TTS_ENVS.slice();
  }
  function ttsEnvObjs() {
    var ids = sortTtsEnvIds(state.ttsEnvs);
    var out = [];
    for (var i = 0; i < ids.length; i++) out.push(ttsEnvObj(ids[i]));
    return out;
  }
  function ttsEnvIds() {
    var objs = ttsEnvObjs(), out = [];
    for (var i = 0; i < objs.length; i++) out.push(objs[i].id);
    return out;
  }
  function ttsEnvLabels() {
    var objs = ttsEnvObjs(), out = [];
    for (var i = 0; i < objs.length; i++) out.push(objs[i].label);
    return out;
  }
  function primaryTtsEnv() { return ttsEnvObjs()[0]; }
  function ttsEnvLabel() { return ttsEnvLabels().join(', '); }

  function renderTtsChips() {
    var ids = ttsEnvIds();
    var nodes = el.ttsChips ? el.ttsChips.querySelectorAll('.tag-btn') : [];
    for (var i = 0; i < nodes.length; i++) {
      var on = ids.indexOf(nodes[i].getAttribute('data-tts')) >= 0;
      nodes[i].classList.toggle('on', on);
      nodes[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function saveTtsEnvs() {
    var ids = ttsEnvIds();
    state.ttsEnvs = ids;
    state.ttsEnv = ids[0];
    try {
      localStorage.setItem(K_TTS_LIST, JSON.stringify(ids));
      localStorage.setItem(K_TTS, ids[0]);   /* 이전 버전 화면과 호환 — 주 환경 1개 */
    } catch (e) {}
  }

  /* 켜고 끄기 — 마지막 한 개는 꺼지지 않습니다(최소 1개 유지) */
  function toggleTtsEnv(id) {
    var key = String(id || '');
    if (!ttsEnvExists(key)) return;
    var ids = ttsEnvIds();
    var at = ids.indexOf(key);
    if (at >= 0) {
      if (ids.length <= 1) { toastMsg('최소 한 개는 골라 두셔야 합니다', 2200); return; }
      ids.splice(at, 1);
    } else {
      ids.push(key);
    }
    state.ttsEnvs = sortTtsEnvIds(ids);
    saveTtsEnvs();
    renderTtsChips();
  }

  /* 한 개만 지정(검증·이전 화면 호환용) */
  function setTtsEnv(id) {
    state.ttsEnvs = [ttsEnvObj(id).id];
    saveTtsEnvs();
    renderTtsChips();
  }
  function industryObj() {
    for (var i = 0; i < INDUSTRIES.length; i++) if (INDUSTRIES[i].id === state.industryId) return INDUSTRIES[i];
    return null;
  }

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
  }
  function scrollTop(smooth) {
    try { window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' }); } catch (e) { window.scrollTo(0, 0); }
  }

  /* ============================================================
     6. 1단계 — 영상 목적 · 업종 · 대본 · 동의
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

  /* ---------- 최초 1회 동의 + 채널 주소 (v1.0.2 — 3개 채널 모두 필수) ---------- */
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
            '<p class="ch-intro">영상은 보통 유튜브·인스타그램·틱톡 세 곳에 올리십니다. 세 채널의 3일 뒤 조회수를 함께 보면 다음 목소리를 더 정확하게 골라 드립니다.</p>' +
            fieldsHTML +
            '<p class="ch-hint">한 번 넣으면 이 기기에서 다시 묻지 않습니다.</p>' +
          '</div>'
        : '') +
      (state.consentEditing ? '<button type="button" class="consent-close" data-act="consent-close">닫기</button>' : '') +
    '</div>';
  }

  function renderConsent() {
    el.consentBox.innerHTML = consentRowHTML();
  }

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
      if (t.id === 'ytChannel') {
        state.ytDraft = String(t.value || '').trim();
        var err = el.consentBox.querySelector('#ytChErr');
        if (err && state.ytDraft) err.hidden = true;
        t.classList.remove('bad');
        refreshNext();
      } else if (t.id === 'igChannel') {
        state.igDraft = String(t.value || '').trim();
        var err2 = el.consentBox.querySelector('#igChErr');
        if (err2 && state.igDraft) err2.hidden = true;
        t.classList.remove('bad');
        refreshNext();
      } else if (t.id === 'ttChannel') {
        state.ttDraft = String(t.value || '').trim();
        var err3 = el.consentBox.querySelector('#ttChErr');
        if (err3 && state.ttDraft) err3.hidden = true;
        t.classList.remove('bad');
        refreshNext();
      }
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

    var p = purposeObj();
    if (!okName) {
      el.pickSummary.innerHTML = '영상 제목을 <b>2글자 이상</b> 적어 주세요.';
    } else if (!okPurpose) {
      el.pickSummary.innerHTML = '영상 목적을 골라 주세요. 목적에 맞춰 목소리 3가지를 준비합니다.';
    } else if (!okCh) {
      el.pickSummary.innerHTML = '영상 올릴 <b>유튜브·인스타그램·틱톡</b> 세 채널 주소를 모두 넣어 주세요.';
    } else {
      el.pickSummary.innerHTML = '이번 영상: <b>' + esc(p.name) + '</b>' +
        (state.industryId ? ' · 업종 <b>' + esc(industryObj().name) + '</b>' : ' · 업종 미선택') +
        ' — 목소리 3가지를 준비했습니다.';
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
    enterStep2(true);
  }

  /* ============================================================
     7. 목소리 3가지 구성 — 엔진 순위는 숨기고 화면 순서만 섞습니다
     ============================================================ */
  function scoreOf(v, pid, iid) {
    var s = (v.purpose && v.purpose[pid]) || 0;
    if (iid && v.ind && v.ind[iid]) s += v.ind[iid];
    return s;
  }

  function tempoWord(t) {
    if (t >= 1.20) return '빠르게';
    if (t >= 1.15) return '경쾌하게';
    if (t >= 1.10) return '산뜻하게';
    return '차분하게';
  }

  /* AI 자동 조절 — 목적에 맞추되, 아나운서·40대는 1.20배속을 쓰지 않습니다 */
  function aiFor(p, v) {
    var t = p.tempo;
    if (p.hookId === '차분·검증') t = Math.min(t, 1.10);
    if ((v.announcer || v.age === '40대') && t > 1.10) t = 1.10;
    t = Math.round(t * 100) / 100;
    return {
      hookId: p.hookId, hookLabel: p.hookLabel,
      tempo: t, tempoWord: tempoWord(t),
      tempoText: t.toFixed(2) + '배속 ' + tempoWord(t),
      bgm: p.bgm, bgmLabel: p.bgmLabel
    };
  }

  function buildCards() {
    var pid = state.purposeId, iid = state.industryId;
    var list = VOICES.map(function (v, i) { return { v: v, i: i, s: scoreOf(v, pid, iid) }; });
    list.sort(function (a, b) { return (b.s - a.s) || (a.i - b.i); });

    var ver = list.filter(function (x) { return x.v.confidence === 'verified'; });
    var fresh = list.filter(function (x) { return x.v.confidence !== 'verified'; });

    var r1 = ver[0];
    if (!r1) r1 = list[0];

    /* 1·2순위는 검증된 목소리, 서로 다른 성별을 우선해 한쪽으로 쏠리지 않게 */
    var r2 = null;
    for (var i = 0; i < ver.length; i++) {
      if (ver[i] !== r1 && ver[i].v.gender !== r1.v.gender) { r2 = ver[i]; break; }
    }
    if (!r2) for (i = 0; i < ver.length; i++) { if (ver[i] !== r1) { r2 = ver[i]; break; } }

    /* 3순위는 아직 표본이 적은 새 후보 — 고인 물 편향 방지 */
    var r3 = null;
    for (i = 0; i < fresh.length; i++) {
      if (fresh[i].v.gender !== r1.v.gender) { r3 = fresh[i]; break; }
    }
    if (!r3) r3 = fresh[0] || null;
    if (!r3) {
      for (i = 0; i < list.length; i++) {
        if (list[i] !== r1 && list[i] !== r2) { r3 = list[i]; break; }
      }
    }

    var p = purposeObj();
    var picks = [r1, r2, r3].filter(Boolean);
    return picks.map(function (x, idx) {
      var ai = aiFor(p, x.v);
      return {
        rank: idx + 1,
        voice: x.v,
        ai: ai,
        reasons: [x.v.reason, p.reason]
      };
    });
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function enterStep2(rebuild) {
    if (rebuild || !state.cards.length) state.cards = buildCards();
    state.view = shuffle(state.cards.slice());
    state.pickIdx = -1;
    state.chosen = null;
    renderVoiceCards();
    if (state.purposeId) {
      var p = purposeObj();
      el.step2Sub.textContent = String(state.script || '').trim()
        ? '‘' + p.name + '’ 영상에 맞춰 고른 세 목소리로 같은 대본을 들려 드립니다. 5초씩 들어 보세요.'
        : '‘' + p.name + '’ 영상에 맞춰 고른 세 목소리입니다. 목적에 맞는 예시 문장을 5초씩 들려 드립니다.';
    }
    showStep(2);
    scrollTop(false);
  }

  function voiceCardHTML(card, pos) {
    var v = card.voice;
    var letter = LETTERS[pos] + '안';
    var aiLine = card.ai.tempoWord + ' ' + card.ai.tempo.toFixed(2) + '배속 · ' + card.ai.bgmLabel;
    return '<div class="res-head">' +
        '<span class="v-letter">' + letter + '</span>' +
        '<b class="v-persona">' + esc(v.persona) + '</b>' +
        '<span class="pick-dot" aria-hidden="true"></span>' +
      '</div>' +
      '<div class="v-play-row">' +
        '<button class="btn ghost v-play" type="button" data-play="' + pos + '" aria-label="' + esc(v.persona) + ' 5초 미리듣기">' +
          '<span class="pl-ico" aria-hidden="true">▶</span> 5초 미리듣기' +
        '</button>' +
        '<div class="vwave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
      '</div>' +
      '<p class="ai-line" title="' + esc(card.ai.hookLabel) + '"><b>AI 자동 조절</b><span>' + esc(aiLine) + '</span></p>' +
      '<ul class="reasons">' + card.reasons.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      '<button class="btn v-go" type="button">이 목소리 선택</button>';
  }

  function renderVoiceCards() {
    stopPreview();
    el.voiceList.innerHTML = '';
    state.view.forEach(function (card, pos) {
      var article = document.createElement('article');
      article.className = 'res vcard';
      article.dataset.i = String(pos);
      article.tabIndex = 0;
      article.setAttribute('role', 'radio');
      article.setAttribute('aria-checked', state.pickIdx === pos ? 'true' : 'false');
      article.innerHTML = voiceCardHTML(card, pos);

      article.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('button')) return;
        markPick(pos);
      });
      article.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); markPick(pos); }
      });
      var playBtn = article.querySelector('[data-play]');
      playBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        togglePreview(pos);
      });
      var goBtn = article.querySelector('.v-go');
      goBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        choose(pos);
      });
      el.voiceList.appendChild(article);
    });
  }

  function markPick(i) {
    state.pickIdx = i;
    var nodes = el.voiceList.querySelectorAll('.vcard');
    for (var k = 0; k < nodes.length; k++) {
      nodes[k].setAttribute('aria-checked', Number(nodes[k].dataset.i) === i ? 'true' : 'false');
    }
  }

  /* ============================================================
     8. 5초 미리듣기 — Web Speech API + Web Audio 톤 대체
     ============================================================ */
  var previewTimer = null;
  var previewIdx = -1;
  var audioCtx = null;

  function koVoices() {
    try {
      var s = window.speechSynthesis;
      if (!s || typeof s.getVoices !== 'function') return [];
      return (s.getVoices() || []).filter(function (v) { return /^ko/i.test(v.lang || ''); });
    } catch (e) { return []; }
  }
  function pickKoVoice(kind) {
    var list = koVoices();
    if (!list.length) return null;
    var female = /female|woman|여성|yuna|sora|heami|nara|sunhi|kyuri/i;
    var male = /male|man|남성|minsu|jinho|injoon|hyunsu|minjun/i;
    var want = kind === 'male' ? male : female;
    var avoid = kind === 'male' ? female : male;
    for (var i = 0; i < list.length; i++) if (want.test(list[i].name || '')) return list[i];
    for (i = 0; i < list.length; i++) if (!avoid.test(list[i].name || '')) return list[i];
    return list[0];
  }

  function tone() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended' && audioCtx.resume) audioCtx.resume();
      var t0 = audioCtx.currentTime + 0.01;
      [0, 0.16].forEach(function (off, k) {
        var o = audioCtx.createOscillator();
        var g = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.value = k === 0 ? 640 : 880;
        g.gain.setValueAtTime(0.0001, t0 + off);
        g.gain.exponentialRampToValueAtTime(0.055, t0 + off + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.14);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0 + off); o.stop(t0 + off + 0.16);
      });
    } catch (e) {}
  }

  function previewText(v) {
    var s = String(state.script || '').replace(/\s+/g, ' ').trim();
    if (!s) {
      var p = purposeObj();
      s = p ? p.sample : '내 채널 조회수가 가장 잘 나올 목소리를 지금 들어 보세요.';
    }
    if (s.length > 36) {
      s = s.slice(0, 36);
      var cut = s.lastIndexOf(' ');
      if (cut > 18) s = s.slice(0, cut);
      s += '…';
    }
    return s;
  }

  function stopPreview() {
    if (previewTimer) { clearTimeout(previewTimer); previewTimer = null; }
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    if (previewIdx >= 0) {
      var node = el.voiceList.querySelector('.vcard[data-i="' + previewIdx + '"]');
      if (node) {
        node.classList.remove('playing');
        var b = node.querySelector('.v-play');
        if (b) {
          b.classList.remove('on');
          b.innerHTML = '<span class="pl-ico" aria-hidden="true">▶</span> 5초 미리듣기';
          b.setAttribute('aria-pressed', 'false');
        }
      }
    }
    previewIdx = -1;
  }

  function togglePreview(pos) {
    if (previewIdx === pos) { stopPreview(); return; }
    stopPreview();

    var card = state.view[pos];
    if (!card) return;
    var node = el.voiceList.querySelector('.vcard[data-i="' + pos + '"]');
    var btn = node ? node.querySelector('.v-play') : null;
    previewIdx = pos;
    if (node) node.classList.add('playing');
    if (btn) {
      btn.classList.add('on');
      btn.innerHTML = '<span class="pl-ico" aria-hidden="true">■</span> 멈추기';
      btn.setAttribute('aria-pressed', 'true');
    }

    var v = card.voice;
    var usedSpeech = false;
    try {
      var synth = window.speechSynthesis;
      if (synth && typeof window.SpeechSynthesisUtterance === 'function') {
        var u = new window.SpeechSynthesisUtterance(previewText(v));
        u.lang = 'ko-KR';
        u.rate = Math.min(1.25, Math.max(0.8, v.rate));
        u.pitch = Math.min(1.4, Math.max(0.6, v.pitch));
        var ko = pickKoVoice(v.gender);
        if (ko) u.voice = ko;
        u.onend = function () { if (previewIdx === pos) stopPreview(); };
        u.onerror = function () {};
        try { synth.cancel(); } catch (e) {}
        synth.speak(u);
        usedSpeech = true;
        if (!ko) tone();          /* 음성을 못 쓰는 환경: 톤으로 대신 */
      }
    } catch (e) {}

    if (!usedSpeech) tone();
    previewTimer = setTimeout(function () {
      if (previewIdx === pos) stopPreview();
    }, PREVIEW_MS);
  }

  /* 음성 목록은 늦게 도착합니다 — 미리 받아 둡니다 */
  try {
    if (window.speechSynthesis && window.speechSynthesis.getVoices) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = function () { try { window.speechSynthesis.getVoices(); } catch (e) {} };
    }
  } catch (e) {}

  /* ============================================================
     9. 3단계 — 요약 · 복사 · 요청 데이터
     ============================================================ */
  function sessionId() {
    var d = new Date();
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return 'OV-' + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + rand;
  }

  function densityOf(card) {
    var cps = Math.round(BASE_CPS * card.ai.tempo * 10) / 10;
    var chars = String(state.script || '').trim().length;
    var sec = chars ? Math.max(6, Math.round(chars / (BASE_CPS * card.ai.tempo))) : 15;
    return { cps: cps, chars: chars, sec: sec };
  }

  function buildPayload(card, pos) {
    var p = purposeObj();
    var ind = industryObj();
    var envs = ttsEnvObjs();
    var env = envs[0];                 /* 주(主) 환경 — 품질 순 첫 번째 */
    var v = card.voice;
    var den = densityOf(card);
    var ids = [], labels = [], providers = [], models = [], voiceIds = {};
    for (var i = 0; i < envs.length; i++) {
      ids.push(envs[i].id);
      labels.push(envs[i].label);
      providers.push(envs[i].provider);
      models.push({ env: envs[i].id, model: envs[i].model });
      voiceIds[envs[i].id] = envs[i].id === 'typecast' ? v.voiceId : 'pending_bind';
    }
    return {
      schema_version: SCHEMA,
      app_version: APP_VER,
      session_id: (freshShared() && freshShared().sid) || sessionId(),
      ts: Date.now(),
      data_source: relayData(),
      video_name: state.videoName,
      content_type: contentObj(state.contentType).id,
      content_type_label: contentLabel(),
      tts_env: ids,                    /* v1.0.5 — 고른 환경 전부(배열) */
      tts_env_label: labels,
      tts_env_labels: labels,
      tts_env_primary: env.id,         /* 하나만 필요할 때 쓸 주 환경 */
      tts_env_primary_label: env.label,
      tts_env_mode: envs.length > 1 ? 'multi' : 'single',
      purpose_id: p.id,
      purpose_name: p.name,
      industry_id: ind ? ind.id : '',
      industry_name: ind ? ind.name : '',
      script: { text: String(state.script || '').trim(), chars: den.chars },
      voice: {
        display_letter: LETTERS[pos] + '안',
        display_position: pos,
        engine_rank: card.rank,
        tts_provider: env.provider,      /* 주 환경 provider(단일 칸 호환) */
        tts_env: env.id,
        tts_envs: ids,                   /* v1.0.5 — 고른 환경 전부 */
        tts_providers: providers,
        catalog_provider: v.provider,
        voice_id: voiceIds[env.id],
        voice_ids: voiceIds,             /* 환경별 voice_id 자리(연결 시 확정) */
        voice_id_status: 'pending_provider_bind',
        persona: v.persona,
        voice_trait: {
          gender: v.gender,
          age: v.age,
          tone: v.tone,
          traits: v.traits,
          confidence: v.confidence
        }
      },
      ai_adjust: {
        hook_tone: card.ai.hookId,
        tempo: card.ai.tempo,
        bgm: card.ai.bgm,
        chars_per_sec: den.cps,
        target_sec: den.sec
      },
      tts_params: {
        env: env.id,                     /* 주 환경(단일 칸 호환) */
        envs: ids,
        model: env.model,
        models: models,                  /* 환경별 모델 */
        emotion: card.ai.hookId === '차분·검증' ? 'normal' : 'toneup',
        audio_tempo: card.ai.tempo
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
    var v = payload.voice, ai = payload.ai_adjust;
    var lines = [];
    lines.push('[OrderCut · 음성오더컷] 목소리 요청');
    lines.push('');
    lines.push('영상 제목: ' + payload.video_name);
    lines.push('영상 성격: ' + (payload.content_type_label || ''));
    lines.push('사용 TTS: ' + (payload.tts_env_label || []).join(', '));
    lines.push('영상 목적: ' + payload.purpose_name + (payload.industry_name ? ' · 업종: ' + payload.industry_name : ''));
    lines.push('목소리: ' + v.persona + ' (' + v.display_letter + ')');
    lines.push('성격: ' + v.voice_trait.traits.join(' · '));
    lines.push('음성 정보: ' + v.tts_provider + ' · ' + v.voice_id + ' · ' +
      (v.voice_trait.gender === 'male' ? '남성' : '여성') + ' · ' + v.voice_trait.age);
    lines.push('AI 자동 조절: ' + ai.hook_tone + ' · ' + ai.tempo.toFixed(2) + '배속 · ' + ai.bgm);
    lines.push('대본 밀도: 초당 ' + ai.chars_per_sec + '자' +
      (payload.script.chars
        ? ' · 대본 ' + payload.script.chars + '자 (약 ' + ai.target_sec + '초 분량)'
        : ' · 15초에 약 ' + Math.round(ai.chars_per_sec * 15) + '자'));
    if (payload.script.text) lines.push('대본: ' + payload.script.text);
    var ch = [];
    if (payload.channel.youtube_url) ch.push('유튜브 ' + payload.channel.youtube_url);
    if (payload.channel.instagram_url) ch.push('인스타그램 ' + payload.channel.instagram_url);
    if (payload.channel.tiktok_url) ch.push('틱톡 ' + payload.channel.tiktok_url);
    lines.push('채널: ' + (ch.length ? ch.join(' / ') : '3일 뒤 성과 반영 미동의 (기본 추천)'));
    return lines.join('\n');
  }

  function renderStep3(card, pos) {
    var p = purposeObj();
    var env = primaryTtsEnv();
    var envLabels = ttsEnvLabels();
    var v = card.voice;
    var den = densityOf(card);
    var payload = buildPayload(card, pos);

    el.doneSub.textContent = '‘' + (state.videoName || p.name) + '’에 쓸 목소리로 정리했습니다.';
    if (el.sumContentType) el.sumContentType.textContent = contentLabel();
    if (el.sumTts) el.sumTts.textContent = envLabels.join(', ');
    el.sumVoice.textContent = v.persona + ' (' + LETTERS[pos] + '안)';
    el.sumTrait.textContent = v.traits.join(' · ');
    el.sumAI.textContent = card.ai.hookLabel + ' · ' + card.ai.tempoText + ' · ' + card.ai.bgmLabel;
    el.sumDensity.textContent = '초당 ' + den.cps + '자' +
      (den.chars
        ? ' · 대본 ' + den.chars + '자 (약 ' + den.sec + '초 분량)'
        : ' · 15초에 약 ' + Math.round(den.cps * 15) + '자');
    el.sumMeta.textContent = envLabels.join(' · ') + ' · ' +
      (env.id === 'typecast' ? v.voiceId : '목소리 ID 연결 전') + ' · ' +
      (v.gender === 'male' ? '남성' : '여성') + ' · ' + v.age;
    if (el.sumChannel) {
      var chNames = [];
      if (payload.channel.youtube_url) chNames.push('유튜브');
      if (payload.channel.instagram_url) chNames.push('인스타그램');
      if (payload.channel.tiktok_url) chNames.push('틱톡');
      el.sumChannel.textContent = payload.channel.consent_d3
        ? chNames.join(' · ') + ' (' + chNames.length + '개)'
        : '미동의 · 기본 추천';
    }

    el.copyText.textContent = copyTextOf(payload);
    el.jsonText.textContent = JSON.stringify(payload, null, 2);
    state.chosen = card;
    saveLast(payload);
    showStep(3);
    scrollTop(false);
    pushVoiceSelect(payload);   /* 서버 기록은 화면을 막지 않고 뒤에서 */
  }

  /* ============================================================
     9-2. 중계(RELAY) 전송 — 확정한 목소리를 서버에 남깁니다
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

  /* 배열 화면을 거치지 않고 음성만 쓸 때 — 서버 세션을 새로 받습니다 */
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
      var sh = { sid: d.session_id, rank: 1, array: top0, top0: top0, title: title, made_by: 'voice', at: Date.now() };
      saveShared(sh);
      return sh;
    });
  }

  /* 보낼 몸통 — 대본 원문(script.text)과 자체 순위(engine_rank)는 빼고 보냅니다.
     웹앱의 목소리 3안 순위는 서버 음성 TOP3 순위와 달라 voice_rank 로 쓰지 않습니다. */
  function voiceSelectBody(payload, sh) {
    var body = JSON.parse(JSON.stringify(payload));
    body.session_id = sh.sid;
    body.chosen_rank = sh.rank || 1;
    if (sh.array && sh.array.length) body.array = sh.array;
    else if (sh.top0) body.array = sh.top0;
    body.data_source = relayData();
    if (payload.ai_adjust && typeof payload.ai_adjust.chars_per_sec === 'number') {
      body.chars_per_sec = payload.ai_adjust.chars_per_sec;
    }
    if (body.script) delete body.script.text;
    if (body.voice) delete body.voice.engine_rank;
    return body;
  }

  function pushVoiceSelect(payload) {
    var title = String(state.videoName || '').trim();
    var sh = freshShared();
    var ready;
    if (sh) ready = Promise.resolve(sh);
    else if (title.length >= 2) ready = fallbackRecommend(title);
    else { setSendState('기기 저장', '영상 제목이 없어 서버 기록을 건너뜁니다'); return Promise.resolve(false); }

    setSendState('서버 기록 중', '');
    return ready.then(function (s) {
      return relayPostOnce('select', voiceSelectBody(payload, s)).then(function (d) {
        setSendState('서버 기록 완료', (d && d.session_id) ? d.session_id : s.sid);
        return true;
      });
    }).catch(function (err) {
      queueLog({ op: 'select', body: voiceSelectBody(payload, sh || { sid: payload.session_id }), at: Date.now() });
      setSendState('기기 저장 · 전송 대기', relayHint(err));
      return false;
    });
  }

  function choose(pos) {
    var card = state.view[pos];
    if (!card) return;
    stopPreview();
    renderStep3(card, pos);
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
     10. 연결
     ============================================================ */
  function bind() {
    el.videoName.addEventListener('input', function () {
      state.videoName = String(el.videoName.value || '').trim();
      refreshNext();
    });
    if (el.contentTypeChips) {
      el.contentTypeChips.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('.ct-chip') : null;
        if (!btn) return;
        setContentType(btn.getAttribute('data-ct'));
      });
    }
    if (el.ttsChips) {
      el.ttsChips.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('.tag-btn') : null;
        if (!btn || !btn.getAttribute('data-tts')) return;
        toggleTtsEnv(btn.getAttribute('data-tts'));
      });
    }
    el.scriptInput.addEventListener('input', function () {
      state.script = String(el.scriptInput.value || '');
      el.scriptCount.textContent = state.script.trim().length + '자';
    });
    el.sampleScript.addEventListener('click', function () {
      var p = purposeObj();
      if (!p) { toastMsg('먼저 영상 목적을 골라 주세요'); return; }
      el.scriptInput.value = p.sample;
      state.script = p.sample;
      el.scriptCount.textContent = p.sample.length + '자';
      toastMsg('‘' + p.name + '’ 예시 대본을 채웠습니다. 고쳐 쓰셔도 됩니다', 2600);
    });
    el.toStep2.addEventListener('click', onNext);
    el.backTo1.addEventListener('click', function () { stopPreview(); showStep(1); scrollTop(false); });
    el.copyBtn.addEventListener('click', copyRequest);
    el.again.addEventListener('click', function () {
      stopPreview();
      state.cards = buildCards();
      enterStep2(false);
      toastMsg('순서를 새로 섞어 다시 들려 드립니다', 2200);
    });
    el.newVideo.addEventListener('click', function () {
      stopPreview();
      state.videoName = '';
      state.contentType = DEFAULT_CONTENT_TYPE;
      state.purposeId = null;
      state.industryId = '';
      state.script = '';
      state.cards = [];
      state.view = [];
      state.pickIdx = -1;
      state.chosen = null;
      el.videoName.value = '';
      el.scriptInput.value = '';
      el.scriptCount.textContent = '0자';
      renderContentChips();
      var pn = el.purposeList.querySelectorAll('.purpose');
      for (var i = 0; i < pn.length; i++) pn[i].setAttribute('aria-checked', 'false');
      var tn = el.indChips.querySelectorAll('.tag-btn');
      for (i = 0; i < tn.length; i++) tn[i].classList.toggle('on', tn[i].dataset.ind === '');
      refreshNext();
      showStep(1);
      scrollTop(false);
    });
    window.addEventListener('pagehide', function () { stopPreview(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopPreview();
    });
  }

  function init() {
    renderPurposes();
    renderIndustries();
    renderContentChips();
    renderTtsChips();
    renderConsent();
    bindConsent();
    bind();
    refreshNext();
    flushOutbox();   /* 지난번에 못 보낸 기록이 있으면 다시 보냅니다 */
  }

  /* 검증용 (화면에는 쓰이지 않음) */
  window.__ocv = {
    APP_VER: APP_VER,
    state: state,
    VOICES: VOICES,
    PURPOSES: PURPOSES,
    INDUSTRIES: INDUSTRIES,
    buildCards: buildCards,
    densityOf: densityOf,
    CONTENT_TYPES: CONTENT_TYPES,
    TTS_ENVS: TTS_ENVS,
    ttsEnvObj: ttsEnvObj,
    ttsEnvObjs: ttsEnvObjs,
    ttsEnvIds: ttsEnvIds,
    ttsEnvLabels: ttsEnvLabels,
    setTtsEnv: setTtsEnv,
    toggleTtsEnv: toggleTtsEnv,
    setContentType: setContentType,
    contentLabel: contentLabel,
    relayUrl: relayUrl,
    relayPost: relayPost,
    voiceSelectBody: voiceSelectBody,
    pushVoiceSelect: pushVoiceSelect,
    freshShared: freshShared,
    fallbackRecommend: fallbackRecommend,
    errors: window.__ocvErrors
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
