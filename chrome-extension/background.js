'use strict';

const releaseRepo = 'Mike-Lin1987/tuohuang-farm-helper';
const latestReleaseUrl = `https://api.github.com/repos/${releaseRepo}/releases/latest`;
const gamePage = /^https:\/\/tuohuang\.app\/game\//u;
let updateInProgress = false;

chrome.action.onClicked.addListener(async tab => {
  if (!Number.isInteger(tab.id) || !gamePage.test(tab.url)) return;
  const tabId = tab.id;
  try {
    const { js: files } = chrome.runtime.getManifest().content_scripts[0];
    await chrome.scripting.executeScript({ target: { tabId }, files });
    await chrome.action.setBadgeText({ tabId, text: '' });
    await chrome.action.setTitle({ tabId, title: '載入拓荒之地刷圖助手' });
  } catch (error) {
    console.warn('刷圖助手載入失敗。', error);
    try {
      await chrome.action.setBadgeText({ tabId, text: '!' });
      await chrome.action.setTitle({ tabId, title: '載入失敗，請在拓荒之地遊戲分頁再點一次' });
    } catch {
      // 分頁可能已關閉。
    }
  }
});

function releaseVersion(value) {
  if (typeof value !== 'string' || value.trim() !== value ||
      !/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2,3}$/u.test(value)) return null;
  const parts = value.split('.').map(Number);
  if (parts.some(value => value > 65535)) return null;
  if (parts.length === 3) parts.push(0);
  return parts;
}

async function checkForUpdate() {
  const current = chrome.runtime.getManifest().version;
  const response = await fetch(latestReleaseUrl, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 404) return '目前查不到正式發布的更新。';
  if (response.status === 403 || response.status === 429) return 'GitHub 暫時限制查詢，請稍後再試。';
  if (!response.ok) return '暫時無法查詢更新，請稍後再試。';

  const release = await response.json();
  const tag = release?.tag_name;
  const latest = typeof tag === 'string' && tag.startsWith('v') ? releaseVersion(tag.slice(1)) : null;
  const installed = releaseVersion(current);
  if (!latest || !installed || release.draft !== false || release.prerelease !== false) {
    return 'GitHub 的正式版本資訊無法辨識，請稍後再試。';
  }
  const difference = latest.map((value, i) => value - installed[i]).find(value => value !== 0) ?? 0;
  if (difference <= 0) return `本機 v${current} 已是最新版本或比正式版更新。`;

  const filename = `tuohuang-farm-helper-${tag}.zip`;
  const url = `https://github.com/${releaseRepo}/releases/download/${tag}/${filename}`;
  const assets = Array.isArray(release.assets) ? release.assets.filter(asset => asset?.name === filename) : [];
  if (assets.length !== 1 || assets[0].state !== 'uploaded' || !Number.isSafeInteger(assets[0].size) ||
      assets[0].size <= 0 || assets[0].browser_download_url !== url) {
    return `${tag} 的正式 ZIP 下載檔無法核對，請稍後再試。`;
  }

  await chrome.tabs.create({ url, active: false });
  return `已請 Chrome 下載 ${tag}，請在下載記錄確認進度。`;
}

chrome.runtime.onMessage.addListener((request, sender, reply) => {
  if (!request || Object.keys(request).length !== 1 ||
      sender.id !== chrome.runtime.id || sender.frameId !== 0 ||
      !Number.isInteger(sender.tab?.id) || !gamePage.test(sender.url)) return;
  if (request.type === 'battle-tab-id') {
    reply({ tabId: sender.tab.id });
    return;
  }
  if (request.type !== 'check-for-update') return;
  if (updateInProgress) {
    reply({ message: '正在檢查更新，請稍候。' });
    return;
  }
  updateInProgress = true;
  checkForUpdate().catch(() => '更新查詢或下載無法啟動，請稍後再試。').then(message => {
    updateInProgress = false;
    reply({ message });
  });
  return true;
});
