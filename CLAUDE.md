# 환산 보스배율 보정 (Chrome 확장, MV3)

maplescouter.com(환산 주스탯) 결과 페이지의 보스 카드 퍼센트/상태를 직업별 체급(Q3 환산값)에 맞게 보정해 덮어 보여주는 콘텐츠 스크립트 확장.

## 파일 구성
- `manifest.json` — MV3. `https://maplescouter.com/*`에 `data.js → bossData.js → seasonInfo.js → ranking.js → content.js` 순서로 주입 (전역 공유, 순서 중요). 권한: `activeTab`, `storage`, `alarms`. 백그라운드 `background.js`, 팝업 `popup.html`.
- `ranking.js` — 연무장 랭킹 API에서 직업별 Q3 자동 계산 + `chrome.storage.local`의 `rankingCache`에 12시간 캐시. 전역 `seasonTables = [{ period, tiers: { "9만": { 직업: q3 } } }]` (최신 기수 먼저. 모든 직업이 채워질 때까지 이전 기수를 이어서 받고, 없는 내장 기수는 뒤에 붙임. 기수마다 일부 직업만 있어 기수 개수를 고정하면 안 됨: 6기에는 기준 직업 스트라이커가 없어 7+6기만 쓰면 보정 전체가 멈춤). 실패 시 캐시 → `data.js` 정적 값 fallback.
  - API: `GET https://api.maplescouter.com/api/ranking/battle/seasons` (`{ seasons: [{period, count}], defaultPeriod }`), `GET .../battle?season=N` (캐릭터별 `class`, `dps9`~`dps14`, `trusted`, `overcycle`, `invalid` …). 헤더 `api-key` 필요(사이트 프론트 공개 키, 바뀌면 fallback으로 동작).
  - 계산 규칙(사이트 화면과 5기 288/288 일치 확인): `trusted && !overcycle && !invalid` 기록만, 직업별 선형 보간 Q3(`(n-1)*0.75`, 엑셀 QUARTILE.INC), 반올림. 단위 억.
  - `api.maplescouter.com`은 CORS로 `https://maplescouter.com` origin 허용 → 콘텐츠 스크립트에서 바로 fetch (host_permissions 불필요). 직접 curl은 Cloudflare 403.
- `seasonInfo.js` — `seasonEndDates = { 기수: "YYYY-MM-DD" }`. API로 종료일을 알 수 없어 수동 관리. 라벨은 등록 시 `연무장 6기 · 2026년 11월 18일 기준`, 미등록 시 `연무장 N기 기준`.
- `data.js` — 오프라인 fallback용 정적 데이터 `season5Data`, `season6Data` (`{ q3, rate }`).
- `bossData.js` — `bossData[이미지파일명] = { name, maxParty }`. 키는 카드 `img[alt="boss"]`의 src 파일명(확장자 제외).
- `content.js` — UI/보정 로직. 빌드/번들 없음, 바닐라 JS.
- `convert_data.py` — (구) 통계 txt → `data.js` 형식 변환기. 자동 수집 도입 후엔 fallback 데이터 갱신용으로만 사용.

## 핵심 로직 (content.js)
- 대상 페이지: URL에 `maplescouter.com/ko/result` 포함 시에만 우상단 토글 UI 생성. SPA라 `MutationObserver`로 URL 변화/DOM 변화 감지.
- 직업명: `#content-container h4.text-base` 텍스트를 `/`로 나눈 두 번째 값.
- 보정 계수 = `내 직업 Q3 / 스트라이커 Q3` (스탯값 기준 9만~14만 구간 선형 보간). 사이트 원본 퍼센트가 스트라이커 기준이라는 전제.
- 상태 판정(`getStatusAndStyle`)은 보정 퍼센트로 하고, `95` 토글이 켜지면 **표시용** 퍼센트만 `×100/95` 후보정.
- 원본 div는 숨기고 `.scouter-status-overlay` / `.scouter-percent-overlay` 오버레이 삽입, 카드에 `.edit`(보정), `.edit-95` 뱃지. OFF 시 `restoreBossCards()`로 원복.
- ON 상태에선 200ms `setInterval`로 `modifyBossCards()` 재실행 (원본 수치 변화는 `dataset.lastStat`로 감지).
- 상태 저장: `chrome.storage.local`의 `scouterON`, `scouter95ON`. 확장 재로드 후 무효 컨텍스트 예외를 try/catch로 흡수.
- 기준 라벨(`#scouter-date-label`)은 `getSeasonLabel()`로 생성, 랭킹 데이터 갱신 시 다시 그림. 기수 종료 시 `seasonInfo.js`에 날짜 추가.

