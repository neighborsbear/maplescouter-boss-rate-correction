// 자동 업데이트 (git pull 방식, 압축해제 로드 전용)
// 1) 디스크의 manifest.json 버전이 실행 중 버전과 다르면 (= git pull로 파일 갱신됨) 확장 자동 재로드
// 2) GitHub의 최신 manifest 버전이 더 높으면 아이콘에 NEW 뱃지 표시 (아직 pull 안 된 상태 알림)

const REMOTE_MANIFEST_URL =
  'https://raw.githubusercontent.com/neighborsbear/maplescouter-boss-rate-correction/main/manifest.json';
const CHECK_ALARM = 'update-check';
const CHECK_INTERVAL_MIN = 30;

function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

async function fetchManifestVersion(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return (await res.json()).version;
}

async function checkForUpdates() {
  const running = chrome.runtime.getManifest().version;

  // 1) 로컬 파일 변경 감지 -> 재로드
  try {
    const onDisk = await fetchManifestVersion(chrome.runtime.getURL('manifest.json'));
    if (onDisk && onDisk !== running) {
      console.log(`[자동 업데이트] ${running} -> ${onDisk} 재로드`);
      chrome.runtime.reload();
      return;
    }
  } catch (e) {
    console.warn('[자동 업데이트] 로컬 manifest 확인 실패:', e);
  }

  // 2) 원격 새 버전 알림
  try {
    const remote = await fetchManifestVersion(REMOTE_MANIFEST_URL);
    const hasNew = compareVersions(remote, running) > 0;
    await chrome.action.setBadgeText({ text: hasNew ? 'NEW' : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
    await chrome.action.setTitle({
      title: hasNew
        ? `환산 보스배율 보정 ${running} (새 버전 ${remote} 있음 - git pull 필요)`
        : `환산 보스배율 보정 ${running}`
    });
  } catch (e) {
    console.warn('[자동 업데이트] 원격 버전 확인 실패:', e);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(CHECK_ALARM, { periodInMinutes: CHECK_INTERVAL_MIN });
  checkForUpdates();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(CHECK_ALARM, { periodInMinutes: CHECK_INTERVAL_MIN });
  checkForUpdates();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === CHECK_ALARM) checkForUpdates();
});
