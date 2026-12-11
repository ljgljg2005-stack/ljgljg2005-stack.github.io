/* ============================================================
   OrderCut 설정 (config.js — v3.6.2)
   - 웹앱은 API 키를 갖지 않습니다. 아래 RELAY(Apps Script 중계)가 키를 붙여
     https://api.ordercut.kr 로 넘기고, 응답 JSON 을 그대로 돌려줍니다.
   - 호출 모양: POST RELAY.url · text/plain(사전 요청 없음) · {op, body}
     op = recommend · select · outcome
   - dataSource: 시험 기간에는 'internal_test' 로 보내 학습에서 걸러낼 수 있게 합니다.
     실서비스로 바꿀 때는 아래 dataSource 한 줄만 "webapp" 으로 고치면 됩니다.
   - v3.6.2: 예전 채점 Apps Script · 비공개 Google Form 전송을 중계(RELAY)로 이전했습니다.
     가중치·채점 공식은 서버(api.ordercut.kr)에만 있고 브라우저로 내려오지 않습니다.
   ============================================================ */
window.ORDERCUT_RELAY = {
  /* Apps Script 중계 /exec 주소 — 웹앱은 이 주소로만 이야기합니다. */
  url: "https://script.google.com/macros/s/AKfycbyMpHwayOQrx8evxj8yFDU7_B1xnzgkxPjxJ7iq29PU0sLAJ5lGcBnHYgv_XG7OsN0rzA/exec",
  /* 시험 기간 표시 — 실서비스 전환 시 "webapp" */
  dataSource: "internal_test",
  timeoutMs: 22000
};
