'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const origin = 'https://tuohuang-fixture.test';
const panel = page => page.locator('#tuohuang-farm-controls');
const preset = page => panel(page).getByRole('button', { name: '一鍵掛網設定', exact: true });
const presetStatus = page => panel(page).locator('#farm-preset-status');
const autoResume = page => panel(page).getByLabel('自動接續本場');
const game = (page, name) => page.locator('#app').getByRole('button', { name, exact: true });
const events = page => page.locator('#events');
const seed = { job: '暗影神偷', mode: 'normal', difficulty: '困難', map: '水世界', saleCeiling: '2',
  runTimingMode: 'time', runTimingMinutes: 33, movement: 'patrol', stationary: false,
  autoResume: false, continueWhenUnfocused: false, plans: { 暗影神偷: { opening: '迴旋斬', skills: ['迴旋斬'] } },
  untouched: '保留' };
const gameSettings = { mini: 'xl', perf: 'auto', dmgn: '20', fxa: '20', stack: false, mates: false,
  shake: false, mfollow: false, bgrun: true, volume: '70' };

async function openContext(browser, viewport = { width: 1100, height: 1200 }) {
  const context = await browser.newContext({ viewport });
  context.setDefaultTimeout(8000);
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    const fixturePath = /^\/(?:tests\/browser-fixture\.(?:html|js)|chrome-extension\/[a-z-]+\.js)$/u;
    return url.origin === origin && fixturePath.test(url.pathname)
      ? route.fulfill({ path: join(__dirname, '..', url.pathname.slice(1)) }) : route.abort();
  });
  await context.addInitScript(preferences => {
    if (!localStorage.getItem('tuohuang-farm-settings')) {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify(preferences));
    }
  }, seed);
  return context;
}

