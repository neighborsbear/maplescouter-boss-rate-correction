let isON = false; // 기본 상태는 OFF
let is95ON = false; // 95 -> 100 후보정 토글 상태 (기본 OFF)
let syncInterval = null; // 실시간 모니터링 타이머

function isStorageAvailable() {
  try {
    return typeof chrome !== 'undefined' &&
      Boolean(chrome.runtime && chrome.runtime.id) &&
      Boolean(chrome.storage && chrome.storage.local);
  } catch (e) {
    return false;
  }
}

function loadSavedStates(callback) {
  if (!isStorageAvailable()) {
    callback({ scouterON: false, scouter95ON: false });
    return;
  }
  try {
    chrome.storage.local.get(['scouterON', 'scouter95ON'], (result) => {
      if (chrome.runtime && chrome.runtime.lastError) {
        callback({ scouterON: false, scouter95ON: false });
        return;
      }
      const savedON = Boolean(result && result.scouterON);
      const saved95 = savedON ? Boolean(result && result.scouter95ON) : false;
      callback({ scouterON: savedON, scouter95ON: saved95 });
    });
  } catch (e) {
    callback({ scouterON: false, scouter95ON: false });
  }
}

function saveState(obj) {
  if (!isStorageAvailable()) return;
  try {
    chrome.storage.local.set(obj, () => {
      if (chrome.runtime && chrome.runtime.lastError) {
        // 컨텍스트 무효화 등 일시 오류 무시
      }
    });
  } catch (e) {
    // 확장 프로그램 재로드 후 이전 탭에서 실행될 때 발생하는 예외 방지
  }
}

// 현재 페이지가 maplescouter.com/ko/result 인지 확인하는 함수
function isTargetPage() {
  return window.location.href.includes('maplescouter.com/ko/result');
}

// 1. UI 스위치 버튼 및 기준일자 텍스트 생성 (우측 상단)
function createToggleButton() {
  if (!isTargetPage()) {
    removeToggleButton();
    return;
  }
  if (document.getElementById('scouter-toggle-container')) return;

  const container = document.createElement('div');
  container.id = 'scouter-toggle-container';

  Object.assign(container.style, {
    position: 'fixed',
    top: '20px',
    right: '20px',
    zIndex: '999999',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: '4px'
  });

  const row = document.createElement('div');
  Object.assign(row.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  });

  const btn95 = document.createElement('button');
  btn95.id = 'scouter-95-btn';
  btn95.type = 'button';
  btn95.title = '95% 기준 100% 퍼센트 후보정 (체급 보정 ON일 때만 조작 가능)';
  btn95.innerText = '95';
  update95ButtonUI(btn95);

  const btn = document.createElement('button');
  btn.id = 'scouter-toggle-btn';
  btn.type = 'button';
  updateButtonUI(btn);

  loadSavedStates(({ scouterON, scouter95ON }) => {
    isON = scouterON;
    is95ON = isON ? scouter95ON : false;
    updateButtonUI(btn);
    update95ButtonUI(btn95);
    if (isON) {
      modifyBossCards();
      if (syncInterval) clearInterval(syncInterval);
      syncInterval = setInterval(modifyBossCards, 200);
    }
  });

  btn95.addEventListener('click', () => {
    if (!isON) return;

    is95ON = !is95ON;
    saveState({ scouter95ON: is95ON });
    update95ButtonUI(btn95);
    modifyBossCards();
  });

  btn.addEventListener('click', () => {
    isON = !isON;

    if (isON) {
      is95ON = true;
      saveState({ scouterON: true, scouter95ON: true });
      updateButtonUI(btn);
      update95ButtonUI(btn95);
      modifyBossCards();
      if (syncInterval) clearInterval(syncInterval);
      syncInterval = setInterval(modifyBossCards, 200);
    } else {
      is95ON = false;
      saveState({ scouterON: false, scouter95ON: false });
      updateButtonUI(btn);
      update95ButtonUI(btn95);
      if (syncInterval) {
        clearInterval(syncInterval);
        syncInterval = null;
      }
      restoreBossCards();
    }
  });

  const dateLabel = document.createElement('span');
  dateLabel.id = 'scouter-date-label';
  dateLabel.innerText = getSeasonLabel();
  Object.assign(dateLabel.style, {
    fontSize: '11px',
    color: '#9ca3af',
    fontWeight: '500',
    marginRight: '4px',
    textShadow: '0 1px 2px rgba(0,0,0,0.5)'
  });

  // 새 버전 알림 링크 (background.js 가 GitHub 릴리스 확인 후 storage 의 updateInfo 에 기록)
  const updateLink = document.createElement('a');
  updateLink.id = 'scouter-update-link';
  updateLink.target = '_blank';
  updateLink.rel = 'noopener noreferrer';
  Object.assign(updateLink.style, {
    display: 'none',
    fontSize: '11px',
    color: '#fbbf24',
    fontWeight: '600',
    marginRight: '4px',
    textDecoration: 'underline',
    textShadow: '0 1px 2px rgba(0,0,0,0.5)'
  });

  row.appendChild(btn95);
  row.appendChild(btn);
  container.appendChild(row);
  container.appendChild(dateLabel);
  container.appendChild(updateLink);
  document.body.appendChild(container);
  syncUpdateNotice();
}

