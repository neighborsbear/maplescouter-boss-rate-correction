// 연무장 랭킹 API에서 직업별 Q3를 자동 계산/캐시
// 실패 시: 저장된 캐시 -> data.js 정적 데이터 순으로 fallback

const RANKING_API_BASE = 'https://api.maplescouter.com/api/ranking/battle';
// maplescouter 프론트엔드가 쓰는 공개 키. 사이트가 바꾸면 자동 수집이 실패하고 fallback으로 동작함
const RANKING_API_KEY = '01ce8bc7-43a0-4122-ae05-e23f07640b9c';
const RANKING_CACHE_KEY = 'rankingCache';
const RANKING_CACHE_VERSION = 1;
const RANKING_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const RANKING_SEASON_COUNT = 2; // 최신 기수 + 직전 기수 (직업이 없으면 직전 기수로 fallback)
const TIER_NUMBERS = [9, 10, 11, 12, 13, 14];

// 우선순위 순서의 시즌 테이블: [{ period, tiers: { "9만": { 직업: q3 } } }]
let seasonTables = buildStaticSeasonTables();
let seasonSource = 'static'; // 'static' | 'cache' | 'live'

function buildStaticSeasonTables() {
  const tables = [];
  const toQ3Only = (data) => {
    const tiers = {};
    for (const [tier, jobs] of Object.entries(data)) {
      tiers[tier] = {};
      for (const [job, v] of Object.entries(jobs)) tiers[tier][job] = v.q3;
    }
    return tiers;
  };
  if (typeof season6Data !== 'undefined') tables.push({ period: 6, tiers: toQ3Only(season6Data) });
  if (typeof season5Data !== 'undefined') tables.push({ period: 5, tiers: toQ3Only(season5Data) });
  return tables;
}

// 엑셀 QUARTILE.INC 와 동일한 선형 보간 3사분위수
function quartile3(values) {
  const v = values.slice().sort((a, b) => a - b);
  const n = v.length;
  if (n === 0) return null;
  const p = (n - 1) * 0.75;
  const lo = Math.floor(p);
  const hi = Math.min(lo + 1, n - 1);
  return v[lo] + (v[hi] - v[lo]) * (p - lo);
}

// 랭킹 API 레코드 배열 -> { "9만": { 직업: q3 } }
function computeTierQ3(records) {
  const tiers = {};
  for (const num of TIER_NUMBERS) {
    const key = 'dps' + num;
    const byClass = {};
    for (const r of records) {
      if (!r || !r.trusted || r.overcycle || r.invalid) continue;
      const val = Number(r[key]);
      if (!r.class || !Number.isFinite(val) || val <= 0) continue;
      (byClass[r.class] = byClass[r.class] || []).push(val);
    }
    const tier = {};
    for (const [cls, vals] of Object.entries(byClass)) {
      tier[cls] = Math.round(quartile3(vals));
    }
    tiers[num + '만'] = tier;
  }
  return tiers;
}

async function fetchRankingJson(url) {
  const res = await fetch(url, { headers: { 'api-key': RANKING_API_KEY } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

async function fetchLiveSeasonTables() {
  const info = await fetchRankingJson(`${RANKING_API_BASE}/seasons`);
  const periods = (info.seasons || [])
    .filter(s => s && s.count > 0)
    .map(s => s.period)
    .sort((a, b) => b - a)
    .slice(0, RANKING_SEASON_COUNT);
  if (periods.length === 0) throw new Error('no seasons with data');

  const tables = [];
  for (const period of periods) {
    const records = await fetchRankingJson(`${RANKING_API_BASE}?season=${period}`);
    if (!Array.isArray(records)) throw new Error(`bad response for season ${period}`);
    tables.push({ period, tiers: computeTierQ3(records) });
  }
  return tables;
}

function readRankingCache() {
  return new Promise((resolve) => {
    if (!isStorageAvailable()) return resolve(null);
    try {
      chrome.storage.local.get([RANKING_CACHE_KEY], (result) => {
        if (chrome.runtime && chrome.runtime.lastError) return resolve(null);
        const c = result && result[RANKING_CACHE_KEY];
        resolve(c && c.version === RANKING_CACHE_VERSION && Array.isArray(c.tables) ? c : null);
      });
    } catch (e) {
      resolve(null);
    }
  });
}

function writeRankingCache(tables) {
  saveState({ [RANKING_CACHE_KEY]: { version: RANKING_CACHE_VERSION, fetchedAt: Date.now(), tables } });
}

// 캐시 적용 후, 만료됐으면 API로 갱신. onUpdate는 테이블이 바뀔 때마다 호출
async function loadSeasonTables(onUpdate) {
  const cache = await readRankingCache();
  if (cache) {
    seasonTables = cache.tables;
    seasonSource = 'cache';
    onUpdate && onUpdate();
    if (Date.now() - cache.fetchedAt < RANKING_CACHE_TTL_MS) return;
  }
  try {
    const tables = await fetchLiveSeasonTables();
    seasonTables = tables;
    seasonSource = 'live';
    writeRankingCache(tables);
    onUpdate && onUpdate();
  } catch (e) {
    console.warn('[환산 보스배율 보정] 랭킹 데이터 갱신 실패, 기존 데이터 사용:', e);
  }
}

// 기준 라벨: "연무장 6기 · 2026년 11월 18일 기준" / 종료일 미등록 시 "연무장 7기 기준"
function getSeasonLabel() {
  const primary = seasonTables[0];
  if (!primary) return '';
  const end = typeof seasonEndDates !== 'undefined' ? seasonEndDates[primary.period] : null;
  if (end) {
    const [y, m, d] = end.split('-').map(Number);
    return `연무장 ${primary.period}기 · ${y}년 ${m}월 ${d}일 기준`;
  }
  return `연무장 ${primary.period}기 기준`;
}
