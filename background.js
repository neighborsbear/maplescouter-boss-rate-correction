// 새 버전 알림: 시작 시와 6시간마다 GitHub 최신 릴리스를 확인해 아이콘에 NEW 배지를 띄운다.
importScripts('update-check.js');

const runUpdateCheck = (force) => checkForUpdate({ force }).catch(() => {});

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('update-check', { periodInMinutes: 360 });
  runUpdateCheck(true);
});

chrome.runtime.onStartup.addListener(() => {
  runUpdateCheck(false);
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'update-check') runUpdateCheck(true);
});
