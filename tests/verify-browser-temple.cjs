'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
const bosses = ['多多', '利里諾斯', '萊伊卡'];
const modes = ['patrol', 'stationary-pickup', 'stationary-no-pickup'];
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const chaseToggle = page => panel(page).getByRole('checkbox', { name: '時間神殿自動追王', exact: true });
const resume = page => panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
const events = page => page.locator('#events').textContent();
const state = page => page.locator('#hud .ih').evaluate(hud => {
  const { templeX, templeY, templeDirections, templePresses } = hud.dataset;
  return { x: Number(templeX), y: Number(templeY), directions: templeDirections, presses: Number(templePresses) };
});
const dispatch = (page, action) => page.locator('#hud .ih').evaluate((hud, detail) =>
  hud.dispatchEvent(new CustomEvent('temple-replay', { detail })), action);
const pickupItems = (page, drops) => dispatch(page, { type: 'pickup-items', ...drops });
const waitForReleasedKeys = page => page.waitForFunction(() => document.querySelector('#hud .ih')?.dataset.templeDirections === '');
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

async function replay(browser, movement, trial, verify, prepare, dpr = 1) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 }, deviceScaleFactor: dpr });
  try {
    const autoResume = trial === 'boss-auto';
    await context.addInitScript(({ mode, automatic }) => {
      const key = 'tuohuang-farm-settings';
      if (localStorage.getItem(key) !== null) return;
      localStorage.setItem(key, JSON.stringify({ map: automatic ? '巨大的樹木' : '時間神殿', job: '暗影神偷',
        movement: mode, autoResume: automatic, plans: { 暗影神偷: { opening: '迴旋斬', skills: ['迴旋斬'] } } }));
    }, { mode: movement, automatic: autoResume });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const query = new URLSearchParams({ 'temple-trial': trial, 'start-map': '時間神殿', job: '暗影神偷' });
    if (movement === 'stationary-no-pickup') query.set('no-pickup', '1');
    if (movement === 'stationary-pickup') query.set('temple-dpr', '1');
    if (trial === 'boss-resume') query.set('temple-zoom', '1');
    if (trial === 'boss-native') query.set('temple-native', '1');
    await page.goto(`${fixture}?${query}`);
    await prepare?.(page);
    const startsAtCamp = ['boss-route', 'boss-pickup-opening'].includes(trial);
    if (!autoResume) await panel(page).getByRole('button', { name: startsAtCamp ? '開始' : '接續本場', exact: true }).click();
    await verify(page);
    assert.doesNotMatch(await events(page), /失敗/u);
    assert.deepEqual(errors, []);
    console.log(`時間神殿 ${movement} ${trial}\n${await events(page)}`);
  } finally {
    await context.close();
  }
}

async function verifyNativeCameraOutline(page) {
  await dispatch(page, 'lose-player');
  await dispatch(page, { type: 'native-frame' });
  const frames = await page.evaluate(() => {
    const map = document.querySelector('.ix-mini canvas');
    const { width, height } = map;
    const terrain = map.getContext('2d').getImageData(0, 0, width, height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const projection = TuohuangRules.templeProjection(width, height, 1);
    const dot = (x, y) => {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, 2 * Math.PI);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(0,0,0,.8)';
      ctx.stroke();
    };
    const frame = (x, y, draw) => {
      ctx.putImageData(terrain, 0, 0);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.strokeRect(x - 6, y - 5, 12, 10);
      draw?.(x, y);
      const image = ctx.getImageData(0, 0, width, height);
      const valid = TuohuangRules.templeMinimapMatches(image, projection);
      const { player } = TuohuangRules.analyzeMinimap(image, null, 1, false, undefined, {}, true, true, false, false, valid);
      return { valid, player };
    };
    return {
      fragment: frame(33.125, 41.125, dot),
      corner: frame(99.125, 43.875, dot),
      frameOnly: frame(99.125, 43.875),
      double: frame(33.125, 41.125, (x, y) => { dot(x, y); dot(x + 5, y); }),
      potion: frame(99.125, 43.875, (x, y) => {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(12,16,24,.82)';
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      }),
    };
  });
  assert.deepEqual(frames, {
    fragment: { valid: true, player: { x: 33 / 132, y: 41 / 104 } },
    corner: { valid: true, player: { x: 99 / 132, y: 44 / 104 } },
    frameOnly: { valid: true, player: null },
    double: { valid: true, player: null },
    potion: { valid: true, player: null },
  });
  await dispatch(page, 'restore-map');
}

