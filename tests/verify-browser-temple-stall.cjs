'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
const controls = page => page.locator('#tuohuang-farm-controls');
const status = page => controls(page).locator('[role=status]');
const log = page => page.locator('#events').textContent();
const dispatch = (page, detail) => page.locator('#hud .ih').evaluate((hud, action) =>
  hud.dispatchEvent(new CustomEvent('temple-replay', { detail: action })), detail);
const waitForLog = (page, entry, timeout = 12000) => page.waitForFunction(text =>
  document.querySelector('#events').textContent.includes(text), entry, { timeout });
const movement = page => page.locator('#hud .ih').evaluate(hud => ({
  x: Number(hud.dataset.templeX), y: Number(hud.dataset.templeY), presses: Number(hud.dataset.templePresses),
  directions: hud.dataset.templeDirections,
}));
const waitForKeysUp = page => page.waitForFunction(() => document.querySelector('#hud .ih')?.dataset.templeDirections === '');
const checkpoint = page => page.evaluate(() => JSON.parse(sessionStorage.getItem('tuohuang-battle-v1')));
const waitForStall = page => status(page).filter({ hasText: /走位沒有進展|開場走位受阻/u }).waitFor({ timeout: 5000 });

async function replay(browser, verify, { chase = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 1530, height: 1120 }, deviceScaleFactor: 1.25 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(templeChase => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({
        mode: 'normal', map: '時間神殿', difficulty: '煉獄', job: '暗影神偷', movement: 'stationary-pickup',
        runTimingMode: 'time', runTimingMinutes: 420, autoResume: true, continueWhenUnfocused: true, templeChase,
        plans: { 暗影神偷: { opening: '瞬步連擊', secondOpening: '楓幣炸彈', thirdOpening: '神偷流派', fourthOpening: '震盪爆',
          skills: ['楓幣炸彈', '神偷流派', '震盪爆', '千閃流派', '瞬步連擊'], removeSkills: ['落葉斬', '迴旋斬'] } },
      }));
    }, chase);
    const query = new URLSearchParams({ 'temple-trial': 'boss-route', 'temple-stall': '1', 'temple-dpr': '1',
      'start-map': '時間神殿', job: '暗影神偷' });
    await page.goto(`${fixture}?${query}`);
    await controls(page).getByRole('button', { name: '開始', exact: true }).click();
    await waitForLog(page, '時間神殿第一個方向鍵 ArrowUp');
    const initial = await checkpoint(page);
    assert.equal(initial.progress.durationMinutes, 420);
    assert.ok(Math.abs(initial.progress.deadline - Date.now() - 7 * 60 * 60 * 1000) < 15000);
    await verify(page, initial);
    assert.doesNotMatch(await log(page), /失敗/u);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(await status(page).textContent(), await movement(page).catch(() => null), await log(page), errors);
    throw error;
  } finally {
    await context.close();
  }
}

async function assertActive(page, initial) {
  assert.equal(await controls(page).locator('#stop').isEnabled(), true, '時間神殿受阻時仍在執行本場');
  assert.equal(await controls(page).locator('#farm-run-hours').inputValue(), '7');
  assert.match(await controls(page).locator('#farm-remaining-time').textContent(), /剩餘掛網時間/u);
  const current = await checkpoint(page);
  assert.notEqual(current.blocked, true);
  assert.deepEqual(current.progress, initial.progress);
}

