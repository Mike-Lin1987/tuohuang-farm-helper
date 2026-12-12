'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'zakum-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const events = page => page.locator('#events').textContent();
const storageKey = 'tuohuang-farm-settings';
const checkpointKey = 'tuohuang-battle-v1';

async function verifyManualBoundary(browser, scenario, { mode = 'normal', progress } = {}) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const prefs = { mode, job: '暗影神偷', map: '水世界', difficulty: '困難', saleCeiling: 'blue',
    plans: { 暗影神偷: { opening: '輪斬流派' } }, autoResume: !progress };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(({ key, settings }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(settings));
    }, { key: storageKey, settings: prefs });
    await page.goto(fixture + '?case=' + scenario);
    if (progress) {
      await page.evaluate(({ key, prefKey, stored }) => {
        localStorage.setItem(prefKey, JSON.stringify({ ...JSON.parse(localStorage.getItem(prefKey)), autoResume: true }));
        sessionStorage.setItem(key, JSON.stringify({
          tab: 'fixture', path: location.pathname, blocked: false, progress: stored,
        }));
      }, { key: checkpointKey, prefKey: storageKey, stored: progress });
      await page.reload();
    }
    try {
      await status(page).filter({ hasText: '回到獵人營地重新開始' }).waitFor({ timeout: 2200 });
    } catch (cause) {
      throw new Error(`${scenario} 未阻擋接手：${await status(page).textContent()}\n${await events(page)}`, { cause });
    }
    await panel(page).locator('#start').click();
    assert.match(await status(page).textContent(), /回到獵人營地重新開始/u);
    assert.equal(await events(page), '');
    assert.deepEqual(await panel(page).locator('#farm-mode option').evaluateAll(options => options.map(option => option.value)), ['normal', 'reboot']);
    assert.ok(!(await panel(page).locator('#farm-map').textContent()).includes('炎魔'));
    assert.equal(await panel(page).locator('#farm-map').inputValue(), prefs.map);
    assert.equal(await panel(page).locator('#farm-opening').inputValue(), prefs.plans.暗影神偷.opening);
    if (mode === 'zakum') {
      await page.reload();
      await status(page).filter({ hasText: '回到獵人營地重新開始' }).waitFor({ timeout: 2200 });
      assert.equal(await events(page), '');
      await page.evaluate(() => globalThis.returnToFixtureCamp());
      await panel(page).locator('#start').click();
      await page.locator('#events').filter({ hasText: '出發拓荒' }).waitFor({ timeout: 2200 });
      assert.equal(await events(page), '出發拓荒\n');
    }
    assert.deepEqual(errors, []);
    console.log(`停止自動接手 ${scenario}／${mode}`);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined, args: ['--disable-background-networking'] });
  try {
    const progress = { config: { job: '暗影神偷', map: { name: '水世界' } },
      battleMap: '水世界', limit: 1, done: 0, sold: 0, ringsLocked: 0 };
    await verifyManualBoundary(browser, 'checkpoint', { progress: {
      ...progress, config: { ...progress.config, zakum: true, map: { name: '殘暴炎魔' } }, battleMap: '殘暴炎魔',
    } });
    await verifyManualBoundary(browser, 'checkpoint', { progress: { ...progress, battleMap: '未知地圖' } });
    await verifyManualBoundary(browser, 'battle', { mode: 'zakum' });
    for (const scenario of ['raid', 'party', 'reward', 'result', 'room']) await verifyManualBoundary(browser, scenario);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