## 주의점
- DOM 셀렉터가 사이트의 Tailwind 클래스에 강하게 의존함 (`div.relative > div.flex.flex-wrap.gap-1`, `div.relative.z-10`, `.pointer-events-auto.flex.flex-col.items-start` 등). 사이트 개편 시 가장 먼저 깨지는 부분.
- 카드 infoArea 자식 순서 가정: [0] 상태, [1] 스탯, [2] 퍼센트.
- 사이트 CSS 변수(`--surface-*`, `--text-*`)를 그대로 사용해 색상 맞춤.
- 직업명 문자열은 사이트 표기와 정확히 일치해야 함 (예: `아크메이지(불,독)`).
- 파일 인코딩 UTF-8, 줄바꿈 CRLF 유지.

## 개발/테스트
- 빌드 단계 없음. `chrome://extensions` → 개발자 모드 → "압축해제된 확장 프로그램 로드"로 이 폴더 로드, 수정 후 새로고침 버튼 + 대상 탭 새로고침.
- 자동 테스트 없음. 실제 maplescouter 결과 페이지에서 수동 확인. 랭킹 API 응답이 필요하면 브라우저 DevTools에서 HAR을 받아 분석 (HAR에는 쿠키 등 민감정보가 있으니 저장소에 넣지 말 것).
- 환경: Node v26 (`G:\tool\nodejs`), Python 3.10. 수정 후 문법 확인: `node --check content.js` (data.js, bossData.js도 동일).
- 버전 올릴 땐 `manifest.json`의 `version` 수정.

## 배포 / 업데이트 알림 (ReAnime-Subtitle-Linker와 같은 방식)
- 사용자는 GitHub 릴리스 ZIP을 받아 압축해제 설치. Chrome이 자동 갱신하지 못하므로 확장이 새 버전을 **알리기만** 함.
- `.github/workflows/release.yml`: main에 `manifest.json`이 바뀐 커밋이 push되면 `v<version>` 릴리스가 없을 때만 폴더(`.git`, `.github`, `CLAUDE.md`, `.gitignore`, `.gitattributes`, `convert_data.py` 제외)를 `환산 보스배율 보정/` 폴더로 묶어 `maplescouter-boss-rate-correction-<버전>.zip`(영문, GitHub이 첨부 이름 한글 삭제) 릴리스 생성.
- `update-check.js`: `api.github.com/repos/<repo>/releases/latest` 확인 → `chrome.storage.local`의 `updateInfo`(`current`, `latest`, `available`, `page`, `download`) 저장 + 아이콘 `NEW` 배지. `background.js`(classic 서비스 워커, `importScripts`)가 시작 시 + 6시간마다 실행, `popup.html`에서도 사용.
- 알림 표시: 팝업(`popup.html`/`popup.js`) 배너(ZIP 다운로드·변경 내역 링크), 결과 페이지 기준 라벨 아래 `#scouter-update-link`(content.js `syncUpdateNotice`, `storage.onChanged`로 갱신).
- **배포 규칙: 사용자에게 내보낼 변경은 `manifest.json` version을 올려 push.** 버전이 안 바뀌면 릴리스도 알림도 생기지 않음.
- GitHub: `neighborsbear/maplescouter-boss-rate-correction` (public, 브랜치 main).