function syncUpdateNotice() {
  if (!isStorageAvailable()) return;
  try {
    chrome.storage.local.get(['updateInfo'], (result) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const link = document.getElementById('scouter-update-link');
      if (!link) return;
      const info = result && result.updateInfo;
      if (info && info.available) {
        link.href = info.page || 'https://github.com/neighborsbear/maplescouter-boss-rate-correction/releases/latest';
        link.innerText = `새 버전 v${info.latest} 업데이트 ↗`;
        link.title = 'ZIP을 받아 기존 확장 폴더에 덮어쓴 뒤 chrome://extensions 에서 새로고침';
        link.style.display = '';
      } else {
        link.style.display = 'none';
      }
    });
  } catch (e) {
    // 확장 재로드 후 무효 컨텍스트 예외 무시
  }
}

if (isStorageAvailable()) {
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.updateInfo) syncUpdateNotice();
    });
  } catch (e) {
    // 무시
  }
}

// 95 원형 버튼 UI 스타일 업데이트 함수
function update95ButtonUI(btn95) {
  if (!btn95) return;
  const active = isON && is95ON;
  Object.assign(btn95.style, {
    width: '32px',
    height: '32px',
    borderRadius: '9999px',
    border: 'none',
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: '12px',
    cursor: isON ? 'pointer' : 'not-allowed',
    opacity: isON ? '1' : '0.5',
    backgroundColor: active ? '#0ea5e9' : '#6b7280',
    boxShadow: active
      ? '0 0 0 2px rgba(186, 230, 253, 0.7), 0 4px 10px rgba(0,0,0,0.25)'
      : '0 4px 10px rgba(0,0,0,0.25)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '0',
    transition: 'all 0.2s ease'
  });
}

// 버튼 UI 스타일 업데이트 함수
function updateButtonUI(btn) {
  if (!btn) return;
  if (isON) {
    btn.innerText = '체급 보정: ON';
    btn.style.backgroundColor = '#2563eb';
  } else {
    btn.innerText = '체급 보정: OFF';
    btn.style.backgroundColor = '#6b7280';
  }
  Object.assign(btn.style, {
    padding: '10px 16px',
    borderRadius: '20px',
    border: 'none',
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: '14px',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
    transition: 'all 0.2s ease'
  });
}

// 타겟 페이지가 아닐 때 버튼 제거 및 기능 OFF 처리
function removeToggleButton() {
  const container = document.getElementById('scouter-toggle-container');
  if (container) {
    container.remove();
  }
  if (isON || is95ON) {
    isON = false;
    is95ON = false;
    saveState({ scouterON: false, scouter95ON: false });
    if (syncInterval) {
      clearInterval(syncInterval);
      syncInterval = null;
    }
    restoreBossCards();
  }
}

// 2. 직업 파싱 함수
function checkAndGetJob() {
  const h4Element = document.querySelector('#content-container h4.text-base');
  if (!h4Element) return null;

  const fullText = h4Element.innerText.trim();
  const parts = fullText.split('/');
  if (parts.length < 2) return null;

  return parts[1].trim();
}

