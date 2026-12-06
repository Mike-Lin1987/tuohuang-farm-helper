'use strict';

chrome.action.onClicked.addListener(async tab => {
  if (!Number.isInteger(tab.id) || !tab.url?.startsWith('https://tuohuang.app/game/')) return;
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
