/* ============================================================
   앱 설정 파일 — 주소·연락처는 이 파일 한 곳만 고치면 전체 화면에 반영됩니다.
   ============================================================

   [ 바뀐 곳 — 2026-12-02 첫 배포 ]

   1) 카카오톡 채널 홈 URL 3개 + 일대일 채팅 URL 3개  →  kakao 아래에 입력 완료

   2) 구글 폼 1개  →  forms.common.url 에 입력 완료
      · 짧은 주소 https://forms.gle/JvM9XPNaZCNG8FZh9 를 실제 폼 주소로 풀어서 넣었습니다.
        (짧은 주소에 붙인 경로 값이 넘어가지 않아서 실제 주소를 씁니다)
      · 폼 문항: ① 유형 ② 가게(업체) 이름 ③ 연락처 ④ 이메일 ⑤ 수신 동의
      · '유형' 문항 항목 ID 를 알아서 forms.common.entryType 에 넣었습니다.
        그래서 상담·특강 버튼으로 열면 유형이 미리 골라져 있습니다.

   3) 주소에 "PLACEHOLDER" 가 남아 있으면
      화면에서 '준비 중'으로 표시되고, 잘못된 링크로 나가지 않습니다.

   ※ 이 파일에는 비밀번호·토큰·웹훅 주소를 절대 넣지 않습니다. (보안 23원칙 2)
   ============================================================ */

window.APP_CONFIG = {
  // ── 브랜드 ────────────────────────────────────────────────
  site: {
    appName: "이국장",
    appTagline: "가게 혜택·소식",
    origin: "https://ljgljg2005-stack.github.io",
    basePath: "/app/"
  },

  // ── 1단: 카카오톡 채널 3개 ───────────────────────────────
  kakao: {
    // ① 숏폼커머스실습 (가게 사장님·셀러 · 일대일 상담)
    shortform: "https://pf.kakao.com/_xlxiNeX",
    shortformChat: "https://pf.kakao.com/_xlxiNeX/chat",
    // ② 이국장의 소싱여행 (소비자 · 월 2회 원가 특가)
    kakaoFriends: "https://pf.kakao.com/_NxcaeX",
    kakaoFriendsChat: "https://pf.kakao.com/_NxcaeX/chat",
    // ③ 박람회신문 (제조사·생산자·수입상·창고 · 취재·제휴)
    expo: "https://pf.kakao.com/_dLaeX",
    expoChat: "https://pf.kakao.com/_dLaeX/chat"
  },

  // ── 3단: 구글 폼 · 구글시트 ──────────────────────────────
  forms: {
    common: {
      // '숏폼커머스실습 · 무료 팁 & 실습 신청' 폼
      // (짧은 주소 forms.gle/JvM9XPNaZCNG8FZh9 의 실제 주소)
      url: "https://docs.google.com/forms/d/e/1FAIpQLSdCDU8UhDH-a0-F5DuV0gZLtQTJqbMVrDqVsOyJmLef0ySmqg/viewform",
      // '출처' 문항은 이 폼에 없습니다. 신청 경로는 링크 뒤 utm_campaign 값으로 구분합니다.
      entrySource: "",
      // '유형' 문항 항목 ID — 방문형(식당·카페·미용실 등) / 판매형(매장·온라인·셀러 등)
      entryType: "entry.64756225"
    },
    // 신청 경로별 미리 채울 값 — 구글 폼의 '유형' 선택지와 같은 문구를 씁니다.
    // 값이 비어 있으면 그 문항은 비워 둡니다(폼에 없는 선택지를 넣으면 골라지지 않습니다).
    presets: {
      // 공급사(제조사·생산자)는 폼의 '유형' 두 선택지에 해당하지 않아 비워 둡니다.
      expoPress: { source: "박람회신문 · 취재·보도·제휴", type: "" },
      expoLecture: { source: "박람회신문 · AI 자동화 무료 특강", type: "판매형(매장·온라인·셀러 등)" },
      storeConsult: { source: "숏폼커머스실습 · 상담 예약", type: "방문형(식당·카페·미용실 등)" }
    }
  },

  // ── 연락처 ───────────────────────────────────────────────
  contact: {
    phone: "010-8461-5510",
    phoneHref: "tel:+821084615510",
    email: "" // 보도자료·제휴 메일 주소가 정해지면 입력하세요 (비워 두면 화면에 나오지 않습니다)
  },

  // ── 사업자 정보 (개설 후 채우면 푸터에 표시됩니다) ───────
  business: {
    name: "",        // 예: 숏폼커머스실습
    ceo: "",         // 대표자
    regNo: "",       // 사업자등록번호
    address: "",     // 사업장 주소
    reportNo: ""     // 통신판매업 신고번호
  },

  // ── 소식 파일 (수정하면 앱을 열 때 반영됩니다) ───────────
  noticesUrl: "data/notices.json"
};
