// GitHub 릴리스에서 새 버전을 확인한다.
// 압축해제 설치 확장은 Chrome이 스스로 갱신하지 못하므로, 새 버전을 알리고 ZIP 다운로드 링크를 보여 준다.
// background.js(importScripts)와 popup.html에서 함께 사용
const UPDATE_REPO = 'neighborsbear/maplescouter-boss-rate-correction';
const UPDATE_RELEASES_PAGE = `https://github.com/${UPDATE_REPO}/releases/latest`;
const UPDATE_INFO_KEY = 'updateInfo';
const UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000;

function compareVersions(a, b) {
  const pa = String(a).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

async function checkForUpdate({ force = false } = {}) {
  const current = chrome.runtime.getManifest().version;
  const saved = (await chrome.storage.local.get(UPDATE_INFO_KEY))[UPDATE_INFO_KEY];
  if (!force && saved && saved.checkedAt && saved.current === current &&
      Date.now() - saved.checkedAt < UPDATE_INTERVAL_MS) {
    return saved;
  }

  const res = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
    cache: 'no-store'
  });
  if (res.status === 404) {
    return saveUpdateInfo({ current, latest: current, available: false, checkedAt: Date.now() });
  }
  if (!res.ok) throw new Error(`업데이트 확인 실패 (HTTP ${res.status})`);

  const release = await res.json();
  const latest = String(release.tag_name || '').replace(/^v/i, '');
  const asset = (release.assets || []).find(a => /\.zip$/i.test(a.name));
  return saveUpdateInfo({
    current,
    latest,
    available: !!latest && compareVersions(latest, current) > 0,
    page: release.html_url || UPDATE_RELEASES_PAGE,
    download: asset ? asset.browser_download_url : '',
    checkedAt: Date.now()
  });
}

async function saveUpdateInfo(info) {
  await chrome.storage.local.set({ [UPDATE_INFO_KEY]: info });
  try {
    await chrome.action.setBadgeText({ text: info.available ? 'NEW' : '' });
    if (info.available) await chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
  } catch (e) {
    // 배지 실패는 무시
  }
  return info;
}

async function getUpdateInfo() {
  return (await chrome.storage.local.get(UPDATE_INFO_KEY))[UPDATE_INFO_KEY] || null;
}