async function verifyNativeRecovery(page, dpr) {
  const status = panel(page).locator('[role=status]');
  await movedAfter(page, 0);
  await dispatch(page, { type: 'native-frame', marker: 'jump' });
  await status.filter({ hasText: '等待重新辨識小地圖位置' }).waitFor({ timeout: 4500 });
  await waitForReleasedKeys(page);
  const jumping = await state(page);
  await verifyStill(page, jumping, '小地圖只有一點但位置反覆劇烈跳動時保持停步');
  await dispatch(page, { type: 'native-frame', marker: 'half' });
  await movedAfter(page, jumping.presses);
  await dispatch(page, { type: 'native-frame', zoom: 1.6, marker: 'double' });
  await waitForReleasedKeys(page);
  await status.filter({ hasText: '等待重新辨識小地圖位置' }).waitFor({ timeout: 4500 });
  const ambiguous = await state(page);
  await verifyStill(page, ambiguous, '縮放換畫布後雙白點維持停步');
  await dispatch(page, 'wrong-map');
  await dispatch(page, { type: 'native-frame', marker: 'half' });
  await status.filter({ hasText: '等待核對時間神殿的小地圖地形' }).waitFor({ timeout: 4500 });
  await verifyStill(page, ambiguous, '錯圖上有唯一白點仍維持停步');
  await dispatch(page, { type: 'native-frame', zoom: 2.4, marker: 'half' });
  await dispatch(page, 'restore-map');
  await movedAfter(page, ambiguous.presses);
  assert.equal(await page.evaluate(() => devicePixelRatio), dpr);
}