async function open(context, trial, fight = 'opening') {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/tests/browser-fixture.html?preset-trial=${trial}&auto-resume-trial=${fight}`);
  return { page, errors };
}

async function launch(page) {
  await game(page, '出發拓荒').click();
  await game(page, '出發').click();
}

const preferences = page => page.evaluate(() => JSON.parse(localStorage.getItem('tuohuang-farm-settings')));
const readGamePreferences = page => page.evaluate(() => JSON.parse(localStorage.getItem('fixture-preset-settings')));
const waitForText = (locator, text) => locator.filter({ hasText: text }).waitFor();

async function verifyScopedPreset(browser) {
  const context = await openContext(browser);
  try {
    const { page: a, errors: errorsA } = await open(context, 'collapsed');
    const { page: b, errors: errorsB } = await open(context, 'normal');
    const before = await preferences(a);
    await launch(b);
    await b.locator('#modal .ic-card').waitFor();
    await preset(b).waitFor({ state: 'hidden' });
    assert.equal(await autoResume(b).isChecked(), false);

    await a.bringToFront();
    await a.setViewportSize({ width: 390, height: 480 });
    assert.equal(await preset(a).evaluate(button => {
      const { top, bottom } = button.getBoundingClientRect();
      return top >= 0 && bottom <= innerHeight;
    }), true);
    await preset(a).click();
    await waitForText(presetStatus(a), /已套用.*下次.*小地圖/u);
    assert.equal(await a.locator('.u2-scr-settings').count(), 0);
    assert.equal(await game(a, '展開按鈕').isVisible(), true);
    assert.equal(await autoResume(a).isChecked(), true);
    assert.deepEqual(await preferences(a), { ...before, movement: 'stationary-pickup', stationary: true,
      continueWhenUnfocused: true });
    assert.deepEqual(await readGamePreferences(a), gameSettings);
    const applied = (await events(a).textContent()).match(/^設定:[a-z]+=.+$/gmu);
    assert.equal(applied.length, 9);
    assert.doesNotMatch(await events(a).textContent(), /^出發|販售|一鍵賣/mu);

    await preset(a).click();
    await waitForText(presetStatus(a), /已套用.*下次.*小地圖/u);
    assert.deepEqual((await events(a).textContent()).match(/^設定:[a-z]+=.+$/gmu), applied);
    assert.equal(await a.locator('.u2-scr-settings').count(), 0);

    await b.bringToFront();
    await b.waitForTimeout(650);
    assert.equal(await autoResume(b).isChecked(), false);
    assert.doesNotMatch(await events(b).textContent(), /選擇|小地圖:/u);
    await b.reload();
    await b.locator('#modal .ic-card').waitFor();
    await b.waitForTimeout(800);
    assert.equal(await autoResume(b).isChecked(), false);
    assert.doesNotMatch(await events(b).textContent(), /選擇|小地圖:/u);

    await a.bringToFront();
    await a.reload();
    await waitForText(presetStatus(a), /下次.*小地圖/u);
    assert.equal(await autoResume(a).isChecked(), true);
    await a.setViewportSize({ width: 1100, height: 1200 });
    await launch(a);
    await waitForText(events(a), '選擇 迴旋斬');
    await waitForText(presetStatus(a), /小地圖.*已套用/u);
    const bar = a.locator('#hud .ix-minibar');
    const logged = await events(a).textContent();
    assert.match(logged, /選擇 迴旋斬[\s\S]*小地圖:縮小/u);
    assert.equal(logged.match(/^小地圖:縮小$/gmu).length, 3);
    assert.equal(await bar.locator('button[data-mz="-1"]').isDisabled(), true);
    assert.equal(await bar.locator('.pop[hidden]').count(), 1);
    assert.deepEqual(await bar.locator('[data-mk].on').evaluateAll(markers => markers.map(marker => marker.dataset.mk)),
      ['equip', 'potion', 'magnet', 'chest']);
    assert.doesNotMatch(logged, /小地圖:(?:potion|chest|coin)=/u);
    await bar.locator('button[data-mf]').click();
    await bar.locator('[data-mk=magnet]').click();
    await a.waitForTimeout(650);
    assert.equal(await bar.locator('[data-mk=magnet].on').count(), 0);
    await a.keyboard.press('F8');
    await a.reload();
    await bar.waitFor();
    await a.waitForTimeout(650);
    assert.equal(await bar.locator('button[data-mz="-1"]').isEnabled(), true);
    assert.equal(await autoResume(a).isChecked(), true);
    await autoResume(a).uncheck();
    assert.equal((await preferences(a)).autoResume, false);
    assert.deepEqual([...errorsA, ...errorsB], []);
  } finally {
    await context.close();
  }
}

async function verifyIncompleteAndManualDialog(browser) {
  const context = await openContext(browser);
  try {
    const { page, errors } = await open(context, 'missing');
    await game(page, '選單').click();
    await page.locator('.u2-scr-menu button[data-id=set]').click();
    const settings = page.locator('.u2-scr-settings');
    await settings.waitFor();
    await settings.locator('button[data-act=mates]').evaluate(toggle => toggle.after(toggle.cloneNode(true)));
    await preset(page).click();
    await waitForText(presetStatus(page), /未套用.*隊友特效.*畫面震動/u);
    assert.equal(await settings.isVisible(), true);
    assert.deepEqual(await readGamePreferences(page), { ...gameSettings, mates: true, shake: true });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyCancel(browser, reason) {
  const context = await openContext(browser);
  try {
    const { page, errors } = await open(context, 'slow');
    await preset(page).click();
    assert.equal(await panel(page).locator('#start').isDisabled(), true);
    await waitForText(events(page), '設定:等待載入');
    if (reason === 'F8') await page.keyboard.press('F8');
    else await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitForText(presetStatus(page), /已取消/u);
    await page.locator('.u2-scr-settings').waitFor();
    assert.equal(await readGamePreferences(page), null);
    assert.equal((await preferences(page)).movement, 'patrol');
    assert.equal(await autoResume(page).isChecked(), false);
    assert.doesNotMatch(await events(page).textContent(), /^出發|小地圖:/mu);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyMissingMinimap(browser) {
  const context = await openContext(browser);
  try {
    const { page, errors } = await open(context, 'no-map');
    await preset(page).click();
    await waitForText(presetStatus(page), /已套用.*下次.*小地圖/u);
    await launch(page);
    await waitForText(events(page), '選擇 迴旋斬');
    await waitForText(presetStatus(page), /小地圖.*(?:未套用|未完成)/u);
    assert.doesNotMatch(await events(page).textContent(), /小地圖:/u);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyMinimapAfterDelayedOpening(browser) {
  const context = await openContext(browser);
  try {
    const { page, errors } = await open(context, 'late-cards');
    await preset(page).click();
    await waitForText(presetStatus(page), /已套用.*下次.*小地圖/u);
    await launch(page);
    await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
    await waitForText(presetStatus(page), /等待本場戰鬥畫面/u);
    await page.reload();
    await waitForText(presetStatus(page), /等待本場戰鬥畫面/u);
    const opening = page.locator('#modal button.ic-card');
    await opening.waitFor();
    assert.equal(await opening.isDisabled(), true);
    assert.doesNotMatch(await events(page).textContent(), /小地圖:/u);
    await waitForText(events(page), '選擇 迴旋斬');
    await waitForText(presetStatus(page), /小地圖.*已套用/u);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined });
  try {
    await verifyScopedPreset(browser);
    await verifyIncompleteAndManualDialog(browser);
    await verifyCancel(browser, 'F8');
    await verifyCancel(browser, 'hidden');
    await verifyMissingMinimap(browser);
    await verifyMinimapAfterDelayedOpening(browser);
    console.log('Chromium 回放通過，涵蓋指定設定、同源分頁隔離、重載、延遲起手、選卡、小地圖單次、缺項及取消。');
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