// 3. 시즌별(최신 기수 우선 -> 직전 기수 fallback) Q3 조회 및 선형 보간 함수
// seasonTables 는 ranking.js 에서 관리
function getJobQ3AtTier(tierName, jobName) {
  for (const table of seasonTables) {
    const tier = table.tiers[tierName];
    if (tier && tier[jobName]) return tier[jobName];
  }
  return null;
}

function getInterpolatedQ3(jobName, statVal) {
  const tierEntries = [
    { stat: 90000, name: "9만" },
    { stat: 100000, name: "10만" },
    { stat: 110000, name: "11만" },
    { stat: 120000, name: "12만" },
    { stat: 130000, name: "13만" },
    { stat: 140000, name: "14만" }
  ];

  if (statVal <= tierEntries[0].stat) {
    return getJobQ3AtTier("9만", jobName);
  }
  if (statVal >= tierEntries[tierEntries.length - 1].stat) {
    return getJobQ3AtTier("14만", jobName);
  }

  for (let i = 0; i < tierEntries.length - 1; i++) {
    const lower = tierEntries[i];
    const upper = tierEntries[i + 1];

    if (statVal >= lower.stat && statVal < upper.stat) {
      const t = (statVal - lower.stat) / (upper.stat - lower.stat);
      const valLower = getJobQ3AtTier(lower.name, jobName);
      const valUpper = getJobQ3AtTier(upper.name, jobName);
      if (valLower == null || valUpper == null) return valLower ?? valUpper;
      return valLower * (1 - t) + valUpper * t;
    }
  }

  return null;
}

// 4. 상태 및 스타일 판별 함수
function getStatusAndStyle(percent, maxParty, isPartyBoss) {
  if (isPartyBoss) {
    if (percent < 90) {
      return { text: "불가능", bg: "var(--surface-gray-surface-3)", color: "var(--text-gray-high)" };
    }
    if (percent >= 90 && percent < 110) {
      return { text: "파티 최소컷", bg: "var(--surface-purple-purple-accent-1)", color: "var(--text-purple-high)" };
    }
    return { text: "파티격 가능", bg: "var(--surface-blue-blue-accent-1)", color: "var(--text-blue-high)" };
  }

  if (percent >= 90) {
    if (percent < 110) {
      return { text: "솔플 최소컷", bg: "var(--surface-primary-primary-accent-1)", color: "var(--text-primary-high)" };
    }
    if (percent <= 150) {
      return { text: "솔플 가능", bg: "var(--surface-primary-primary-accent-1)", color: "var(--text-primary-high)" };
    }
    if (percent <= 200) {
      return { text: "솔플 가능", bg: "var(--surface-green-green-accent-1)", color: "var(--text-green-high)" };
    }
    if (percent <= 250) {
      return { text: "솔플 여유컷", bg: "var(--surface-green-green-accent-1)", color: "var(--text-green-high)" };
    }
    return { text: "솔플 여유컷", bg: "var(--surface-red-red-accent-1)", color: "var(--text-red-high)" };
  }

  if (maxParty > 1) {
    const partyTotalPercent = percent * maxParty;
    if (partyTotalPercent < 90) {
      return { text: "불가능", bg: "var(--surface-gray-surface-3)", color: "var(--text-gray-high)" };
    }
    if (maxParty === 6 && partyTotalPercent >= 90 && partyTotalPercent < 150) {
      return { text: "파티 최소컷", bg: "var(--surface-purple-purple-accent-1)", color: "var(--text-purple-high)" };
    }
    if (partyTotalPercent >= 90 && partyTotalPercent < 110) {
      return { text: "파티 최소컷", bg: "var(--surface-purple-purple-accent-1)", color: "var(--text-purple-high)" };
    }
    return { text: "파티격 가능", bg: "var(--surface-blue-blue-accent-1)", color: "var(--text-blue-high)" };
  }

  return { text: "불가능", bg: "var(--surface-gray-surface-3)", color: "var(--text-gray-high)" };
}