async function verifyRoute(page, movement) {
  await waitForEvent(page, '轉彎停鍵', 10000);
  for (const boss of bosses) await waitForEvent(page, `${boss}倒下後原地等待`, 14000);
  await waitForEvent(page, '完成第 1 場');
  const log = await events(page);
  assert.match(log, /起手已取得，選卡已關閉\n時間神殿第一個方向鍵 ArrowUp\n轉彎停鍵/u);
  assert.deepEqual([...log.matchAll(/^(.+)停鍵擊倒 \(-?\d+,-?\d+\)$/gmu)].map(match => match[1]), bosses);
  const third = /萊伊卡停鍵擊倒 (\(-?\d+,-?\d+\))/u.exec(log)?.[1];
  if (movement === 'stationary-no-pickup') assert.ok(log.includes(`最終萊伊卡出現\n末段原地停鍵 ${third}，新增 0 鍵`));
  else assert.match(log, /最終萊伊卡出現\n末段原地停鍵 \(-?\d+,-?\d+\)，新增 0 鍵/u);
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

async function prepareChaseOff(page) {
  const settings = panel(page).getByText('職業、技能與關卡', { exact: true });
  const map = panel(page).locator('#farm-map');
  const mode = panel(page).locator('#farm-mode');
  await settings.click();
  assert.equal(await chaseToggle(page).isChecked(), true);
  await map.selectOption('巨大的樹木');
  assert.equal(await chaseToggle(page).isVisible(), true);
  await mode.selectOption('challenge-battle');
  assert.equal(await chaseToggle(page).isVisible(), false);
  await mode.selectOption('normal');
  await map.selectOption('時間神殿');
  await chaseToggle(page).setChecked(false);
  await page.reload();
  await settings.click();
  assert.equal(await chaseToggle(page).isChecked(), false);
}

async function verifyStill(page, before, message) {
  await page.waitForTimeout(850);
  assert.equal(before.directions, '', message);
  assert.deepEqual(await state(page), before, message);
}

async function verifyPatrolNear(page, center, message) {
  const stayedNear = await page.locator('#hud .ih').evaluate(async (hud, origin) => {
    const status = document.getElementById('tuohuang-farm-controls').shadowRoot.querySelector('[role=status]');
    for (let index = 0; index < 18; index++) {
      if (/沿時間神殿走廊前往|等待可通行路線前往/u.test(status.textContent) ||
          Math.hypot(Number(hud.dataset.templeX) - origin.x, Number(hud.dataset.templeY) - origin.y) > 250) return false;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    return true;
  }, center);
  assert.equal(stayedNear, true, message);
}

async function waitForPatrolReturn(page, center) {
  await page.waitForFunction(({ x, y }) => {
    const { templeX, templeY, templeDirections } = document.querySelector('#hud .ih').dataset;
    const status = document.getElementById('tuohuang-farm-controls').shadowRoot.querySelector('[role=status]');
    return templeDirections === '' && status.textContent.includes('已回到固定中心') &&
      Math.hypot(Number(templeX) - x, Number(templeY) - y) <= 145;
  }, center, { timeout: 5500 });
  return state(page);
}

async function waitForPickupStop(page) {
  return page.locator('#hud .ih').evaluate(async hud => {
    const status = document.getElementById('tuohuang-farm-controls').shadowRoot.querySelector('[role=status]');
    const deadline = performance.now() + 1650;
    let previous = '';
    let stableAt = 0;
    while (performance.now() < deadline) {
      const now = performance.now();
      const { templeX, templeY, templeDirections, templePresses } = hud.dataset;
      const message = status.textContent;
      if (/沿時間神殿走廊前往|等待可通行路線前往/u.test(message)) {
        throw new Error(`拾取後尚未停在當地便開始追王。${message}`);
      }
      const waiting = templeDirections === '' && /等待(?:附近掉落|下一件掉落)/u.test(message);
      const signature = waiting ? `${templeX},${templeY},${templePresses}` : '';
      if (signature !== previous) stableAt = now;
      previous = signature;
      // 至少跨過一次小地圖更新，避免將兩次短按間放開方向鍵誤當成停步。
      if (waiting && now - stableAt >= 300) {
        return { x: Number(templeX), y: Number(templeY), directions: templeDirections, presses: Number(templePresses) };
      }
      await new Promise(resolve => setTimeout(resolve, 40));
    }
    throw new Error(`拾取後未確認停在當地。${status.textContent}`);
  });
}

async function verifyChaseOff(page, movement) {
  await waitForEvent(page, '多多出現', 10000);
  assert.match(await events(page), /起手已取得，選卡已關閉\n時間神殿第一個方向鍵 ArrowUp\n轉彎停鍵/u);
  const turn = await state(page);
  if (movement === 'patrol') await verifyPatrolNear(page, turn, '關閉追王時在開場定位點附近巡邏');
  else await verifyStill(page, turn, '關閉追王時在開場定位點等待');
  if (movement === 'patrol') {
    await page.keyboard.press('F8');
    await chaseToggle(page).setChecked(true);
    await resume(page);
    await status(page).filter({ hasText: '沿時間神殿走廊前往' }).waitFor({ timeout: 6500 });
    await page.keyboard.press('F8');
    await page.waitForFunction(() => document.querySelector('#hud .ih')?.dataset.templeDirections === '');
    await chaseToggle(page).setChecked(false);
    await resume(page);
    await verifyPatrolNear(page, turn, '追王中按 F8 並關閉後，接續只在原定位點附近活動');
  }

  await dispatch(page, 'upgrade');
  await waitForEvent(page, '追王途中完成選卡', 6500);
  const beforeDrop = await state(page);
  await dispatch(page, 'nearby-drop');
  if (movement === 'stationary-no-pickup') await verifyStill(page, beforeDrop, '站樁不拾取繼續在當地等待');
  else {
    await waitForEvent(page, '拾取神殿附近裝備');
    if (movement === 'patrol') await waitForPatrolReturn(page, turn);
    else await waitForPickupStop(page);
  }
  for (const boss of bosses.slice(1)) {
    const before = await state(page);
    await dispatch(page, 'next-encounter');
    await waitForEvent(page, `${boss}出現`);
    if (movement === 'patrol') await verifyPatrolNear(page, turn, `關閉追王時留在原區域且不前往${boss}`);
    else await verifyStill(page, before, `關閉追王時不前往${boss}`);
  }
  let beforeFinal = await state(page);
  await dispatch(page, 'final-announcement');
  if (movement === 'patrol') {
    await waitForReleasedKeys(page);
    beforeFinal = await state(page);
  }
  await verifyStill(page, beforeFinal, '守護者再臨後留在當地');
  await dispatch(page, 'next-encounter');
  await waitForEvent(page, `末段原地停鍵 (${beforeFinal.x},${beforeFinal.y})，新增 0 鍵`);
}

async function verifyPickup(page, movement) {
  await waitForEvent(page, '多多出現');
  const arrived = await state(page);
  if (movement === 'patrol') {
    await pickupItems(page, { equipment: [400, 0] });
    await verifyStill(page, arrived, '封印門方向的裝備不可達');
    for (const health of [71, 0]) {
      await pickupItems(page, { heal: [-355, 0], health });
      await verifyStill(page, arrived, `血量 ${health}% 時等候`);
    }
    await pickupItems(page, { heal: [-355, 0], source: 'empty' });
    await verifyStill(page, arrived, '有暗底的白色空環不觸發補血');
  }
  if (movement === 'stationary-pickup') {
    await pickupItems(page, { equipment: [-660, 0] });
    await verifyStill(page, arrived, '站樁不追原半徑外的裝備');
  }
  const equipment = movement === 'stationary-pickup' ? [-265, 0] : [-335, 0];
  await pickupItems(page, { equipment, heal: [0, 320] });
  if (movement === 'stationary-no-pickup') {
    await verifyStill(page, arrived, '站樁不拾取等候同一王');
    return;
  }
  await waitForEvent(page, '拾取神殿小地圖藥水', 5600);
  await waitForEvent(page, '拾取神殿附近裝備', 5600);
  assert.match(await events(page), /拾取神殿小地圖藥水\n拾取神殿附近裝備/u);
  const afterPickup = movement === 'patrol' ? await waitForPatrolReturn(page, arrived) : await waitForPickupStop(page);
  for (let index = 0; index < 3; index += 1) {
    await dispatch(page, 'boss-hit');
    await verifyStill(page, afterPickup, movement === 'patrol' ? '守關王仍受傷害時停在該區中心' : '守關王仍受傷害時留在拾取處');
  }
  if (movement !== 'patrol') return;
  await dispatch(page, 'resume-attack');
  await waitForEvent(page, '多多倒下後原地等待');
  await waitForEvent(page, '利里諾斯出現');
  await page.waitForFunction(() => {
    const { templeX, templeY, templeDirections } = document.querySelector('#hud .ih')?.dataset ?? {};
    return Math.hypot(Number(templeX) + 999, Number(templeY) + 3382) <= 170 && templeDirections === '';
  }, null, { timeout: 16000 });
  await pickupItems(page, { heal: [304, 0], source: 'scene' });
  await waitForEvent(page, '拾取神殿場景藥水', 6500);
}

async function verifyPlazaPickups(page, movement) {
  await waitForEvent(page, '萊伊卡出現');
  await pickupItems(page, { equipment: [100, -350] });
  const plaza = await state(page);
  await verifyStill(page, plaza, '第三廣場不可為拾取前往王座');
  await pickupItems(page, { equipment: [-335, 0] });
  await waitForEvent(page, '拾取神殿附近裝備', 5600);
  if (movement === 'patrol') await waitForPatrolReturn(page, plaza);
  else await waitForPickupStop(page);
  await dispatch(page, 'next-encounter');
  await waitForEvent(page, '最終萊伊卡出現');
  await pickupItems(page, { heal: [0, 270], source: 'scene' });
  await waitForEvent(page, '拾取神殿場景藥水', 6500);
  const afterPickup = movement === 'patrol' ? await waitForPatrolReturn(page, plaza) : await waitForPickupStop(page);
  await verifyStill(page, afterPickup, '第三廣場拾取後無新增移動');
}

async function verifyOpeningPickup(page) {
  await waitForEvent(page, '轉彎停鍵');
  await waitForEvent(page, '拾取神殿附近裝備', 4500);
  assert.match(await events(page), /轉彎停鍵[^\n]*\n多多出現\n拾取神殿附近裝備/u);
  await page.keyboard.press('F8');
  await waitForReleasedKeys(page);
  const paused = await state(page);
  await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
  await panel(page).locator('#farm-movement').selectOption('stationary-no-pickup');
  await resume(page);
  await movedAfter(page, paused.presses);
}

async function verifyBeyondFinalGate(page) {
  await waitForEvent(page, '最終萊伊卡出現');
  const before = await state(page);
  await pickupItems(page, { equipment: [-335, 0], heal: [0, 320] });
  await verifyStill(page, before, '越過第三門時保留完全停步');
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined });
  const only = process.argv[2];
  try {
    for (const movement of modes) {
      if (!only || only === movement) await replay(browser, movement, 'boss-route', page => verifyRoute(page, movement));
    }
    if (!only || only === 'resume') await replay(browser, 'stationary-no-pickup', 'boss-resume', verifyResume);
    if (!only || only === 'auto') await replay(browser, 'stationary-no-pickup', 'boss-auto', verifyAutomaticResume);
    if (!only || only === 'native') for (const dpr of [1, 1.25]) {
      await replay(browser, 'patrol', 'boss-native', page => verifyNativeRecovery(page, dpr), async page => {
        if (dpr === 1) await verifyNativeCameraOutline(page);
        await dispatch(page, { type: 'native-frame', marker: 'half' });
      }, dpr);
    }
    if (!only || only === 'final') {
      await replay(browser, 'patrol', 'boss-final-late', verifyFinalStop);
      await replay(browser, 'stationary-no-pickup', 'boss-throne', page => verifyFinalStop(page, true));
    }
    if (!only || only === 'chase') {
      for (const movement of modes) {
        await replay(browser, movement, 'boss-route', page => verifyChaseOff(page, movement), prepareChaseOff);
      }
    }
    if (!only || only === 'pickup') {
      for (const movement of modes) await replay(browser, movement, 'boss-pickup', page => verifyPickup(page, movement));
      for (const movement of modes.slice(0, 2)) {
        await replay(browser, movement, 'boss-pickup-plaza', page => verifyPlazaPickups(page, movement));
      }
      await replay(browser, 'stationary-pickup', 'boss-pickup-opening', verifyOpeningPickup);
      await replay(browser, 'patrol', 'boss-pickup-throne', verifyBeyondFinalGate);
    }
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
