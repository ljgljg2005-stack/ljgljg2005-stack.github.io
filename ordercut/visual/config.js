/* ============================================================
   OrderCut 설정 — 영상오더컷 (config.js · v1.0.3)
   - 웹앱은 API 키를 갖지 않습니다. 아래 RELAY(Apps Script 중계)가 키를 붙여
     https://api.ordercut.kr 로 넘기고, 응답 JSON 을 그대로 돌려줍니다.
   - 호출 모양: POST RELAY.url · text/plain(사전 요청 없음) · {op, body}
     영상 화면은 op:'recommend'(세션이 없을 때) · op:'select' 만 씁니다.
   - dataSource: 시험 기간에는 'internal_test'. 실서비스 전환 시 한 줄만 "webapp".
   - v1.0.3: 예전 비공개 Google Form 전송 설정을 중계(RELAY)로 바꿨습니다.
   ============================================================ */
window.ORDERCUT_RELAY = {
  url: "https://script.google.com/macros/s/AKfycbyMpHwayOQrx8evxj8yFDU7_B1xnzgkxPjxJ7iq29PU0sLAJ5lGcBnHYgv_XG7OsN0rzA/exec",
  dataSource: "internal_test",   /* 실서비스: "webapp" */
  timeoutMs: 30000
};
