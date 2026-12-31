'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
const controls = page => page.locator('#tuohuang-farm-controls');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const log = page => page.locator('#events');
const zoomEvents = async page => (await log(page).textContent()).match(/^小地圖:(?:縮小|放大)$/gmu) ?? [];
const waitForZoom = (page, zoom, timeout = 5000) => page.waitForFunction(zoom =>
  document.querySelector('#hud .ix-mini')?.style.transform === (zoom === 1 ? '' : `scale(${zoom})`), zoom, { timeout });

async function withPage(browser, check, { options = '', movement = 'stationary-pickup', mode = 'normal' } = {}) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1200 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const map = mode === 'reboot' ? '冒險者修練場3' : '巨大的樹木';
    await page.addInitScript(config => {
      const key = 'tuohuang-farm-settings';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(config));
    }, { job: '暗影神偷', autoResume: false, movement, mode, map, plans: { 暗影神偷: { opening: '迴旋斬' } } });
    await page.goto(`${fixture}?preset-trial=normal&auto-resume-trial=opening&zoom-start=0&zoom-delay=360` +
      `&start-map=${encodeURIComponent(map)}${options}`);
    await check(page);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(await controls(page).locator('#farm-run-status').textContent(), await log(page).textContent());
    throw error;
  } finally {
    await context.close();
  }
}

async function enter(page) {
  const previous = await zoomEvents(page);
  await button(page, '出發拓荒').click();
  await button(page, '出發').click();
  await page.locator('#modal .ic-card').waitFor();
  assert.deepEqual(await zoomEvents(page), previous);
  await button(page, '接續本場').click();
  await log(page).filter({ hasText: '選擇 迴旋斬' }).waitFor();
}

async function verifyNearbyPickup(page) {
  const fixtureControls = page.locator('.fixture-battle-controls');
  const battle = page.locator('#hud .ih');
  const original = Number(await battle.getAttribute('data-player-x'));
  const presses = Number(await fixtureControls.getAttribute('data-direction-presses'));
  const pickups = (await log(page).textContent()).match(/^走到裝備$/gmu)?.length ?? 0;
  await button(page, '模擬附近掉落').click();
  await page.waitForFunction(previous => (document.querySelector('#events').textContent.match(/^走到裝備$/gmu)?.length ?? 0) > previous,
    pickups, { timeout: 5000 });
  await page.waitForFunction(() => !document.querySelector('.fixture-battle-controls').dataset.directions, {}, { timeout: 2500 });
  const distance = Number(await battle.getAttribute('data-player-x')) - original;
  assert.ok(distance >= 0.03 && distance <= 0.06, `站樁角色應走到範圍內的裝備，實際 X 位移 ${distance}`);
  assert.ok(Number(await fixtureControls.getAttribute('data-direction-presses')) > presses, '應送出方向鍵追裝備後再停步');
}

async function verifyRecovery(browser) {
  await withPage(browser, async page => {
    await enter(page);
    await waitForZoom(page, 1.6);
    await page.waitForTimeout(2900);
    assert.deepEqual(await zoomEvents(page), ['小地圖:放大'], '空場可辨識本人時應保留 1.6 倍');
    await verifyNearbyPickup(page);
    await button(page, '移除玩家白點').click();
    await page.waitForTimeout(850);
    assert.deepEqual(await zoomEvents(page), ['小地圖:放大'], '短暫看不到白點時不應放大');
    await waitForZoom(page, 2.4);
    await button(page, '顯示玩家白點').click();
    await verifyNearbyPickup(page);
    await page.waitForTimeout(2900);
    assert.deepEqual(await zoomEvents(page), ['小地圖:放大', '小地圖:放大'], '恢復定位後應保留倍率');
    assert.doesNotMatch(await log(page).textContent(), /前次小地圖倍率尚未更新/u);
  });
}

async function verifyLaunchRecovery(browser) {
  await withPage(browser, async page => {
    await controls(page).getByRole('button', { name: '開始', exact: true }).click();
    await waitForZoom(page, 2.4, 8500);
    assert.match(await log(page).textContent(), /選擇 迴旋斬[\s\S]*小地圖:放大/u);
    await button(page, '顯示玩家白點').click();
    await verifyNearbyPickup(page);
    assert.deepEqual(await zoomEvents(page), ['小地圖:放大', '小地圖:放大']);
  }, { options: '&zoom-hide-on-entry' });
}

async function verifyManualAndNextBattle(browser) {
  await withPage(browser, async page => {
    await enter(page);
    await waitForZoom(page, 1.6);
    await button(page, '小地圖放大').click();
    await waitForZoom(page, 2.4);
    await button(page, '移除玩家白點').click();
    await page.waitForTimeout(2850);
    assert.deepEqual(await zoomEvents(page), ['小地圖:放大', '小地圖:放大']);
    await page.keyboard.press('F8');
    await button(page, '模擬結算').click();
    await button(page, '回到獵人營地').click();
    await button(page, '出發拓荒').waitFor();
    await page.waitForTimeout(700);
    await enter(page);
    await waitForZoom(page, 1.6);
    assert.deepEqual(await zoomEvents(page), ['小地圖:放大', '小地圖:放大', '小地圖:放大']);
  });
}

async function verifyRebootAndCap(browser) {
  await withPage(browser, async page => {
    await enter(page);
    await waitForZoom(page, 1.6);
    await controls(page).locator('#farm-run-status').filter({ hasText: '站樁不拾取' }).waitFor();
    assert.deepEqual(await zoomEvents(page), ['小地圖:放大']);
  }, { mode: 'reboot', movement: 'stationary-no-pickup' });
  await withPage(browser, async page => {
    await enter(page);
    await waitForZoom(page, 1.3);
    await page.waitForTimeout(2350);
    assert.deepEqual(await zoomEvents(page), ['小地圖:放大', '小地圖:放大'], '同倍率、同按鈕狀態逾時就應放棄');
    assert.equal(await controls(page).locator('#stop').isEnabled(), true);
  }, { options: '&zoom-cap=1.3' });
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    args: ['--disable-background-networking'] });
  try {
    const scenarios = { recovery: verifyRecovery, launch: verifyLaunchRecovery, manual: verifyManualAndNextBattle, cap: verifyRebootAndCap };
    const selected = process.argv.slice(2);
    for (const name of selected.length ? selected : Object.keys(scenarios)) await scenarios[name](browser);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
