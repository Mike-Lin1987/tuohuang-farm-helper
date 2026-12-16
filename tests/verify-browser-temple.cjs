'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
const bosses = ['多多', '利里諾斯', '萊伊卡'];
const modes = ['patrol', 'stationary-pickup', 'stationary-no-pickup'];
const panel = page => page.locator('#tuohuang-farm-controls');
const events = page => page.locator('#events').textContent();
const state = page => page.locator('#hud .ih').evaluate(hud => {
  const { templeX, templeY, templeDirections, templePresses } = hud.dataset;
  return { x: Number(templeX), y: Number(templeY), directions: templeDirections, presses: Number(templePresses) };
});
const dispatch = (page, action) => page.locator('#hud .ih').evaluate((hud, detail) =>
  hud.dispatchEvent(new CustomEvent('temple-replay', { detail })), action);
const movedAfter = (page, presses) => page.waitForFunction(count =>
  Number(document.querySelector('#hud .ih')?.dataset.templePresses) > count, presses, { timeout: 5500 });

async function waitForEvent(page, event, timeout = 12000) {
  try {
    await page.waitForFunction(line => document.getElementById('events').textContent.includes(line), event, { timeout });
  } catch (error) {
    const status = await panel(page).locator('[role=status]').textContent();
    const where = await state(page).catch(() => null);
    throw new Error(`未觀察到「${event}」\n${status}\n${JSON.stringify(where)}\n${await events(page)}`, { cause: error });
  }
}

async function replay(browser, movement, trial, verify) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    const autoResume = trial === 'boss-auto';
    await context.addInitScript(({ mode, automatic }) => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ map: automatic ? '巨大的樹木' : '時間神殿', job: '暗影神偷',
        movement: mode, autoResume: automatic, checkCommission: false, plans: { 暗影神偷: { opening: '迴旋斬', skills: ['迴旋斬'] } } }));
    }, { mode: movement, automatic: autoResume });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const query = new URLSearchParams({ 'temple-trial': trial, 'start-map': '時間神殿', job: '暗影神偷' });
    if (movement === 'stationary-no-pickup') query.set('no-pickup', '1');
    if (movement === 'stationary-pickup') query.set('temple-dpr', '1');
    if (trial === 'boss-resume') query.set('temple-zoom', '1');
    await page.goto(`${fixture}?${query}`);
    if (!autoResume) await panel(page).getByRole('button', { name: trial === 'boss-route' ? '開始' : '接續本場', exact: true }).click();
    await verify(page);
    assert.doesNotMatch(await events(page), /失敗/u);
    assert.deepEqual(errors, []);
    console.log(`時間神殿 ${movement} ${trial}\n${await events(page)}`);
  } finally {
    await context.close();
  }
}

async function verifyRoute(page) {
  await waitForEvent(page, '轉彎停鍵', 10000);
  for (const boss of bosses) await waitForEvent(page, `${boss}倒下後原地等待`, 14000);
  await waitForEvent(page, '完成第 1 場');
  const log = await events(page);
  assert.match(log, /起手已取得，選卡已關閉\n時間神殿第一個方向鍵 ArrowUp\n轉彎停鍵/u);
  assert.deepEqual([...log.matchAll(/^(.+)停鍵擊倒 \(-?\d+,-?\d+\)$/gmu)].map(match => match[1]), bosses);
  const third = /萊伊卡停鍵擊倒 (\(-?\d+,-?\d+\))/u.exec(log)?.[1];
  assert.ok(log.includes(`最終萊伊卡出現\n末段原地停鍵 ${third}，新增 0 鍵`));
}

async function verifyResume(page) {
  const still = async () => {
    await page.waitForFunction(() => document.querySelector('#hud .ih')?.dataset.templeDirections === '');
    await page.waitForTimeout(330);
    const stopped = await state(page);
    await page.waitForTimeout(450);
    assert.deepEqual(await state(page), stopped);
    assert.equal(stopped.directions, '');
    return stopped.presses;
  };
  await waitForEvent(page, '利里諾斯出現');
  await movedAfter(page, 0);
  assert.ok((await state(page)).y < -1850);
  await dispatch(page, 'lose-player');
  await still();
  await dispatch(page, 'wrong-map');
  const wrongMapPresses = await still();
  await dispatch(page, 'restore-map');
  await movedAfter(page, wrongMapPresses);
  await dispatch(page, 'close-gate');
  const gatePresses = await still();
  await dispatch(page, 'open-gate');
  await movedAfter(page, gatePresses);
  await dispatch(page, 'upgrade');
  await waitForEvent(page, '追王途中完成選卡', 6500);
  const cardPresses = (await state(page)).presses;
  await dispatch(page, 'warning');
  await movedAfter(page, cardPresses);
  await page.keyboard.press('F8');
  assert.match(await panel(page).locator('[role=status]').textContent(), /已按 F8 停止/u);
  const pausedPresses = await still();
  await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
  await movedAfter(page, pausedPresses);
  await waitForEvent(page, '利里諾斯倒下後原地等待');
  assert.doesNotMatch(await events(page), /轉彎停鍵/u);
}

async function verifyAutomaticResume(page) {
  await panel(page).locator('[role=status]').filter({ hasText: '等待核對時間神殿的小地圖地形' }).waitFor({ timeout: 9000 });
  const before = await state(page);
  assert.deepEqual(before, { x: 2200, y: -2070, directions: '', presses: 0 });
  await dispatch(page, 'restore-map');
  await movedAfter(page, 0);
  await waitForEvent(page, '利里諾斯倒下後原地等待');
  assert.doesNotMatch(await events(page), /轉彎停鍵/u);
}

async function verifyFinalStop(page, alreadyBeyond = false) {
  if (!alreadyBeyond) {
    await page.waitForTimeout(950);
    assert.deepEqual(await state(page), { x: 2200, y: -2070, directions: '', presses: 0 });
    await dispatch(page, 'final-announcement');
    await movedAfter(page, 0);
  }
  await waitForEvent(page, '末段原地停鍵', 27000);
  const log = await events(page);
  const match = /末段原地停鍵 \((-?\d+),(-?\d+)\)，新增 0 鍵/u.exec(log);
  assert.ok(match, log);
  const position = match.slice(1).map(Number);
  if (alreadyBeyond) assert.deepEqual(position, [3200, -5090]);
  else assert.ok(Math.hypot((position[0] - 3399) / 620, (position[1] + 3283) / 480) <= 1, log);
  assert.doesNotMatch(log, /轉彎停鍵|停鍵擊倒/u);
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined });
  const only = process.argv[2];
  try {
    for (const movement of modes) {
      if (!only || only === movement) await replay(browser, movement, 'boss-route', verifyRoute);
    }
    if (!only || only === 'resume') await replay(browser, 'stationary-no-pickup', 'boss-resume', verifyResume);
    if (!only || only === 'auto') await replay(browser, 'stationary-no-pickup', 'boss-auto', verifyAutomaticResume);
    if (!only || only === 'final') {
      await replay(browser, 'patrol', 'boss-final-late', verifyFinalStop);
      await replay(browser, 'stationary-no-pickup', 'boss-throne', page => verifyFinalStop(page, true));
    }
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