async function verifyLateUpgrade(page, initial) {
  await waitForStall(page);
  await waitForKeysUp(page);
  await dispatch(page, 'late-upgrade');
  await assertActive(page, initial);
  await waitForLog(page, '開場受阻升級 千閃流派', 4500);
  await assertActive(page, initial);
  const stopped = await movement(page);
  await page.waitForTimeout(7200);
  const stillBlocked = await movement(page);
  assert.equal(stillBlocked.y, stopped.y);
  assert.ok(stillBlocked.presses > stopped.presses, '持續被擋時仍允許冷卻後試走');
  assert.ok(stillBlocked.presses - stopped.presses <= 4, '持續被擋時只送有限短按');
  await dispatch(page, 'late-upgrade');
  await page.waitForFunction(() => document.querySelector('#events').textContent.split('開場受阻升級 千閃流派').length === 3);
  await assertActive(page, initial);
  await dispatch(page, 'release-stall');
  await waitForLog(page, '轉彎停鍵', 22000);
  console.log('時間神殿開場受阻後依配法選擇 Lv. 3 升級，保留原掛網期限並恢復走到轉彎。');
}

async function verifyNoLocation(page, initial) {
  await dispatch(page, 'release-stall');
  await page.waitForFunction(() => Number(document.querySelector('#hud .ih')?.dataset.templeY) < -480, null, { timeout: 9000 });
  await dispatch(page, 'lose-player');
  await waitForKeysUp(page);
  await page.waitForTimeout(450);
  const before = await movement(page);
  for (const frame of ['lose-player', 'wrong-map', 'ambiguous-player']) {
    await dispatch(page, frame);
    await page.waitForTimeout(3100);
    assert.deepEqual(await movement(page), before, `${frame} 畫面未確認本人或地形時不可送方向鍵`);
    await assertActive(page, initial);
  }
  await dispatch(page, 'restore-map');
  await waitForLog(page, '轉彎停鍵');
  assert.ok((await movement(page)).y < before.y);
  console.log('時間神殿開場缺白點、錯地形或雙白點未送鍵，辨識恢復後沿原走廊走到轉彎。');
}

async function verifyF8(page) {
  await waitForStall(page);
  await page.keyboard.press('F8');
  assert.match(await status(page).textContent(), /已按 F8 停止/u);
  assert.equal((await checkpoint(page)).blocked, true);
  await waitForKeysUp(page);
  const stopped = await movement(page);
  await dispatch(page, 'release-stall');
  await page.waitForTimeout(4800);
  assert.deepEqual(await movement(page), stopped, '按 F8 後跨過原本的試走期限仍無方向鍵');
  await dispatch(page, 'late-upgrade');
  await page.waitForTimeout(1300);
  assert.equal(await page.locator('#modal .ic-title').textContent(), '本局等級提升！Lv. 3');
  assert.doesNotMatch(await log(page), /開場受阻升級/u);
  assert.equal(await controls(page).locator('#stop').isEnabled(), false);
  console.log('退避中按 F8 跨過原試走期限無送鍵，Lv. 3 升級牌保持手動處理。');
}

async function verifyChase(page, initial, chase) {
  await waitForStall(page);
  await dispatch(page, 'first-boss');
  await page.waitForTimeout(3600);
  await assertActive(page, initial);
  await dispatch(page, 'release-stall');
  if (chase) {
    await waitForLog(page, '多多停鍵擊倒', 24000);
    assert.doesNotMatch(await log(page), /轉彎停鍵/u, '已有可信首領時可沿追王路線直接接手');
  } else {
    await waitForLog(page, '轉彎停鍵', 22000);
    const turn = await movement(page);
    await page.waitForTimeout(1500);
    assert.deepEqual(await movement(page), turn, '關閉追王時依開場走位停在轉彎');
  }
  console.log(`開場受阻後出現多多，追王${chase ? '開啟時沿走廊追王' : '關閉時只完成開場定位'}。`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM });
  try {
    const only = process.argv[2];
    if (!only || only === 'late-upgrade') await replay(browser, verifyLateUpgrade);
    if (!only || only === 'location') await replay(browser, verifyNoLocation);
    if (!only || only === 'f8') await replay(browser, verifyF8);
    if (!only || only === 'chase') {
      await replay(browser, (page, initial) => verifyChase(page, initial, true));
      await replay(browser, (page, initial) => verifyChase(page, initial, false), { chase: false });
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
