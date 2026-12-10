const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const manifest = require('../chrome-extension/manifest.json');
const source = fs.readFileSync(require.resolve('../chrome-extension/background.js'), 'utf8');

test('工具列以既有分頁載入助手檔案，僅接受拓荒之地遊戲頁', async () => {
  const injections = [];
  const badges = [];
  let clicked;
  const chrome = {
    runtime: { getManifest: () => manifest, onMessage: { addListener() {} } },
    action: {
      onClicked: { addListener(listener) { clicked = listener; } },
      setBadgeText: async options => badges.push(options.text),
      setTitle: async () => {},
    },
    scripting: { executeScript: async options => injections.push(options) },
  };
  vm.runInNewContext(source, { chrome, console });
  for (const url of ['chrome://extensions', 'https://tuohuang.app/', 'https://tuohuang.app.example/game/']) {
    await clicked({ id: 8, url });
  }
  assert.equal(injections.length, 0);
  await clicked({ id: 8, url: 'https://tuohuang.app/game/?r=1' });
  assert.equal(injections.length, 1);
  assert.equal(injections[0].target.tabId, 8);
  assert.deepEqual(injections[0].files, manifest.content_scripts[0].js);
  assert.deepEqual(badges, ['']);
});

const releaseRepo = 'Mike-Lin1987/tuohuang-farm-helper';
const releaseApi = `https://api.github.com/repos/${releaseRepo}/releases/latest`;
const gameSender = { id: 'test-extension', frameId: 0, tab: { id: 3 }, url: 'https://tuohuang.app/game/' };
const updateRequest = { type: 'check-for-update' };

function stableRelease(tag) {
  const name = `tuohuang-farm-helper-${tag}.zip`;
  return { tag_name: tag, draft: false, prerelease: false, assets: [{
    name, state: 'uploaded', size: 2000, browser_download_url: `https://github.com/${releaseRepo}/releases/download/${tag}/${name}`,
  }] };
}

const response = release => ({ ok: true, status: 200, json: async () => release });

function setupUpdate(fetch, createTab = async () => {}) {
  let listener;
  const downloads = [];
  const chrome = {
    runtime: {
      id: gameSender.id,
      getManifest: () => ({ version: '0.2.20' }),
      onMessage: { addListener: callback => { listener = callback; } },
    },
    action: { onClicked: { addListener() {} } },
    tabs: { create: async ({ url, active }) => { downloads.push({ url, active }); await createTab(); } },
  };
  vm.runInNewContext(source, { chrome, console, fetch, AbortSignal });
  function send(request = updateRequest, sender = gameSender) {
    return new Promise(resolve => {
      let replied = false;
      const result = listener(request, sender, value => {
        replied = true;
        resolve(value);
      });
      if (result !== true && !replied) resolve(undefined);
    });
  }
  return { send, downloads };
}

test('戰鬥紀錄只能取得同一擴充功能遊戲主框架的 Chromium 分頁 ID', async () => {
  const { send } = setupUpdate(async () => assert.fail('分頁識別不應執行網路請求'));
  const request = { type: 'battle-tab-id' };
  assert.equal((await send(request)).tabId, gameSender.tab.id);
  assert.equal((await send(request, { ...gameSender, tab: { id: 9 } })).tabId, 9);
  assert.equal(await send({ ...request, tabId: 9 }), undefined);
  assert.equal(await send(request, { ...gameSender, frameId: 1 }), undefined);
  assert.equal(await send(request, { ...gameSender, id: 'others' }), undefined);
  assert.equal(await send(request, { ...gameSender, url: 'https://tuohuang.app/' }), undefined);
});

test('更新按鈕只查固定公開正式版並啟動新版附件的背景下載', async () => {
  const release = stableRelease('v0.10.0');
  let checked = false;
  const { send, downloads } = setupUpdate(async (url, options) => {
    checked = true;
    assert.equal(url, releaseApi);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.signal.aborted, false);
    return response(release);
  });
  assert.equal(checked, false);
  assert.match((await send()).message, /已請 Chrome 下載 v0\.10\.0/u);
  assert.equal(checked, true);
  assert.deepEqual(downloads, [{ url: release.assets[0].browser_download_url, active: false }]);
});

test('無更新、非正式版本與不符的正式 ZIP 均不啟動下載', async () => {
  const missing = stableRelease('v0.2.21');
  missing.assets = [];
  const unfinished = stableRelease('v0.2.21');
  unfinished.assets[0].state = 'new';
  const foreign = stableRelease('v0.2.21');
  foreign.assets[0].browser_download_url = 'https://evil.example/download.zip';
  for (const [release, message] of [
    [stableRelease('v0.2.20.0'), /已是最新/u],
    [stableRelease('v0.2.19'), /已是最新/u],
    [{ ...stableRelease('v0.2.21'), draft: true }, /版本資訊無法辨識/u],
    [{ ...stableRelease('v0.2.21'), prerelease: true }, /版本資訊無法辨識/u],
    [stableRelease('v0.2.21-beta'), /版本資訊無法辨識/u],
    [stableRelease('v0.2.21\n'), /版本資訊無法辨識/u],
    [missing, /ZIP 下載檔無法核對/u],
    [unfinished, /ZIP 下載檔無法核對/u],
    [foreign, /ZIP 下載檔無法核對/u],
  ]) {
    const { send, downloads } = setupUpdate(async () => response(release));
    assert.match((await send()).message, message);
    assert.equal(downloads.length, 0);
  }
});

test('拒絕其他分頁和任意 URL 並合併檢查期間的重複點擊', async () => {
  let finish;
  let checks = 0;
  const { send, downloads } = setupUpdate(() => {
    checks += 1;
    return new Promise(resolve => { finish = resolve; });
  });
  for (const sender of [{ ...gameSender, id: 'other-extension' }, { ...gameSender, frameId: 1 },
    { ...gameSender, url: 'https://tuohuang.app.evil.example/game/' }, { ...gameSender, tab: {} }]) {
    assert.equal(await send(updateRequest, sender), undefined);
  }
  assert.equal(await send({ ...updateRequest, url: 'https://evil.example' }), undefined);
  assert.equal(checks, 0);
  const first = send();
  assert.match((await send()).message, /正在檢查/u);
  finish(response(stableRelease('v0.2.20.1')));
  assert.match((await first).message, /v0\.2\.20\.1/u);
  assert.equal(checks, 1);
  assert.equal(downloads.length, 1);
});

test('查詢錯誤或超時可再試，限流與下載啟動錯誤皆有回饋', async () => {
  let checks = 0;
  const { send, downloads } = setupUpdate(async () => {
    checks += 1;
    if (checks === 1) throw new Error('timeout');
    if (checks === 2) return { ok: false, status: 429 };
    return response(stableRelease('v0.2.21'));
  }, async () => { throw new Error('download'); });
  assert.match((await send()).message, /無法啟動，請稍後再試/u);
  assert.match((await send()).message, /暫時限制查詢/u);
  assert.match((await send()).message, /無法啟動，請稍後再試/u);
  assert.equal(checks, 3);
  assert.equal(downloads.length, 1);
});
