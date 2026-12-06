/* OrderCut app — 5컷 배열 선별기 */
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

  /* ---------- 데이터 ---------- */
  var CATS = [
    {
      id: 'food', emoji: '🍽️', name: '음식 · 카페 · 주점',
      roles: [
        { name: '완성 클로즈업', short: '완성', hook: 9, close: 4, beat: 2, kind: 'hook', closeWhy: '먹고 싶은 마음을 끝까지 남깁니다' },
        { name: '먹는·자르는 장면', short: '먹방', hook: 8, close: 3, beat: 3, kind: 'body', closeWhy: '먹는 순간을 보여 줍니다' },
        { name: '메뉴·가격', short: '가격', hook: 3, close: 10, beat: 5, kind: 'close', closeWhy: '가격 확인과 방문 결정을 유도합니다' },
        { name: '분위기', short: '분위기', hook: 6, close: 4, beat: 4, kind: 'body', closeWhy: '매장 분위기를 남깁니다' },
        { name: '간판·위치', short: '위치', hook: 2, close: 9, beat: 1, kind: 'close', closeWhy: '찾아오는 길까지 남겨 망설임을 줄입니다' }
      ]
    },
    {
      id: 'beauty', emoji: '💇', name: '뷰티 · 헬스 · 병의원',
      roles: [
        { name: '결과·전후 비교', short: '결과', hook: 10, close: 4, beat: 4, kind: 'hook', closeWhy: '달라진 모습을 다시 한 번 보여 줍니다' },
        { name: '케어·시술 장면', short: '시술', hook: 7, close: 3, beat: 3, kind: 'body', closeWhy: '관리 과정을 남깁니다' },
        { name: '시설·디테일', short: '시설', hook: 5, close: 5, beat: 5, kind: 'body', closeWhy: '매장의 청결함을 남깁니다' },
        { name: '가격·혜택', short: '가격', hook: 3, close: 10, beat: 6, kind: 'close', closeWhy: '가격과 혜택을 보여 예약을 유도합니다' },
        { name: '간판·위치', short: '위치', hook: 2, close: 8, beat: 1, kind: 'close', closeWhy: '매장 위치를 남겨 예약 전 망설임을 줄입니다' }
      ]
    },
    {
      id: 'repair', emoji: '🔧', name: '수리 · 청소 · 시공 · 학원',
      roles: [
        { name: '해결 전·후', short: '전후', hook: 10, close: 3, beat: 3, kind: 'hook', closeWhy: '해결된 모습을 남깁니다' },
        { name: '작업하는 손', short: '작업', hook: 7, close: 3, beat: 2, kind: 'body', closeWhy: '손끝의 일을 남깁니다' },
        { name: '신뢰 포인트', short: '신뢰', hook: 5, close: 6, beat: 4, kind: 'body', closeWhy: '믿을 수 있는 이유를 남깁니다' },
        { name: '비용·시간', short: '비용', hook: 3, close: 9, beat: 5, kind: 'close', closeWhy: '비용과 시간을 확정해 문의를 유도합니다' },
        { name: '명함·위치', short: '명함', hook: 2, close: 9, beat: 1, kind: 'close', closeWhy: '연락처와 위치를 남겨 바로 문의하게 합니다' }
      ]
    },
    {
      id: 'retail', emoji: '🛍️', name: '소매매장 · 꽃 · 반려동물',
      roles: [
        { name: '대표 상품', short: '상품', hook: 9, close: 4, beat: 2, kind: 'hook', closeWhy: '대표 상품을 한 번 더 남깁니다' },
        { name: '진열·공간감', short: '진열', hook: 6, close: 4, beat: 4, kind: 'body', closeWhy: '매장 공간을 남깁니다' },
        { name: '추천 디테일', short: '추천', hook: 7, close: 5, beat: 3, kind: 'body', closeWhy: '추천 이유를 남깁니다' },
        { name: '가격·이벤트', short: '가격', hook: 3, close: 10, beat: 5, kind: 'close', closeWhy: '가격과 이벤트로 매장 방문을 유도합니다' },
        { name: '간판·위치', short: '위치', hook: 2, close: 8, beat: 1, kind: 'close', closeWhy: '매장 위치를 남겨 방문 결정을 돕습니다' }
      ]
    },
    {
      id: 'seller', emoji: '📦', name: '온라인 상품 판매 (셀러)',
      roles: [
        { name: '사용·조리 결과', short: '완성', hook: 10, close: 4, beat: 4, kind: 'hook', closeWhy: '완성된 모습을 다시 남깁니다' },
        { name: '개봉·구성', short: '개봉', hook: 7, close: 3, beat: 2, kind: 'body', closeWhy: '구성을 남깁니다' },
        { name: '손 크기·단면', short: '크기', hook: 6, close: 5, beat: 3, kind: 'body', closeWhy: '실제 크기를 남깁니다' },
        { name: '사용 과정', short: '과정', hook: 6, close: 4, beat: 3, kind: 'body', closeWhy: '쓰는 방법을 남깁니다' },
        { name: '가격·구매 안내', short: '구매', hook: 3, close: 10, beat: 5, kind: 'close', closeWhy: '가격과 구매 방법을 남겨 주문을 유도합니다' }
      ]
    }
  ];

  /* ---------- 저장소 ---------- */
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

  /* ---------- DOM ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  var el = {
    hero: $('#hero'),
    step1: $('#step1'), step2: $('#step2'), step3: $('#step3'), step4: $('#step4'),
    catList: $('#catList'), toStep2: $('#toStep2'),
    cutGrid: $('#cutGrid'), roleHint: $('#roleHint'), sampleBtn: $('#sampleBtn'),
    toResult: $('#toResult'), backTo1: $('#backTo1'), backTo2: $('#backTo2'),
    resList: $('#resList'), resSub: $('#resSub'),
    doneSub: $('#doneSub'), finalStrip: $('#finalStrip'), orderNums: $('#orderNums'),
    finalRoles: $('#finalRoles'), copyText: $('#copyText'), copyBtn: $('#copyBtn'),
    newVideo: $('#newVideo'), goPerf: $('#goPerf'),
    viewOrder: $('#view-order'), viewPerf: $('#view-perf'),
    perfForm: $('#perfForm'), sessionPick: $('#sessionPick'), sessionManual: $('#sessionManual'),
    channel: $('#channel'), yt: $('#yt'), tt: $('#tt'), ytErr: $('#ytErr'), reactErr: $('#reactErr'),
    reactionChips: $('#reactionChips'), perfSubmit: $('#perfSubmit'), perfMsg: $('#perfMsg'),
    perfList: $('#perfList'), exportCsv: $('#exportCsv'), exportJson: $('#exportJson'),
    installBtn: $('#installBtn'), toast: $('#toast')
  };

  /* ---------- 상태 ---------- */
  var state = {
    catId: null,
    cuts: [null, null, null, null, null],   /* {src, thumb, role} */
    top3: null,
    shownAt: 0,
    chosen: null,
    reaction: null,
    perfSessionId: ''
  };

  function cat() {
    for (var i = 0; i < CATS.length; i++) if (CATS[i].id === state.catId) return CATS[i];
    return null;
  }

  /* ---------- 유틸 ---------- */
  function toast(msg, ms) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.toast.classList.remove('show'); }, ms || 2400);
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  /* 받침에 따라 ‘으로 / 로’ */
  function ro(word) {
    var ch = String(word).charCodeAt(String(word).length - 1);
    if (ch < 0xac00 || ch > 0xd7a3) return '로';
    return ((ch - 0xac00) % 28 === 0) ? '로' : '으로';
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
  function permute5() {    var out = [], a = [0, 1, 2, 3, 4];
    (function rec(cur, rest) {
      if (!rest.length) { out.push(cur.slice()); return; }
      for (var i = 0; i < rest.length; i++) {
        var next = rest.slice(0, i).concat(rest.slice(i + 1));
        rec(cur.concat([rest[i]]), next);
      }
    })([], a);
    return out; /* 120개 */
  }
  var ALL_PERMS = permute5();

  /* ---------- 채점 ---------- */
  function scoreOf(r) {  /* r: 역할 객체 5개 (자리 순서대로) */
    var s = 8;
    s += r[0].hook * 3.4;          /* 첫 컷 훅 */
    s += r[4].close * 3.0;         /* 마지막 컷 마무리 */
    s += r[1].hook * 0.8;          /* 2번 컷 리텐션 */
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
    return s;
  }

  function invCount(r) {
    var n = 0;
    for (var i = 0; i < 5; i++) for (var j = i + 1; j < 5; j++) if (r[i].beat > r[j].beat) n++;
    return n;
  }

  function top3For(rolesBySlot) {
    /* rolesBySlot: 슬롯 인덱스 -> 역할 객체 */
    var list = ALL_PERMS.map(function (perm) {
      var roles = perm.map(function (slot) { return rolesBySlot[slot]; });
      return { perm: perm, score: scoreOf(roles), inv: invCount(roles), key: perm.join('') };
    });
    list.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (a.inv !== b.inv) return a.inv - b.inv;
      return a.key < b.key ? -1 : 1;
    });
    var best = list[0].score;
    return list.slice(0, 3).map(function (x, i) {
      var roles = x.perm.map(function (slot) { return rolesBySlot[slot]; });
      return {
        rank: i + 1,
        perm: x.perm,
        roles: roles,
        score: Math.max(40, Math.min(99, Math.round(x.score))),
        gap: Math.round(best - x.score),
        reasons: reasonsFor(roles)
      };
    });
  }

  function reasonsFor(r) {
    var out = [];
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

  /* ---------- 이미지 처리 (기기 안에서만) ---------- */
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

  /* ---------- 1단계: 업종 ---------- */
  function renderCats() {
    el.catList.innerHTML = '';
    CATS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cat';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', 'false');
      b.dataset.cat = c.id;
      b.innerHTML =
        '<span class="cat-emoji" aria-hidden="true">' + c.emoji + '</span>' +
        '<span class="cat-txt"><b>' + c.name + '</b><span>' +
          c.roles.map(function (r) { return r.short; }).join(' · ') +
        '</span></span>' +
        '<span class="cat-dot"><svg viewBox="0 0 12 12"><path d="M2.4 6.2l2.4 2.4 4.8-5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
      b.addEventListener('click', function () {
        state.catId = c.id;
        var nodes = el.catList.querySelectorAll('.cat');
        for (var i = 0; i < nodes.length; i++) nodes[i].setAttribute('aria-checked', nodes[i] === b ? 'true' : 'false');
        el.toStep2.disabled = false;
        el.roleHint.textContent = c.name + ' 기준 5개 역할을 준비했습니다. 사진을 올리면 순서대로 역할이 붙습니다.';
      });
      el.catList.appendChild(b);
    });
  }

  /* ---------- 2단계: 5컷 ---------- */
  function renderCutGrid(keepData) {
    var c = cat();
    if (!c) return;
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
            c.roles.map(function (r, j) { return '<option value="' + j + '"' + (j === idx ? ' selected' : '') + '>' + r.name + '</option>'; }).join('') +
          '</select></div>';

        var input = slot.querySelector('input[type=file]');
        var drop = slot.querySelector('.drop');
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
    el.toResult.textContent = filled === 5 ? '순서 잡기' : '순서 잡기 (' + filled + '/5)';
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
    var c = cat();
    if (!c) return;
    for (var i = 0; i < 5; i++) {
      var s = sampleCut(i, c.roles[i]);
      state.cuts[i] = { src: s.src, thumb: s.src, role: i };
    }
    renderCutGrid(true);
    toast('예시 컷 5장을 채웠습니다. 실제 사진으로 바꿔 보세요.');
  }

  /* ---------- 3단계: 결과 ---------- */
  function buildTop3() {
    var bySlot = {};
    for (var i = 0; i < 5; i++) bySlot[i] = cat().roles[state.cuts[i].role];
    state.top3 = top3For(bySlot);
  }

  function stripHTML(perm, roles, withLabels) {
    var html = '<ol class="strip">';
    for (var i = 0; i < 5; i++) {
      var slot = perm[i];
      var cut = state.cuts[slot];
      html += '<li>' +
        '<img src="' + cut.src + '" alt="' + (slot + 1) + '번 컷" loading="lazy">' +
        '<span class="pos">' + (i + 1) + '</span>' +
        (withLabels === false ? '' : '<span class="rlabel">' + (slot + 1) + '번·' + roles[i].short + '</span>') +
      '</li>';
    }
    return html + '</ol>';
  }

  function renderResults() {
    el.resList.innerHTML = '';
    state.top3.forEach(function (res) {
      var card = document.createElement('article');
      card.className = 'res' + (res.rank === 1 ? ' rank1' : '');
      var rankLabel = res.rank === 1 ? '1위 추천' : res.rank + '위 후보';
      card.innerHTML =
        '<div class="res-head">' +
          '<span class="rank">' + rankLabel + '</span>' +
          '<span class="score">적합도 <b>' + res.score + '</b> / 100</span>' +
        '</div>' +
        stripHTML(res.perm, res.roles) +
        '<ul class="reasons">' + res.reasons.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' +
        '<button class="btn primary" type="button">이 순서로 확정</button>';
      card.querySelector('button').addEventListener('click', function () { confirmOrder(res); });
      el.resList.appendChild(card);
    });
    el.resSub.textContent = '5컷을 120가지로 조합해 비교했습니다. 마음에 드는 순서를 하나 골라 주세요.';
  }

  function confirmOrder(res) {
    var elapsedMs = Math.max(0, Math.round(performance.now() - state.shownAt));
    var c = cat();
    var sessionId = newSessionId();

    var chosen = {
      id: sessionId,
      ts: Date.now(),
      catId: c.id,
      catName: c.name,
      perm: res.perm,
      roles: res.roles.map(function (r) { return r.name; }),
      shorts: res.roles.map(function (r) { return r.short; }),
      rank: res.rank,
      score: res.score,
      elapsedSec: Math.round(elapsedMs / 100) / 10,
      thumbs: res.perm.map(function (s) { return state.cuts[s].thumb || state.cuts[s].src; }),
      top3: state.top3.map(function (t) { return { rank: t.rank, score: t.score, perm: t.perm }; })
    };
    state.chosen = chosen;

    var sessions = lsGet(K_SESSIONS, []);
    sessions.unshift(chosen);
    if (sessions.length > MAX_SESSIONS) sessions = sessions.slice(0, MAX_SESSIONS);
    if (!lsSet(K_SESSIONS, sessions)) lsSet(K_SESSIONS, sessions.slice(0, 4));

    sendLog({
      event: 'array_confirmed',
      session_id: sessionId,
      category: c.name,
      cut_tags: chosen.roles.join(' > '),
      top3: JSON.stringify(chosen.top3),
      chosen_order: res.perm.map(function (s) { return s + 1; }).join('>'),
      chosen_rank: String(res.rank),
      elapsed_sec: String(chosen.elapsedSec),
      ts: new Date().toISOString()
    });

    renderDone();
    showStep(4);
    scrollTop();
  }

  function orderText(chosen) {
    return chosen.perm.map(function (s) { return (s + 1) + '번 컷'; }).join(' → ');
  }

  function copySummary(chosen) {
    var lines = [];
    lines.push('[OrderCut] 5컷 배열 확정');
    lines.push('업종: ' + chosen.catName);
    lines.push('순서: ' + orderText(chosen));
    chosen.perm.forEach(function (slot, i) {
      lines.push((i + 1) + ') ' + (slot + 1) + '번 컷 · ' + chosen.roles[i]);
    });
    lines.push('추천 ' + chosen.rank + '순위 채택 · 선택 ' + chosen.elapsedSec + '초');
    lines.push('세션: ' + chosen.id);
    return lines.join('\n');
  }

  function renderDone() {
    var ch = state.chosen;
    el.doneSub.textContent = ch.catName + ' · 추천 ' + ch.rank + '순위 채택 · 선택 ' + ch.elapsedSec + '초';
    el.orderNums.textContent = ch.perm.map(function (s) { return s + 1; }).join(' → ');
    el.finalStrip.innerHTML = stripHTML(ch.perm, ch.roles.map(function (n, i) {
      return { name: n, short: ch.shorts[i] };
    }));
    el.finalRoles.innerHTML = ch.perm.map(function (slot, i) {
      return '<li><span class="fn">' + (i + 1) + '</span>' +
        '<span class="fr">' + ch.roles[i] + '</span>' +
        '<span class="fs">' + (slot + 1) + '번 컷</span></li>';
    }).join('');
    el.copyText.textContent = copySummary(ch);
  }

  function showStep(n) {
    el.step1.hidden = n !== 1;
    el.step2.hidden = n !== 2;
    el.step3.hidden = n !== 3;
    el.step4.hidden = n !== 4;
    el.hero.hidden = n !== 1;
  }

  /* ---------- 전송 ---------- */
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

  /* ---------- 성과 기록 탭 ---------- */
  function sessionOptions() {
    var sessions = lsGet(K_SESSIONS, []);
    el.sessionPick.innerHTML = '';
    var none = document.createElement('option');
    none.value = '';
    none.textContent = sessions.length ? '선택 안 함 (직접 입력)' : '아직 확정한 배열이 없습니다';
    el.sessionPick.appendChild(none);
    sessions.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s.id;
      o.textContent = fmtTime(s.ts) + ' · ' + s.catName.split(' ')[0] + ' · ' +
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
      return '<div class="perf-item">' +
        '<div class="perf-top"><span class="tag">' + (p.reaction || '기록') + '</span>' +
          '<span>' + fmtTime(p.ts) + '</span>' +
          (p.channel ? '<span>· ' + esc(p.channel) + '</span>' : '') +
        '</div>' +
        '<div class="perf-main">' + (url
          ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(url) + '</a>'
          : esc(p.youtube_url || '')) +
          (p.tiktok_url ? '<br><span style="color:#6b727a">틱톡 ' + esc(p.tiktok_url) + '</span>' : '') +
          (p.session_id ? '<br><span style="color:#6b727a">' + esc(p.session_id) + '</span>' : '') +
        '</div></div>';
    }).join('');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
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
      category: found ? found.catName : '',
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
        ? '기록을 보냈습니다. 다음 배열을 맞추는 데 쓰입니다.'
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

  /* ---------- 내보내기 ---------- */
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
    var head = ['기록시각', '세션ID', '채널', '유튜브주소', '틱톡주소', '반응', '업종', '배열'];
    var rows = [head.join(',')];
    list.forEach(function (p) {
      rows.push([
        new Date(p.ts).toISOString(), p.session_id, p.channel, p.youtube_url,
        p.tiktok_url, p.reaction, p.category, p.chosen_order
      ].map(csvCell).join(','));
    });
    download('ordercut-성과기록-' + new Date().toISOString().slice(0, 10) + '.csv',
      '\ufeff' + rows.join('\n'), 'text/csv;charset=utf-8');
    toast('CSV 파일을 내려받았습니다');
  }

  function exportJson() {
    var data = {
      app: 'OrderCut',
      exported_at: new Date().toISOString(),
      sessions: lsGet(K_SESSIONS, []),
      performances: lsGet(K_PERF, []),
      unsent: lsGet(K_OUTBOX, [])
    };
    download('ordercut-전체기록-' + new Date().toISOString().slice(0, 10) + '.json',
      JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
    toast('JSON 파일을 내려받았습니다');
  }

  /* ---------- 탭 ---------- */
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

  /* ---------- 설치 ---------- */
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

  /* ---------- 이벤트 묶기 ---------- */
  el.toStep2.addEventListener('click', function () {
    if (!state.catId) return;
    renderCutGrid(true);
    showStep(2);
    scrollTop();
  });
  el.backTo1.addEventListener('click', function () { showStep(1); scrollTop(); });
  el.backTo2.addEventListener('click', function () { showStep(2); scrollTop(); });
  el.sampleBtn.addEventListener('click', fillSamples);
  el.toResult.addEventListener('click', function () {
    if (el.toResult.disabled) return;
    buildTop3();
    renderResults();
    showStep(3);
    state.shownAt = performance.now();
    scrollTop();
  });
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
    state.top3 = null; state.chosen = null;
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

  /* ---------- 시작 ---------- */
  renderCats();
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
    state: state, CATS: CATS, scoreOf: scoreOf, top3For: top3For,
    fillSamples: fillSamples, confirmOrder: confirmOrder, buildTop3: buildTop3,
    renderResults: renderResults, showStep: showStep, formReady: formReady
  };
})();
