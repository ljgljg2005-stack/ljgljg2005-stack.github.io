/* ============================================================
   OrderCut — 5컷 배열 선별기
   - 사진은 브라우저 메모리에서만 처리 (서버 전송 없음)
   - 120가지 순열 채점 → TOP 3 제시
   - 확정 결과·D+7 성과는 localStorage + (설정 시) Google Form 전송
   ============================================================ */

/* 전송 설정이 비어 있으면 비활성 상태로 동작합니다 */
window.ORDERCUT_FORM = {
  action: "",   /* 예: https://docs.google.com/forms/d/e/1FAIpQLS.../formResponse */
  entries: {
    event:       "",   /* entry.0000000001 */
    session_id:  "",
    category:    "",
    cut_tags:    "",
    top3:        "",
    chosen_order:"",
    chosen_rank: "",
    elapsed_sec: "",
    channel:     "",
    youtube_url: "",
    tiktok_url:  "",
    reaction:    "",
    ts:          ""
  }
};