// 카드 상단 좌측 뱃지 스택에 '보정' 뱃지(맨 위) 및 95 활성화 시 '95' 뱃지(보정 아래) 동기화
function syncCorrectionBadges(card) {
  const badgeStack = card.querySelector('.pointer-events-auto.flex.flex-col.items-start');
  if (!badgeStack) return;

  let editBadge = badgeStack.querySelector('.edit');
  if (!editBadge) {
    editBadge = document.createElement('div');
    editBadge.className = 'edit flex items-center justify-center rounded-full border border-white font-semibold text-white w-4 h-4 text-[8px] bg-red-500';
    editBadge.textContent = '보정';
    badgeStack.prepend(editBadge);
  }

  const existing95 = badgeStack.querySelector('.edit-95');
  if (is95ON) {
    if (!existing95) {
      const badge95 = document.createElement('div');
      badge95.className = 'edit-95 flex items-center justify-center rounded-full border border-white font-semibold text-white w-4 h-4 text-[9px] bg-red-500';
      badge95.textContent = '95';
      editBadge.insertAdjacentElement('afterend', badge95);
    } else if (existing95.previousElementSibling !== editBadge) {
      editBadge.insertAdjacentElement('afterend', existing95);
    }
  } else if (existing95) {
    existing95.remove();
  }
}

// 5. ON: 수치 변화 실시간 감지 및 오버레이 갱신
function modifyBossCards() {
  if (!isON || !isTargetPage()) return;

  const jobName = checkAndGetJob();
  if (!jobName) return;

  const bossContainer = document.querySelector('#content-container div.relative > div.flex.flex-wrap.gap-1');
  if (!bossContainer) return;

  const bossCards = bossContainer.children;

  for (const card of bossCards) {
    const infoArea = card.querySelector('div.relative.z-10');
    if (!infoArea) continue;

    const originals = Array.from(infoArea.children).filter(
      el => !el.classList.contains('scouter-status-overlay') && !el.classList.contains('scouter-percent-overlay')
    );

    const statusDiv = originals[0];
    const statDiv = originals[1];
    const percentDiv = originals[2];

    if (!statDiv || !percentDiv || !statusDiv) continue;

    const statText = statDiv.textContent.trim();
    const statVal = parseInt(statText.replace(/,/g, ''), 10);
    if (isNaN(statVal)) continue;

    if (!percentDiv.dataset.rawPercent || percentDiv.dataset.lastStat !== statText) {
      percentDiv.dataset.rawPercent = percentDiv.textContent.trim();
      statusDiv.dataset.rawStatus = statusDiv.textContent.trim();
      percentDiv.dataset.lastStat = statText;
    }

    const currentRawPercent = percentDiv.dataset.rawPercent;
    const currentRawStatus = statusDiv.dataset.rawStatus;

    const isPartyBoss = currentRawPercent.includes('[파티]');
    const match = currentRawPercent.match(/([\d.]+)%/);
    if (!match) continue;
    const originalPercent = parseFloat(match[1]);

    const imgElement = card.querySelector('img[alt="boss"]');
    let maxParty = 6;
    if (imgElement) {
      const src = imgElement.getAttribute('src');
      const filename = src.split('/').pop().replace('.png', '');
      if (typeof bossData !== 'undefined' && bossData[filename]) {
        maxParty = bossData[filename].maxParty;
      }
    }

    const strikerQ3 = getInterpolatedQ3("스트라이커", statVal);
    const myJobQ3 = getInterpolatedQ3(jobName, statVal);
    if (!strikerQ3 || !myJobQ3) continue;

    const correctionFactor = myJobQ3 / strikerQ3;
    const newPercent = originalPercent * correctionFactor;

    let res;
    if (currentRawStatus === "입장 불가능") {
      res = {
        text: "입장 불가능",
        bg: "var(--surface-gray-surface-3)",
        color: "var(--text-gray-high)"
      };
    } else {
      res = getStatusAndStyle(newPercent, maxParty, isPartyBoss);
    }

    // 상태 판별 후, 95 버튼이 켜져 있을 때만 표시용 퍼센트에 95% -> 100% 후보정 적용
    const displayPercent = is95ON ? newPercent * (100 / 95) : newPercent;

    let formattedNumberStr = "";
    if (isPartyBoss) {
      formattedNumberStr = Math.floor(displayPercent) + '%';
    } else if (displayPercent < 100) {
      formattedNumberStr = (Math.floor(displayPercent * 100) / 100).toFixed(2) + '%';
    } else if (displayPercent < 1000) {
      formattedNumberStr = (Math.floor(displayPercent * 10) / 10).toFixed(1) + '%';
    } else {
      formattedNumberStr = Math.floor(displayPercent) + '%';
    }

    let finalPercentText = isPartyBoss ? currentRawPercent.replace(/[\d.]+%/, formattedNumberStr) : formattedNumberStr;

    statusDiv.style.display = 'none';
    percentDiv.style.display = 'none';

    // 1. 상태 오버레이 처리
    let statusOverlay = infoArea.querySelector('.scouter-status-overlay');
    if (!statusOverlay) {
      statusOverlay = document.createElement('div');
      infoArea.insertBefore(statusOverlay, statusDiv);
    }
    statusOverlay.className = statusDiv.className.replace(/hidden/g, '') + ' scouter-status-overlay';
    statusOverlay.innerText = res.text;
    statusOverlay.style.backgroundColor = res.bg;
    statusOverlay.style.color = res.color;
    statusOverlay.style.display = '';

    // 2. 퍼센트 오버레이 처리
    let percentOverlay = infoArea.querySelector('.scouter-percent-overlay');
    if (!percentOverlay) {
      percentOverlay = document.createElement('div');
      infoArea.appendChild(percentOverlay);
    }
    percentOverlay.className = percentDiv.className.replace(/hidden/g, '') + ' scouter-percent-overlay';
    percentOverlay.innerText = finalPercentText;
    percentOverlay.style.color = window.getComputedStyle(percentDiv).color || res.color;
    percentOverlay.style.display = '';

    // 3. '보정' / '95' 뱃지 동기화
    syncCorrectionBadges(card);
  }
}

