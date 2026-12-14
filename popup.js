document.getElementById('current').textContent = 'v' + chrome.runtime.getManifest().version;

function showUpdate(info) {
  const banner = document.getElementById('updateBanner');
  banner.hidden = !(info && info.available);
  if (banner.hidden) return;
  document.getElementById('updateVersion').textContent = 'v' + info.latest;
  const download = document.getElementById('updateDownload');
  download.hidden = !info.download;
  if (info.download) download.href = info.download;
  document.getElementById('updatePage').href = info.page || UPDATE_RELEASES_PAGE;
}

getUpdateInfo().then(showUpdate).then(() => checkForUpdate()).then(showUpdate).catch(() => {});

document.getElementById('checkUpdate').addEventListener('click', async (e) => {
  e.preventDefault();
  const link = e.currentTarget;
  link.textContent = '확인 중…';
  try {
    const info = await checkForUpdate({ force: true });
    showUpdate(info);
    link.textContent = info.available ? `새 버전 v${info.latest}` : '최신 버전입니다';
  } catch (err) {
    link.textContent = '확인 실패';
    link.title = err.message;
  }
});
