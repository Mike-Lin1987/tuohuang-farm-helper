const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const manifest = require('../chrome-extension/manifest.json');

test('工具列以既有分頁載入助手檔案，僅接受拓荒之地遊戲頁', async () => {
  const injections = [];
  const badges = [];
  let clicked;
  const chrome = {
    runtime: { getManifest: () => manifest },
    action: {
      onClicked: { addListener(listener) { clicked = listener; } },
      setBadgeText: async options => badges.push(options.text),
      setTitle: async () => {},
    },
    scripting: { executeScript: async options => injections.push(options) },
  };
  const source = fs.readFileSync(require.resolve('../chrome-extension/background.js'), 'utf8');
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
