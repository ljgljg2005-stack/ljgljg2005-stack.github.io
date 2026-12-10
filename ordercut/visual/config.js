/* ============================================================
   OrderCut 설정 — 영상오더컷 (config.js · v1.0.0)
   - action 을 비우면 이 기기 저장 + 요청 데이터(JSON) 출력만 동작합니다.
   - action 을 채우면 아래 엔트리 이름에 맞춰 비공개 Google Form 으로 보냅니다.
     (top3 칸에 화면 구성 페이로드 JSON 이 그대로 실립니다)
   ============================================================ */
window.ORDERCUT_FORM = {
  action: "",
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
