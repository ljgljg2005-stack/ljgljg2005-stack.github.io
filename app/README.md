# 이국장 앱 (2단 정적 PWA)

`https://ljgljg2005-stack.github.io/app/` 에 올라가는 **정적 웹앱**입니다.
서버도, 데이터베이스도, 외부 CDN도 쓰지 않습니다. 저장소 안의 파일만으로 동작합니다.

## 무엇이 들어 있나

| 파일 | 역할 |
|---|---|
| `index.html` | 첫 화면 — 세 갈래(숏폼커머스실습 · 이국장의 소싱여행 · 박람회신문) 안내 |
| `shortform.html` | 숏폼커머스실습 — 매장 방문 일대일 실습 안내 (금액 미기재) |
| `kakao-friends.html` | 이국장의 소싱여행 — 월 2회 소싱취재 소식과 원가 특가 |
| `expo.html` | 박람회신문 — 취재·보도·제휴 / AI 자동화 무료 특강 |
| `privacy.html` | 개인정보 처리방침 |
| `offline.html` | 연결이 끊겼을 때 보이는 안내 |
| `config.js` | **주소·연락처를 넣는 유일한 파일** |
| `app.js` / `styles.css` | 동작과 화면 |
| `manifest.webmanifest` / `sw.js` | 홈 화면 추가(PWA) · 오프라인 보기 |
| `data/notices.json` | `이번 달 소식` 목록 |
| `icons/` | 앱 아이콘 |

## 배포 전에 채울 것 — `config.js` 한 파일

1. **카카오톡 채널 주소 3개** — `kakao.shortform` / `kakao.kakaoFriends` / `kakao.expo`
   같은 채널의 일대일 채팅 주소는 `kakao.shortformChat` / `kakao.kakaoFriendsChat` / `kakao.expoChat`
   ("카톡으로 일대일 상담" 같은 버튼은 채팅 주소로 바로 열립니다)
2. **구글 폼 주소 1개** — `forms.common.url`
   `'유형'` 문항의 항목 ID는 `entryType` 에 넣어 두면 상담·특강 버튼으로 열 때 미리 골라집니다.
   이 폼에는 `'출처'` 문항이 없어 `entrySource` 는 비워 두었습니다
   (링크 뒤 `utm_campaign` 값으로 신청 경로가 구분됩니다).

**2026-12-02 기준 — 세 채널·구글 폼 주소가 모두 채워져 있어 `PLACEHOLDER` 가 없습니다.**

| 키 | 값 |
|---|---|
| `kakao.shortform` | `https://pf.kakao.com/_xlxiNeX` (숏폼커머스실습 · 2026-12-02 채널 개설) |
| `kakao.kakaoFriends` | `https://pf.kakao.com/_NxcaeX` (이국장의 소싱여행) |
| `kakao.expo` | `https://pf.kakao.com/_dLaeX` (박람회신문) |
| `forms.common.url` | `https://docs.google.com/forms/d/e/1FAIpQLSdCDU8…Smqg/viewform` |

`PLACEHOLDER` 가 남아 있는 동안에는 그 버튼이 **회색으로 비활성**되고,
누르면 "주소가 아직 등록되지 않았습니다" 안내만 뜹니다. 잘못된 링크로 나가지 않습니다.

## 소식 바꾸기

`data/notices.json` 의 `notices` 배열을 고치면 앱을 열 때 반영됩니다
(서비스 워커가 이 파일만은 항상 새로 받아옵니다).
`link` 가 비어 있으면 '자세히 보기' 버튼이 나오지 않습니다.

## 배포

```bash
cd <저장소 폴더>
git add app index.html metaverse
git commit -m "브랜드 개편: 숏폼커머스교육 → 숏폼커머스실습"
git push
```

푸시 후 1~2분 뒤 `https://ljgljg2005-stack.github.io/app/` 에서 열립니다.
**루트 `/` 와 `/metaverse/` 도 2026-12-02 브랜드 개편(숏폼커머스실습) 때 함께 고쳤습니다.** 루트 파일은 `git add index.html metaverse` 로 따로 커밋합니다.

## 고칠 때 주의

- 화면 파일을 고쳤으면 `sw.js` 의 `VERSION` 을 올리세요(예: `v1.0.1-2026-12-05`).
  그래야 이미 앱을 설치한 기기에도 새 화면이 반영됩니다.
- `config.js` 와 `data/notices.json` 은 버전을 올리지 않아도 항상 새로 받아옵니다.
- **비밀번호·토큰·웹훅 주소를 이 폴더에 넣지 마세요.** 이 저장소는 공개입니다.
- 외부 CDN·폰트·스크립트를 추가하지 마세요. 지금은 완전히 자급자족입니다.

## 참고 — 아직 안 된 것

- **웹 푸시 발송**: 진짜 푸시 알림은 보내는 쪽 서버(또는 외부 푸시 서비스)가 필요합니다.
  제로 서버 원칙과 충돌하므로 지금은 **홈 화면 추가 + 오프라인 보기 + 소식 갱신**까지만 되어 있습니다.
  푸시를 하려면 2단계에서 별도로 방법을 정해야 합니다.
- **사업자 정보**: `config.js` 의 `business` 를 채우면 푸터에 자동으로 표시됩니다.
