/* ============================================================
   공용 스크립트 — 설정 반영 · 링크 연결 · PWA 설치 · 소식
   ============================================================ */
(function () {
  "use strict";

  var CFG = window.APP_CONFIG || {};
  var PLACEHOLDER = "PLACEHOLDER";
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ── 작은 도우미 ─────────────────────────────────────── */
  function get(obj, path) {
    return path.split(".").reduce(function (o, k) {
      return (o == null ? undefined : o[k]);
    }, obj);
  }
  function isPending(url) {
    return !url || String(url).indexOf(PLACEHOLDER) !== -1;
  }

  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
  }

  /* ── 1. 카카오톡 채널 링크 ───────────────────────────── */
  function bindKakaoLinks() {
    $$("[data-link]").forEach(function (el) {
      var key = el.getAttribute("data-link");
      var url = get(CFG, key);
      if (isPending(url)) {
        el.setAttribute("aria-disabled", "true");
        el.removeAttribute("href");
        el.removeAttribute("target");
        el.removeAttribute("rel");
        el.setAttribute("data-pending", "1");
        el.setAttribute("title", "채널 주소 등록 전입니다 — 준비 중");
        return;
      }
      el.setAttribute("href", url);
      if (/^https?:/i.test(url)) {
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener noreferrer");
      }
    });
  }

  /* ── 2. 구글 폼 신청 링크 (경로·출처 분리) ───────────── */
  function buildFormUrl(formKey) {
    var forms = CFG.forms || {};
    var common = forms.common || {};
    var base = common.url;
    if (isPending(base)) return null;

    var preset = (forms.presets || {})[formKey] || {};
    var params = [];

    function add(k, v) {
      if (!k || !v) return;
      params.push(encodeURIComponent(k) + "=" + encodeURIComponent(v));
    }

    // 항목 ID 를 등록했다면 폼 안의 '출처·가게 유형' 문항이 미리 채워집니다.
    add(common.entrySource, preset.source);
    add(common.entryType, preset.type);
    // 항목 ID 가 없어도 신청 경로는 링크 값으로 구분됩니다.
    add("utm_source", "pwa");
    add("utm_medium", "webapp");
    add("utm_campaign", formKey);

    if (!params.length) return base;
    return base + (base.indexOf("?") === -1 ? "?" : "&") + params.join("&");
  }

  function bindFormLinks() {
    $$("[data-form]").forEach(function (el) {
      var url = buildFormUrl(el.getAttribute("data-form"));
      if (!url) {
        el.setAttribute("aria-disabled", "true");
        el.removeAttribute("href");
        el.setAttribute("data-pending", "1");
        el.setAttribute("title", "구글 폼 링크 등록 전입니다 — 준비 중");
        return;
      }
      el.setAttribute("href", url);
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer");
    });
  }

  /* ── 3. 준비 중 링크 클릭 안내 ───────────────────────── */
  document.addEventListener("click", function (e) {
    var el = e.target.closest ? e.target.closest("[data-pending]") : null;
    if (!el) return;
    e.preventDefault();
    var kind = el.hasAttribute("data-form") ? "신청 폼" : "카카오톡 채널";
    toast(kind + " 주소가 아직 등록되지 않았습니다. 등록되면 이 버튼으로 바로 연결됩니다.");
  });

  /* ── 4. 설정값을 화면에 채우기 ───────────────────────── */
  function fillConfig() {
    $$("[data-cfg]").forEach(function (el) {
      var v = get(CFG, el.getAttribute("data-cfg"));
      if (v) el.textContent = v;
      else if (el.hasAttribute("data-hide-empty")) el.remove();
    });

    // 연락처(전화)
    var phone = get(CFG, "contact.phone");
    var phoneHref = get(CFG, "contact.phoneHref") || (phone ? "tel:" + phone.replace(/[^0-9+]/g, "") : "");
    $$("[data-phone]").forEach(function (el) {
      if (!phone) { if (el.hasAttribute("data-hide-empty")) el.remove(); return; }
      if (el.tagName === "A") el.setAttribute("href", phoneHref);
      if (!el.children.length) el.textContent = phone;
    });
    // 번호가 들어가는 자리 (문구는 그대로 두고 값만 교체)
    $$("[data-phone-text]").forEach(function (el) { el.textContent = phone || ""; });

    // 이메일 (미정이면 숨김)
    var email = get(CFG, "contact.email");
    $$("[data-email]").forEach(function (el) {
      if (email) {
        el.textContent = email;
        if (el.tagName === "A") el.setAttribute("href", "mailto:" + email);
      } else {
        el.remove();
      }
    });

    // 사업자 정보 — 값이 있는 줄만 표시
    var biz = CFG.business || {};
    var bizAny = false;
    $$("[data-biz]").forEach(function (el) {
      var v = biz[el.getAttribute("data-biz")];
      if (v) { bizAny = true; el.textContent = v; el.hidden = false; }
      else { el.hidden = true; el.textContent = ""; }
    });
    var bizBox = $("[data-biz-wrap]");
    if (bizBox) bizBox.hidden = !bizAny;

    // 연도
    $$("[data-year]").forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
  }

  /* ── 5. 소식 목록 ────────────────────────────────────── */
  function loadNotices() {
    var box = $("[data-notices]");
    if (!box || !CFG.noticesUrl) return;

    fetch(CFG.noticesUrl, { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("no notices"); return r.json(); })
      .then(function (data) {
        var items = (data && data.notices) || [];
        if (!items.length) {
          box.innerHTML = '<li class="notices-empty">아직 등록된 소식이 없습니다.</li>';
          return;
        }
        box.innerHTML = items.slice(0, 5).map(function (n) {
          var title = escapeHtml(n.title || "");
          var body = n.body ? "<span>" + escapeHtml(n.body) + "</span>" : "";
          var link = "";
          if (n.link && !isPending(n.link)) {
            link = '<a class="tagline" style="margin-top:6px;display:inline-flex" href="' +
              escapeHtml(n.link) + '" target="_blank" rel="noopener noreferrer">자세히 보기</a>';
          }
          return '<li><div class="d">' + escapeHtml(n.date || "") + '</div><div class="t"><b>' +
            title + "</b>" + body + link + "</div></li>";
        }).join("");
      })
      .catch(function () {
        box.innerHTML = '<li class="notices-empty">소식을 불러오지 못했습니다.</li>';
      });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ── 6. 홈 화면에 추가 (강요하지 않음) ───────────────── */
  var deferredPrompt = null;
  var isStandalone = window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  function syncInstallUI() {
    $$("[data-install]").forEach(function (btn) {
      if (isStandalone) { btn.hidden = true; return; }
      btn.hidden = false;
    });
  }

  function ensureSheet() {
    if ($("#install-sheet")) return;
    var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<div class="backdrop" id="install-backdrop"></div>' +
      '<div class="sheet" id="install-sheet" role="dialog" aria-modal="true" aria-labelledby="install-title" aria-hidden="true">' +
        '<h2 id="install-title">홈 화면에 추가하기</h2>' +
        '<p class="sub">앱처럼 바로 열 수 있습니다. 설치비도, 로그인도 없습니다.</p>' +
        '<div id="install-ios"' + (isIOS ? "" : " hidden") + '>' +
          '<ol>' +
            '<li>사파리 아래쪽 <b>공유</b> 버튼을 누릅니다.</li>' +
            '<li>목록에서 <b>홈 화면에 추가</b>를 고릅니다.</li>' +
            '<li>오른쪽 위 <b>추가</b>를 누르면 끝입니다.</li>' +
          '</ol>' +
        '</div>' +
        '<div id="install-android"' + (isIOS ? " hidden" : "") + '>' +
          '<ol>' +
            '<li>크롬 오른쪽 위 <b>⋮</b> 메뉴를 누릅니다.</li>' +
            '<li><b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 고릅니다.</li>' +
            '<li><b>추가</b>를 누르면 끝입니다.</li>' +
          '</ol>' +
        '</div>' +
        '<button class="btn btn-line" type="button" data-install-close>닫기</button>' +
      '</div>';
    while (wrap.firstChild) document.body.appendChild(wrap.firstChild);
  }

  function openSheet() {
    ensureSheet();
    var sheet = $("#install-sheet"), backdrop = $("#install-backdrop");
    if (!sheet || !backdrop) return;
    sheet.classList.add("show");
    backdrop.classList.add("show");
    sheet.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    var first = sheet.querySelector("button");
    if (first) first.focus();
  }

  function closeSheet() {
    var sheet = $("#install-sheet"), backdrop = $("#install-backdrop");
    if (!sheet || !backdrop) return;
    sheet.classList.remove("show");
    backdrop.classList.remove("show");
    sheet.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function initInstall() {
    syncInstallUI();

    document.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-install]") : null;
      if (!btn) return;
      e.preventDefault();
      if (isStandalone) { toast("이미 홈 화면에서 열려 있습니다."); return; }

      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function (choice) {
          if (choice && choice.outcome === "accepted") toast("홈 화면에 추가되었습니다.");
          deferredPrompt = null;
          syncInstallUI();
        });
        return;
      }
      openSheet();
    });

    document.addEventListener("click", function (e) {
      if (!e.target.closest) return;
      if (e.target.closest("[data-install-close]") || e.target.closest("#install-backdrop")) {
        closeSheet();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeSheet();
    });

    // 안드로이드 크롬: 설치 배너를 직접 띄울 수 있는 이벤트
    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      deferredPrompt = e;
      syncInstallUI();
    });

    window.addEventListener("appinstalled", function () {
      deferredPrompt = null;
      isStandalone = true;
      syncInstallUI();
      toast("홈 화면에 추가되었습니다.");
    });

  }

  /* ── 7. 하단 CTA 표시 ────────────────────────────────── */
  function initCtaBar() {
    var bar = $("[data-cta-bar]");
    if (!bar) return;
    var anchor = $(".hero") || $("h1");
    if (!("IntersectionObserver" in window) || !anchor) {
      bar.classList.add("show");
      return;
    }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        bar.classList.toggle("show", !en.isIntersecting);
      });
    }, { rootMargin: "-40px 0px 0px 0px", threshold: 0 }).observe(anchor);
  }

  /* ── 8. 서비스 워커 등록 ─────────────────────────────── */
  function initSW() {
    if (!("serviceWorker" in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return;

    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js", { scope: "./" })
        .then(function (reg) {
          document.documentElement.setAttribute("data-sw", "registered");
          if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
        })
        .catch(function (err) {
          document.documentElement.setAttribute("data-sw", "failed");
          if (window.console && console.warn) console.warn("[sw] 등록 실패:", err && err.message);
        });

      var reloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (reloaded) return;
        reloaded = true;
      });
    });
  }

  /* ── 실행 ────────────────────────────────────────────── */
  function init() {
    bindKakaoLinks();
    bindFormLinks();
    fillConfig();
    loadNotices();
    initInstall();
    initCtaBar();
    initSW();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