// 6. OFF: 오버레이/뱃지 삭제 및 원본 display 복원
function restoreBossCards() {
  const bossContainer = document.querySelector('#content-container div.relative > div.flex.flex-wrap.gap-1');
  if (!bossContainer) return;

  const bossCards = bossContainer.children;

  for (const card of bossCards) {
    card.querySelectorAll('.edit, .edit-95').forEach(el => el.remove());

    const infoArea = card.querySelector('div.relative.z-10');
    if (!infoArea) continue;

    const originals = Array.from(infoArea.children).filter(
      el => !el.classList.contains('scouter-status-overlay') && !el.classList.contains('scouter-percent-overlay')
    );

    const statusDiv = originals[0];
    const percentDiv = originals[2];

    if (statusDiv) {
      statusDiv.style.display = '';
      delete statusDiv.dataset.rawStatus;
    }
    if (percentDiv) {
      percentDiv.style.display = '';
      delete percentDiv.dataset.rawPercent;
      delete percentDiv.dataset.lastStat;
    }

    const statusOverlay = infoArea.querySelector('.scouter-status-overlay');
    if (statusOverlay) statusOverlay.remove();

    const percentOverlay = infoArea.querySelector('.scouter-percent-overlay');
    if (percentOverlay) percentOverlay.remove();
  }
}

// ----------------------------------------------------
// 초기 실행부 (페이지 이동 및 DOM 변화 감지)
// ----------------------------------------------------
let lastUrl = location.href;
new MutationObserver(() => {
  const currentUrl = location.href;
  if (currentUrl !== lastUrl) {
    lastUrl = currentUrl;
    if (!isTargetPage()) {
      removeToggleButton();
    }
  }
  createToggleButton();
}).observe(document.body, {
  childList: true,
  subtree: true
});

// 최초 로드 시 실행
createToggleButton();

// 연무장 랭킹 데이터 로드 (캐시 -> API 갱신). 갱신되면 라벨/카드 다시 계산
loadSeasonTables(() => {
  const label = document.getElementById('scouter-date-label');
  if (label) label.innerText = getSeasonLabel();
  modifyBossCards();
});