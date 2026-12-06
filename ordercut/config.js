/* ============================================================
   OrderCut 전송 설정 (v2.0 — 엔트리 ID는 1단계와 동일 13개)
   - 비공개 Google Form 1개로 레시피 확정·D+3 성과 기록을 모읍니다.
   - 응답은 ljgljg2005@gmail.com 계정 안에만 쌓입니다.
   - action 을 비우면 이 기기 저장 + CSV/JSON 내보내기만 동작합니다.
   - 폼을 바꾸면 이 파일의 엔트리 ID와 index.html 의 config.js 버전을 함께 올립니다.
   - v2.0: category="목적 (업종)", top3 안에 schema_version·purpose·industry·
     seq_top3·voice_selected·visual_selected·voice_top3·visual_top3 를 JSON 으로 기록.
   ============================================================ */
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
