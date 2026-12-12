# 환산 보스배율 보정 (Chrome 확장, MV3)

maplescouter.com(환산 주스탯) 결과 페이지의 보스 카드 퍼센트/상태를 직업별 체급(Q3 환산값)에 맞게 보정해 덮어 보여주는 콘텐츠 스크립트 확장.

## 파일 구성
- `manifest.json` — MV3. `https://maplescouter.com/*`에 `data.js → bossData.js → content.js` 순서로 주입 (전역 변수 공유이므로 순서 중요). 권한: `activeTab`, `storage`.
- `data.js` — `season5Data`, `season6Data`: `{ "9만"~"14만": { 직업명: { q3, rate } } }`. q3 단위는 억(1조 = 10000). season6은 일부 직업만 있음 → 없으면 season5로 fallback.
- `bossData.js` — `bossData[이미지파일명] = { name, maxParty }`. 키는 카드 `img[alt="boss"]`의 src 파일명(확장자 제외).
- `content.js` — 전체 로직. 빌드/번들 없음, 바닐라 JS.
- `convert_data.py` — 통계 txt(티어 헤더 `9만` 등 + 순위/직업/Q3/배율 행)를 드래그앤드롭하면 `output/<이름>.js` 생성. 파일명/내용에 `6기`가 있으면 `season6Data`, 아니면 `season5Data`. 생성 결과를 `data.js`에 수동 반영.

## 핵심 로직 (content.js)
- 대상 페이지: URL에 `maplescouter.com/ko/result` 포함 시에만 우상단 토글 UI 생성. SPA라 `MutationObserver`로 URL 변화/DOM 변화 감지.
- 직업명: `#content-container h4.text-base` 텍스트를 `/`로 나눈 두 번째 값.
- 보정 계수 = `내 직업 Q3 / 스트라이커 Q3` (스탯값 기준 9만~14만 구간 선형 보간). 사이트 원본 퍼센트가 스트라이커 기준이라는 전제.
- 상태 판정(`getStatusAndStyle`)은 보정 퍼센트로 하고, `95` 토글이 켜지면 **표시용** 퍼센트만 `×100/95` 후보정.
- 원본 div는 숨기고 `.scouter-status-overlay` / `.scouter-percent-overlay` 오버레이 삽입, 카드에 `.edit`(보정), `.edit-95` 뱃지. OFF 시 `restoreBossCards()`로 원복.
- ON 상태에선 200ms `setInterval`로 `modifyBossCards()` 재실행 (원본 수치 변화는 `dataset.lastStat`로 감지).
- 상태 저장: `chrome.storage.local`의 `scouterON`, `scouter95ON`. 확장 재로드 후 무효 컨텍스트 예외를 try/catch로 흡수.
- UI의 기준일 문구(`'2026년 11월 18일 기준'`)는 데이터 갱신 시 같이 바꿀 것.

## 주의점
- DOM 셀렉터가 사이트의 Tailwind 클래스에 강하게 의존함 (`div.relative > div.flex.flex-wrap.gap-1`, `div.relative.z-10`, `.pointer-events-auto.flex.flex-col.items-start` 등). 사이트 개편 시 가장 먼저 깨지는 부분.
- 카드 infoArea 자식 순서 가정: [0] 상태, [1] 스탯, [2] 퍼센트.
- 사이트 CSS 변수(`--surface-*`, `--text-*`)를 그대로 사용해 색상 맞춤.
- 직업명 문자열은 사이트 표기와 정확히 일치해야 함 (예: `아크메이지(불,독)`).
- 파일 인코딩 UTF-8, 줄바꿈 CRLF 유지.

## 개발/테스트
- 빌드 단계 없음. `chrome://extensions` → 개발자 모드 → "압축해제된 확장 프로그램 로드"로 이 폴더 로드, 수정 후 새로고침 버튼 + 대상 탭 새로고침.
- 자동 테스트 없음. 실제 maplescouter 결과 페이지에서 수동 확인.
- 환경: Node v26 (`G:\tool\nodejs`), Python 3.10. 수정 후 문법 확인: `node --check content.js` (data.js, bossData.js도 동일).
- 버전 올릴 땐 `manifest.json`의 `version` 수정.
