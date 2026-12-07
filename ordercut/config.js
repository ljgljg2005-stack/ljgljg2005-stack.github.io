/* ============================================================
   OrderCut 설정 (config.js — v2.1)
   - 비공개 Google Form 1개로 레시피 확정·D+3 성과 기록을 모읍니다.
   - ORDERCUT_API: 채점·TOP3 추천을 하는 비공개 백엔드(Google Apps Script 웹앱).
     가중치·채점 공식·역할 속성 수치는 서버 안에만 있고 브라우저로 내려오지 않습니다.
   - 응답은 ljgljg2005@gmail.com 계정 안에만 쌓입니다.
   - action 을 비우면 이 기기 저장 + CSV/JSON 내보내기만 동작합니다.
   - v2.1: 채점은 서버(ordercut-recipe v2.1)에서만 수행. top3 안에 점수 없이
     순위·배열·음성·영상 속성만 기록합니다.
   ============================================================ */
window.ORDERCUT_API = {
  /* Apps Script 웹앱 /exec 주소 — POST(text/plain)로
     {stage, purpose_id, industry_id, cuts, seq_perm, voice, bias} 를 보냅니다. */
  base: "https://script.google.com/macros/s/AKfycbzwT8nS9qvp6RSJ1D4bE1Zcz3aOj_JT76_maL1QYykscz4gTrYpKVKHr69IQe4b_0lkdw/exec"
};

window.ORDERCUT_FORM = {
  action: "https://docs.google.com/forms/d/e/1FAIpQLSe884_70lzehLYWuHEubFHI88Cb_IKcq_ikbj78iXQR9ZJ3_A/formResponse",
  entries: {
    event        : "entry.330022450",
    session_id   : "entry.349071701",
    category     : "entry.2027973746",
    cut_tags     : "entry.1296183350",
    top3         : "entry.1465051403",
    chosen_order : "entry.1895795018",
    chosen_rank  : "entry.28065831",
    elapsed_sec  : "entry.1716908034",
    channel      : "entry.147528583",
    youtube_url  : "entry.1738420056",
    tiktok_url   : "entry.1410026036",
    reaction     : "entry.965737530",
    ts           : "entry.418664304"
  }
};
