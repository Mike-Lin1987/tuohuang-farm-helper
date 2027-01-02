'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'challenge-fixture.html')).href + '?case=camp';
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).getByRole('status');
const start = page => panel(page).locator('#start');
const confirmSolo = page => panel(page).getByRole('button', { name: '確認本場職業', exact: true });
const log = page => page.locator('#events').textContent();
const fieldState = page => page.evaluate(() => challengeFixture.state());
const storageKey = 'tuohuang-farm-settings';
const readPreferences = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);

async function withPage(browser, check, preferences = {}, dpr = 1) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: dpr });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(({ key, preferences }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
        mode: 'dragon-battle', job: '英雄', autoResume: true, difficulty: '煉獄', map: '水世界',
        movement: 'stationary-no-pickup', saleCeiling: 'gold', plans: { 英雄: { opening: '究極突刺' } }, ...preferences,
      }));
    }, { key: storageKey, preferences });
    await page.goto(fixture);
    await panel(page).waitFor();
    await check(page);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(await status(page).textContent(), await fieldState(page), (await log(page)).slice(-900), errors);
    throw error;
  } finally {
    await page.close();
  }
}

async function prepareRoom(page, { stage = '闇黑龍王・普通 ×1', job = '拳霸', solo = true } = {}) {
  await page.evaluate(({ stage, job, solo }) => {
    raidFixture.room(stage, job);
    if (solo) document.querySelector('.crm').dataset.sologo = '1';
    else document.querySelector('.cv-go small').textContent = '等待隊友';
  }, { stage, job, solo });
}

async function enter(page, { stage = '闇黑龍王・普通 ×1', job = '拳霸', solo = true, load = false, loadAfterRoom = false,
  party = false, hiddenRoster = false, hint = '迷宮室 1／3　鑰匙龍還在　剩 7 隻', liveJob = job, cards = true, field = {}, intro } = {}) {
  if (!load && stage) {
    await prepareRoom(page, { stage, job, solo });
    await page.locator('button.cv-go').click();
  }
  if (load || loadAfterRoom) {
    await page.evaluate(({ stage, job, party, hiddenRoster, loadAfterRoom }) => {
      raidFixture.loading(stage, job, loadAfterRoom);
      const teammate = document.querySelector('.cv-lcards .pc:not(:has(.pc-you))');
      if (hiddenRoster) teammate.hidden = true;
      else if (!party) teammate.remove();
    }, { stage, job, party, hiddenRoster, loadAfterRoom });
    await status(page).filter({ hasText: /正在讀取|副本讀取中/u }).waitFor({ timeout: 2200 });
    if (loadAfterRoom) await page.waitForTimeout(340);
  }
  await page.evaluate(({ hint, liveJob, party, cards, field, intro }) => {
    challengeFixture.battle('horntail', { hint, job: liveJob, party, intro, ...field });
    if (cards) raidFixture.cards('選一個起手技能', [{ name: '元氣彈' }, { name: '閃．連殺' }, { name: '究極突刺' }]);
  }, { hint, liveJob, party, cards, field, intro });
}

const openGate = '樹門亮了：走進去到下一間';
const setField = (page, update) => page.evaluate(update => challengeFixture.update(update), update);
const moveCount = async page => ((await log(page)).match(/自動 keydown/gu) ?? []).length;
const near = (page, x, y, radius = 155, timeout = 9000) => page.waitForFunction(({ x, y, radius }) => {
  const { player, held } = challengeFixture.state();
  return player && Math.hypot(player.x - x, player.y - y) <= radius && !held.length;
}, { x, y, radius }, { timeout });
const warpCount = (page, count) => page.waitForFunction(count => challengeFixture.state().warps === count, count, { timeout: 9000 });

async function verifyEntryZoom(browser) {
  await withPage(browser, async page => {
    const x = -2400;
    await enter(page, { field: { zoomControls: {}, player: { x, y: 3260 },
      entities: [{ type: 'elite', x, y: 2730 }] } });
    await page.locator('#events').filter({ hasText: '小地圖倍率 2.4' }).waitFor({ timeout: 4000 });
    assert.deepEqual((await log(page)).match(/^小地圖按鈕 .+$/gmu), ['小地圖按鈕 1', '小地圖按鈕 1']);
    assert.doesNotMatch(await log(page), /前次小地圖倍率尚未更新/u);
    assert.match(await log(page), /自動 閃．連殺[\s\S]*小地圖按鈕 1/u);
    await near(page, x, 2730, 180);
  }, {}, 2);
}

async function verifyMaze(browser) {
  await withPage(browser, async page => {
    const centers = [-2400, 0, 2400];
    const mobs = x => [{ x, y: 2740, type: 'elite' }, { x: x + 285, y: 3060, type: 'enemy' },
      { x: x - 410, y: 2900, type: 'enemy' }, { x: x + 410, y: 2900, type: 'enemy' },
      { x, y: 3120, type: 'enemy' }, { x, y: 2660, type: 'enemy' }, { x: x - 460, y: 3020, type: 'enemy' }];
    await enter(page, { field: { player: { x: -2400, y: 3260 }, entities: mobs(-2400) } });
    await page.locator('#events').filter({ hasText: '自動 閃．連殺' }).waitFor({ timeout: 3200 });
    for (const [index, x] of centers.entries()) {
      const nextX = centers[index + 1];
      const destination = nextX === undefined ? { x: 0, y: 1740 } : { x: nextX, y: 3260 };
      if (index > 0) await setField(page, { hint: `迷宮室 ${index + 1}／3　鑰匙龍還在　剩 2 隻　增援 5`, entities: mobs(x) });
      await near(page, x, 2740, 173);
      await setField(page, { hint: openGate, gate: { x, y: 2520, destination }, entities: [mobs(x)[1]] });
      await warpCount(page, index + 1);
      const atLanding = await fieldState(page);
      await page.waitForTimeout(680);
      const after = await fieldState(page);
      assert.ok(Math.hypot(after.player.x - destination.x, after.player.y - destination.y) < 70 && after.postWarpPulses === 0,
        `第 ${index + 1} 間樹門舊提示不得在新房繼續走：${JSON.stringify({ atLanding, after })}`);
      assert.deepEqual(after.held, []);
    }
    assert.equal((await fieldState(page)).blocked, 0);
    assert.doesNotMatch(await log(page), /自動 (?:出發|開啟寶箱)/u);
  });
  console.log('原生小地圖中優先接近鑰匙龍，三間樹門實際傳送且不追舊畫面');
}

async function verifyFastGates(browser) {
  await withPage(browser, async page => {
    const secondRoom = { x: 0, y: 3260 };
    const thirdRoom = { x: 2400, y: 3260 };
    await enter(page, { hint: openGate, cards: false, field: { player: { x: -2400, y: 2800 } } });
    await setField(page, { gate: { x: -2400, y: 2520, destination: secondRoom,
      hint: '迷宮室 2／3　剩 1 隻　封印 2' } });
    await warpCount(page, 1);
    await status(page).filter({ hasText: /辨識本人的小地圖位置/u }).waitFor({ timeout: 1400 });
    await setField(page, { hint: `${openGate}　暈眩 1`, gate: { x: 0, y: 2520, destination: thirdRoom } });
    await warpCount(page, 2);
    await page.waitForTimeout(700);
    const arrival = await fieldState(page);
    assert.ok(Math.hypot(arrival.player.x - thirdRoom.x, arrival.player.y - thirdRoom.y) < 70);
    assert.equal(arrival.postWarpPulses, 0, '舊門只變更負面狀態時仍不可解鎖新房');
    assert.deepEqual(arrival.held, []);
    assert.equal(await panel(page).locator('#farm-horntail-gate').isVisible(), false);
    const stopped = await moveCount(page);
    await page.keyboard.press('F8');
    await panel(page).locator('#start').click();
    await page.waitForTimeout(1150);
    assert.equal(await moveCount(page), stopped, '舊門文字殘留時，按 F8 再接續也不得解鎖');
    assert.equal(await panel(page).locator('#farm-horntail-gate').isVisible(), false);
  });

  await withPage(browser, async page => {
    await enter(page, { hint: '迷宮室 3／3　鑰匙龍還在　剩 1 隻', cards: false,
      field: { player: { x: 2400, y: 3260 } } });
    await near(page, 2400, 2740, 173);
    await setField(page, { hint: openGate, gate: { x: 2400, y: 2520, destination: { x: 0, y: 1740 },
      hint: '走進左邊亮著的樹門，往光明洞穴　封印 2' } });
    await warpCount(page, 1);
    await setField(page, { gate: { x: -700, y: 1350, destination: { x: -1430, y: 1350 }, hint: '化石龍長老 0／3' } });
    await warpCount(page, 2);
  });
  console.log('定位期間的短暫房號可驗證下一門，落地可辨識專屬門，殘留通用門維持停步');
}

async function verifyGateMarker(browser) {
  const gate = { x: -2400, y: 2520 };
  await withPage(browser, async page => {
    const ui = panel(page);
    const marker = ui.locator('#farm-horntail-gate');
    const waitForMarker = () => marker.waitFor({ state: 'visible', timeout: 2400 });
    const waitForClear = () => marker.waitFor({ state: 'hidden', timeout: 1400 });
    const canvasPixels = () => page.evaluate(() => {
      const canvas = document.querySelector('.ix-mini canvas');
      return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.toString();
    });
    await enter(page, { hint: '迷宮室 1／3　剩 0 隻', cards: false,
      field: { player: gate, size: 'large', speed: 0 } });
    await status(page).filter({ hasText: /已停步/u }).waitFor({ timeout: 2400 });
    const baseline = await canvasPixels();
    await page.evaluate(hint => raidFixture.setHint(hint), `${openGate}　光明的加護`);
    await waitForMarker();
    await status(page).filter({ hasText: /助手.*小地圖.*迷宮室 1/u }).waitFor({ timeout: 1400 });
    assert.equal(await canvasPixels(), baseline, '助手指示不得畫入原生小地圖');
    assert.deepEqual((await fieldState(page)).held, [], '角色位於門心時仍顯示指示');
    assert.equal(await moveCount(page), 0, '顯示指示不會自己送出按鍵');
    const beforeZoom = await marker.boundingBox();
    const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName,
      { x: beforeZoom.x + beforeZoom.width / 2, y: beforeZoom.y + beforeZoom.height / 2 });
    assert.equal(hit, 'CANVAS', '標記不能攔截小地圖原本的互動');

    await setField(page, { size: 'large', zoom: 2 });
    await page.waitForFunction(({ gate, before }) => {
      const canvas = document.querySelector('.ix-mini canvas');
      const marker = document.getElementById('tuohuang-farm-controls').shadowRoot.getElementById('farm-horntail-gate');
      if (marker.hidden) return false;
      const canvasRect = canvas.getBoundingClientRect();
      const ring = marker.getBoundingClientRect();
      const scale = (canvas.height - 12 * 1.3 * 2 ** 0.4) / 7165;
      const expectedX = canvasRect.left + (0.5 + scale * gate.x / canvas.width) * canvasRect.width;
      const expectedY = canvasRect.top + (0.5 + scale * (gate.y + 107.5) / canvas.height) * canvasRect.height;
      return Math.hypot(ring.x + ring.width / 2 - expectedX, ring.y + ring.height / 2 - expectedY) < 2 &&
        Math.hypot(ring.x - before.x, ring.y - before.y) >= 20;
    }, { gate, before: beforeZoom }, { timeout: 2400 });

    await ui.locator('#farm-panel-toggle').click();
    assert.match(await ui.locator('#farm-compact-status').textContent(), /樹門/u);
    await page.keyboard.press('F8');
    await waitForClear();
    await ui.locator('#farm-panel-toggle').click();
    await ui.locator('#start').click();
    await waitForMarker();

    await setField(page, { player: null });
    await waitForClear();
    await setField(page, { player: gate });
    await waitForMarker();
    await page.evaluate(() => raidFixture.cards('本局等級提升！Lv. 2', [{ name: '元氣彈' }]));
    await waitForClear();
    await waitForMarker();
    await page.evaluate(() => document.querySelector('#hud .ih').insertAdjacentHTML('beforeend',
      '<div class="ih-st"><div class="gr"><span class="num">0 / 100</span></div></div>'));
    await waitForClear();
    await page.evaluate(() => document.querySelector('.ih-st').remove());
    await waitForMarker();
    await page.evaluate(() => raidFixture.reward());
    await waitForClear();
  });

  console.log('樹門指示不蓋原生像素或點擊，跟隨縮放，失去位置、F8、選卡、死亡及領獎時撤除');
}

async function verifyRecording(browser) {
  await withPage(browser, async page => {
    const ui = panel(page);
    const details = ui.locator('#farm-horntail-coordinates');
    const result = ui.locator('#farm-horntail-record-status');
    const save = details.getByRole('button', { name: '記錄站位', exact: true });
    const saved = details.getByLabel('已保存的座標');
    const first = { x: -2325, y: 2760 };
    await enter(page, { cards: false, field: { player: first, size: 'large', speed: 0 } });
    await ui.locator('#start').getByText('自動戰鬥中').waitFor({ timeout: 2400 });
    await page.keyboard.press('F8');
    const moves = await moveCount(page);
    const preferences = await readPreferences(page);
    await details.locator('summary').click();
    await details.locator('#farm-horntail-world-position').filter({ hasText: /迷宮室 1.*X -\d+.*Y \d+/u })
      .waitFor({ timeout: 2400 });
    await page.evaluate(() => document.getElementById('tuohuang-farm-controls').shadowRoot
      .getElementById('farm-horntail-record-stand').click());
    assert.equal(await saved.locator('option').count(), 1, '頁面程式代按不能保存座標');
    await save.click();
    await result.filter({ hasText: /已記錄.*迷宮室 1.*X -\d+.*Y \d+/u }).waitFor({ timeout: 2400 });
    assert.match(await saved.locator('option:checked').textContent(), /迷宮室 1.*X -\d+.*Y \d+/u);
    assert.equal(await moveCount(page), moves, '記點時不得恢復操作');
    assert.deepEqual(await readPreferences(page), preferences);

    await page.reload();
    await details.locator('summary').click();
    const point = saved.locator('option').filter({ hasText: /迷宮室 1/u });
    assert.equal(await point.count(), 1);
    await saved.selectOption(await point.getAttribute('value'));
    await details.getByRole('button', { name: '恢復內建', exact: true }).click();
    await result.filter({ hasText: /迷宮室 1.*已恢復內建/u }).waitFor({ timeout: 2200 });
    assert.equal(await point.count(), 0);
    assert.deepEqual(await readPreferences(page), preferences);
  });
  console.log('F8 後才可記錄本人世界座標，資料與原偏好隔離，重載後可從營地逐點恢復內建');
}

async function verifyRecordedRoute(browser) {
  const spawn = { x: -2400, y: 3260 };
  const door = { x: -2400, y: 2520 };
  const hint = '迷宮室 1／3　鑰匙龍還在　剩 7 隻';
  const watchedMoves = async page => page.evaluate(() => {
    globalThis.routeSteps = [];
    challengeFixture.onMove(() => routeSteps.push(challengeFixture.state().player));
  });
  await withPage(browser, async page => {
    page.setDefaultTimeout(4200);
    const ui = panel(page);
    const details = ui.locator('#farm-horntail-coordinates');
    const recordStatus = ui.locator('#farm-horntail-record-status');
    await enter(page, { hint, cards: false, field: { player: spawn, size: 'large' } });
    await ui.locator('#start').click();
    await page.keyboard.press('F8');
    await details.locator('summary').click();

    await setField(page, { player: { x: -2260, y: 2830 } });
    await details.getByRole('button', { name: '記錄站位', exact: true }).click();
    await recordStatus.filter({ hasText: /已記錄迷宮室 1站位/u }).waitFor({ timeout: 2400 });
    await setField(page, { player: { x: -2630, y: 2650 }, hint: `${openGate}　光明的加護` });
    await details.getByRole('button', { name: '記錄門前路點', exact: true }).click();
    await recordStatus.filter({ hasText: /已記錄迷宮室 1的樹門前路點/u }).waitFor({ timeout: 2400 });
    const readPoint = id => page.evaluate(id => JSON.parse(localStorage.getItem(`tuohuang-horntail-point-v1:${id}`)), id);
    const stand = await readPoint('stand:maze1');
    const gate = await readPoint('gate:maze1');

    await setField(page, { player: spawn, hint });
    await ui.locator('#start').click();
    await near(page, stand.x, stand.y, 65);
    assert.ok((await fieldState(page)).player.x > -2360, '同場接續應走到記錄的站位');
    await watchedMoves(page);
    await setField(page, { hint: openGate, gate: { ...door, destination: { x: 0, y: 3260 } } });
    await warpCount(page, 1);
    assert.ok((await page.evaluate(() => routeSteps)).some(({ x, y }) => Math.hypot(x - gate.x, y - gate.y) < 95),
      '從記錄站位開門後能橫移經過門前路點');

    await page.reload();
    await enter(page, { hint: openGate, cards: false, field: { player: spawn, size: 'large', zoom: 1.8 } });
    await watchedMoves(page);
    await setField(page, { gate: { ...door, destination: { x: 0, y: 3260 } } });
    await ui.locator('#start').click();
    await warpCount(page, 1);
    const steps = await page.evaluate(() => routeSteps);
    assert.ok(steps.some(({ x, y }) => Math.hypot(x - gate.x, y - gate.y) < 85), '下一場應先走已保存的門前路點');
    assert.ok(steps.some(({ x, y }) => Math.hypot(x - door.x, y - door.y) < 160), '走中繼後仍要進真正的樹門');
    await page.waitForTimeout(550);
    assert.equal((await fieldState(page)).postWarpPulses, 0);
  }, { autoResume: false });
  console.log('同場接續使用記錄站位，新場縮放後先經門前中繼再進實際樹門，無舊門折返');
}

async function verifyRecordingGuards(browser) {
  await withPage(browser, async page => {
    page.setDefaultTimeout(4500);
    const ui = panel(page);
    const details = ui.locator('#farm-horntail-coordinates');
    const location = details.locator('#farm-horntail-world-position');
    const record = details.locator('#farm-horntail-record-status');
    const stand = details.getByRole('button', { name: '記錄站位', exact: true });
    const gate = details.getByRole('button', { name: '記錄門前路點', exact: true });
    const saved = details.getByLabel('已保存的座標');
    const storage = id => page.evaluate(id => localStorage.getItem('tuohuang-horntail-point-v1:' + id), id);
    await enter(page, { cards: false, field: { player: { x: -2325, y: 2760 }, size: 'large', speed: 0 } });
    await ui.locator('#start').click();
    await page.keyboard.press('F8');
    await details.locator('summary').click();
    await stand.click();
    await page.keyboard.press('F8');
    await record.filter({ hasText: /中斷取樣/u }).waitFor();
    assert.equal(await storage('stand:maze1'), null);

    await setField(page, { player: { x: 140, y: 2850 }, hint: openGate });
    await location.filter({ hasText: /迷宮室 2.*X/u }).waitFor();
    assert.equal(await gate.isDisabled(), true, '手動換房後仍須防止前一房殘留的通用門');
    await setField(page, { hint: '迷宮室 2／3　鑰匙龍還在　剩 2 隻' });
    await location.filter({ hasText: /可記錄迷宮室 2站位/u }).waitFor();
    await setField(page, { hint: openGate });
    await gate.click();
    await page.evaluate(() => raidFixture.cards('本局等級提升！Lv. 2', [{ name: '元氣彈' }]));
    await record.filter({ hasText: /關閉選卡/u }).waitFor();
    assert.equal(await storage('gate:maze2'), null);
    await page.evaluate(() => document.getElementById('modal').replaceChildren());

    await page.evaluate(() => {
      globalThis.originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'tuohuang-horntail-point-v1:gate:maze2') throw new DOMException('fixture quota', 'QuotaExceededError');
        return originalSetItem.call(this, key, value);
      };
    });
    await gate.click();
    await record.filter({ hasText: /無法儲存座標/u }).waitFor();
    assert.equal(await storage('gate:maze2'), null);
    await page.evaluate(() => { Storage.prototype.setItem = originalSetItem; });

    await gate.click();
    await page.evaluate(() => {
      localStorage.setItem('tuohuang-horntail-point-v1:stand:light', JSON.stringify({ version: 1, x: -2350, y: 1340 }));
      localStorage.setItem('tuohuang-horntail-point-v1:gate:choice:light', JSON.stringify({ version: 1, x: 430, y: 1680 }));
      localStorage.setItem('tuohuang-horntail-point-v1:stand:maze3', JSON.stringify({ version: 2, x: 2400, y: 2800 }));
    });
    await record.filter({ hasText: /已記錄迷宮室 2的樹門前路點/u }).waitFor();
    assert.equal(await saved.locator('option').count(), 3, '只顯示兩個通過驗證的點位');
    assert.deepEqual(JSON.parse(await storage('stand:light')), { version: 1, x: -2350, y: 1340 });
    await details.getByRole('button', { name: '恢復內建', exact: true }).click();
    await record.filter({ hasText: /迷宮室 2.*已恢復內建/u }).waitFor();
    assert.equal(await storage('gate:maze2'), null);
    assert.ok(await storage('stand:light'));
    assert.equal(await moveCount(page), 0);

    await gate.click();
    await page.evaluate(() => document.querySelector('#hud .ih').insertAdjacentHTML('beforeend', '<div class="ix-comm" hidden></div>'));
    await record.filter({ hasText: /已記錄迷宮室 2的樹門前路點/u }).waitFor();
    assert.ok(await storage('gate:maze2'), '通訊介面不會中斷採樣');
    await details.getByRole('button', { name: '恢復內建', exact: true }).click();
    await record.filter({ hasText: /迷宮室 2.*已恢復內建/u }).waitFor();

    await gate.click();
    await page.evaluate(() => document.querySelector('#hud .ih').insertAdjacentHTML('beforeend', '<div class="ix-spec">觀戰中</div>'));
    await record.filter({ hasText: /觀戰|座標未儲存/u }).waitFor();
    await details.locator('button:disabled').and(gate).waitFor();
    assert.equal(await storage('gate:maze2'), null);
    assert.ok(await storage('stand:light'));
    assert.equal(await gate.isDisabled(), true);
    assert.equal(await confirmSolo(page).isVisible(), false);
  }, { autoResume: false });
  console.log('取消取樣、手動換房與舊門保護，通訊可記點、觀戰停止，逐點還原保留其他記錄');
}

async function bossHint(page, hint, entities, name) {
  await page.evaluate(({ hint, entities, name }) => {
    let boss = document.querySelector('.ih-boss');
    if (!boss && name) {
      document.querySelector('#hud .ih').insertAdjacentHTML('beforeend', '<div class="ih-boss"><span class="ih-boss-n"></span></div>');
      boss = document.querySelector('.ih-boss');
    }
    if (boss) {
      boss.hidden = !name;
      boss.querySelector('.ih-boss-n').textContent = name ? 'BOSS・闇黑龍王的' + name + '　Lv.175' : '';
    }
    challengeFixture.update({ hint, entities });
  }, { hint, entities, name });
}

async function verifyPath(browser, side) {
  const light = side < 0;
  await withPage(browser, async page => {
    await enter(page, { hint: '打碎一座龍像選路', cards: false, field: { player: { x: 0, y: 1740 },
      zoom: light ? 1 : 1.8, entities: [{ x: -330, y: 1110, type: 'boss' }, { x: 330, y: 1110, type: 'boss' }] } });
    await near(page, -330, 1110, 162);
    const entrance = light ? '走進左邊亮著的樹門，往光明洞穴' : '走進右邊亮著的樹門，往暗黑洞穴';
    await setField(page, { hint: entrance, gate: { x: side * 700, y: 1350, destination: { x: side * 1430, y: 1350 } }, entities: [] });
    await warpCount(page, 1);
    await setField(page, { hint: light ? '化石龍長老 0／3' : '暗黑洞穴 第 1／3 波　剩 10 隻', entities: light ? [
      { x: -2750, y: 1220, type: 'boss' }, { x: -2450, y: 1480, type: 'boss' }, { x: -2150, y: 1220, type: 'boss' },
    ] : [{ x: 2090, y: 1310, type: 'enemy' }] });
    await near(page, light ? -2150 : 2090, light ? 1220 : 1310, 175);
    if (!light) {
      await setField(page, { hint: '暗黑洞穴 第 3／3 波　剩 1 隻', entities: [{ x: 2680, y: 1480, type: 'enemy' }] });
      await near(page, 2680, 1480, 172);
    }
    await setField(page, { hint: openGate, gate: { x: side * 3230, y: 1350, destination: { x: -1800, y: -250 } }, entities: [] });
    await warpCount(page, 2);
    await setField(page, { hint: '闇黑龍王的左側頭顱 90%　物理無效', entities: [{ x: -685, y: -400, type: 'boss' }] });
    await near(page, -685, -400, 175);
    await setField(page, { hint: openGate, gate: { x: -1150, y: -720, destination: { x: 1800, y: -250 } }, entities: [] });
    await warpCount(page, 3);
    await setField(page, { hint: '闇黑龍王的右側頭顱 25%　魔法無效', entities: [{ x: 685, y: -400, type: 'boss' }] });
    await near(page, 685, -400, 175);
    await setField(page, { hint: '樹門亮了：走進去，闇黑龍王洞穴',
      gate: { x: 1150, y: -720, destination: { x: 0, y: -1370 }, hint: '闇黑龍王甦醒中…' }, entities: [] });
    await warpCount(page, 4);
    await page.waitForTimeout(480);
    const arrival = await fieldState(page);
    assert.deepEqual(arrival.held, []);
    assert.equal(arrival.postWarpPulses, 0);
    assert.equal(arrival.blocked, 0);
  }, {}, light ? 1 : 2);
  console.log((light ? '光明' : '暗黑') + '洞穴及兩間試煉均實際通過樹門，甦醒過場停止走位');
}

async function verifyBoss(browser) {
  await withPage(browser, async page => {
    const arm = { x: -225, y: -2660, type: 'boss' };
    const a = { x: -300, y: -2900, type: 'boss' };
    const b = { x: 0, y: -3020, type: 'boss' };
    const c = { x: 300, y: -2900, type: 'boss' };
    const setBoss = (hint, entities, name) => bossHint(page, hint, entities, name);

    await enter(page, { hint: '闇黑龍王 80%　部位 3／8', cards: false,
      field: { player: { x: 0, y: -1370 }, entities: [a], boss: 'BOSS・闇黑龍王的頭 A　Lv.175' } });
    await near(page, -439, -2900, 62, 15000);
    await status(page).filter({ hasText: '站定攻擊頭 A' }).waitFor({ timeout: 2500 });
    await setBoss('闇黑龍王 55%　部位 4／8', [arm], '左手');
    await near(page, -432, -2660, 70);
    await setBoss('闇黑龍王 5%　部位 7／8', [b], '頭 B');
    await near(page, 0, -3175, 72, 12500);
    await status(page).filter({ hasText: '站定攻擊頭 B' }).waitFor({ timeout: 2500 });
    for (const remaining of [4, 3, 2]) {
      await page.waitForTimeout(3500);
      await setBoss(`闇黑龍王 ${remaining}%　部位 7／8`, [b], '頭 B');
      assert.ok(Math.hypot((await fieldState(page)).player.x, (await fieldState(page)).player.y + 3175) < 83);
    }

    await setBoss('三顆頭 0／3', [a, b, c], '頭 B');
    await status(page).filter({ hasText: '站定攻擊頭 B' }).waitFor({ timeout: 2800 });
    await setBoss('三顆頭 1／3　35 秒內打倒其他的', [a, c], '頭 C');
    await near(page, 439, -2900, 65, 10000);
    await setBoss('三顆頭 2／3　24 秒內打倒其他的', [a]);
    await near(page, -439, -2900, 65, 12500);

    await page.evaluate(() => challengeFixture.announcement('頭站回來了'));
    await setBoss('三顆頭 0／3', [a, b, c], '頭 A');
    await status(page).filter({ hasText: '站定攻擊頭 A' }).waitFor({ timeout: 2800 });
    await setBoss('三顆頭 1／3　35 秒內打倒其他的', [b, c], '頭 B');
    await near(page, 0, -3175, 72, 11000);
    await setBoss('三顆頭 3／3', []);
    await status(page).filter({ hasText: /戰鬥已結束.*獎勵與結算/u }).waitFor({ timeout: 2200 });
    await page.evaluate(() => raidFixture.reward());
    await page.waitForTimeout(500);
    assert.deepEqual((await fieldState(page)).held, []);
    assert.equal((await fieldState(page)).blocked, 0, '不能貼著不可走的王身或中央洞隙跑');
    assert.doesNotMatch(await log(page), /自動 (?:出發|開啟寶箱|領獎|再戰)/u);
  });
  console.log('沿王的兩側走到合法停點，切換部位及三顆頭，復起後依新進度繼續');
}

async function verifyRoomStart(browser) {
  await withPage(browser, async page => {
    await prepareRoom(page, { stage: '暗黑龍王洞穴・普通 × 1', job: '煉獄巫師' });
    await status(page).filter({ hasText: '將代按遊戲「出發」' }).waitFor({ timeout: 3000 });
    assert.equal(await start(page).textContent(), '開始');
    await start(page).evaluate(button => button.click());
    assert.equal(await log(page), '');
    await start(page).click();
    await start(page).click();
    assert.equal(await log(page), '自動 出發\n');
    await page.evaluate(() => raidFixture.camp());
    await page.waitForTimeout(650);
    await page.evaluate(() => {
      challengeFixture.battle('horntail', {
        hint: '迷宮室 1／3　鑰匙龍還在　剩 7 隻', player: { x: -2130, y: 3280 },
        entities: [{ type: 'enemy', x: -2450, y: 2960 }],
      });
      raidFixture.cards('選一個起手技能', [{ name: '究極突刺' }, { name: '黑暗閃電' }]);
    });
    await page.locator('#events').filter({ hasText: '自動 黑暗閃電' }).waitFor({ timeout: 3500 });
    await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 4500 });
    assert.equal(await start(page).textContent(), '自動戰鬥中');
  }, { autoResume: false, plans: { 煉獄巫師: { opening: '黑暗閃電' }, 英雄: { opening: '究極突刺' } } });
  console.log('唯一單人普通龍王房可信按開始只代出發一次，營地過場後依本人職業戰鬥');
}

const firstMaze = { player: { x: -2400, y: 3260 }, entities: [{ x: -2400, y: 2740, type: 'elite' }] };

async function verifyImmediateRoomResume(browser) {
  await withPage(browser, async page => {
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await page.reload();
    await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
    await prepareRoom(page, { job: '箭神' });
    await page.clock.runFor(260);
    assert.equal(await start(page).textContent(), '開始', '助手已顯示房間出發操作');

    await page.locator('button.cv-go').click({ force: true });
    await enter(page, { stage: null, job: '箭神', cards: false, field: firstMaze });
    // 保持遊戲和助手的計時器暫停，讓新 HUD 與可信點擊排在輪詢之前。
    await start(page).click({ force: true });
    await page.clock.runFor(1800);
    assert.equal(await start(page).textContent(), '自動戰鬥中', await status(page).textContent());
    assert.ok(await moveCount(page) > 0, '一次真人接續即可走位');
    assert.deepEqual((await log(page)).match(/^.*出發$/gmu), ['手動 出發'], '出發只能有一次真人點擊');
  }, { autoResume: false });
  console.log('手動出發後輪詢前已出現新 HUD，一次可信接續即可走位');
}

async function verifyConfirmation(browser) {
  await withPage(browser, async page => {
    const ui = panel(page);
    await ui.locator('details.config > summary').click();
    const jobs = ui.getByLabel('配法職業', { exact: true });
    assert.equal(await jobs.locator('option').count(), 17);
    await jobs.selectOption('煉獄巫師');
    assert.match(await ui.locator('#farm-job-change-hint').textContent(), /轉職卡/u);
    assert.equal(await ui.locator('#farm-job-change-hint').isVisible(), true);
    await ui.locator('details.config > summary').click();

    await enter(page, { stage: null, job: '英雄', field: firstMaze, cards: false });
    await start(page).filter({ hasText: '接續本場' }).waitFor();
    assert.equal(await confirmSolo(page).isVisible(), false);
    await start(page).evaluate(button => button.click());
    assert.equal(await moveCount(page), 0);
    await start(page).click();
    await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 3800 });
    await page.keyboard.press('F8');
    const moves = await moveCount(page);
    assert.deepEqual((await fieldState(page)).held, []);
    await start(page).evaluate(button => button.click());
    await page.waitForTimeout(550);
    assert.equal(await moveCount(page), moves);
    await start(page).click();
    await near(page, -2400, 2740, 160);
  }, { autoResume: false });
  console.log('未見出發且關閉自動接續時可手動接手，使用實際職業，F8 後照常手動接續');
}

async function verifyRunningConfirmation(browser) {
  await withPage(browser, async page => {
    await enter(page, { stage: null, job: '箭神', intro: '闇黑龍王', hint: '', cards: false,
      field: { ...firstMaze, hideTerrain: true } });
    await page.evaluate(() => raidFixture.cards('選一個起手技能', [{ name: '究極突刺' }, { name: '鳳凰' }]));
    await page.locator('#events').filter({ hasText: '自動 鳳凰' }).waitFor({ timeout: 3200 });
    await status(page).filter({ hasText: /闇黑龍王 · 箭神 · 自動選卡中/u }).waitFor({ timeout: 2400 });
    await page.evaluate(() => challengeFixture.announcement('頭顱甦醒中…'));
    assert.equal(await confirmSolo(page).isVisible(), false);
    assert.equal(await start(page).textContent(), '自動選卡中');
    assert.equal(await moveCount(page), 0);

    await page.evaluate(() => { document.querySelector('.ix-mini').hidden = true; });
    await setField(page, { hint: '迷宮室 1／3　鑰匙龍還在　剩 7 隻' });
    await status(page).filter({ hasText: /等待.*小地圖/u }).waitFor({ timeout: 2200 });
    assert.equal(await moveCount(page), 0);
    await page.evaluate(() => { document.querySelector('.ix-mini').hidden = false; });
    await status(page).filter({ hasText: /等待.*小地圖/u }).waitFor({ timeout: 2200 });
    assert.equal(await moveCount(page), 0);
    await setField(page, { hideTerrain: false });
    await near(page, -2400, 2740, 160);
  }, { raidPlanJob: '英雄', plans: { 英雄: { opening: '究極突刺' }, 箭神: { opening: '鳳凰' } } });
  console.log('箭神可自動選卡，未有進度或小地圖保持停步，兩者到位後自動走位');
}

const showDragonJobSources = (page, signals) => page.evaluate(({ skills, damage, display }) => {
  const hud = document.querySelector('#hud .ih');
  if (skills) {
    hud.querySelector('.ih-skills').innerHTML = skills.map(skill =>
      `<div class="ih-slot"><img class="ih-ico" alt="${skill}" width="20" height="20"></div>`).join('');
  }
  if (damage) {
    hud.querySelector('.ix-dmg')?.remove();
    hud.insertAdjacentHTML('beforeend', '<div class="ix-dmg"><div class="ls">' +
      damage.map(skill => `<div class="r"><span>${skill}</span><span>7,000</span></div>`).join('') + '</div></div>');
  }
  if (display) document.querySelector('#hud .oh-status > .jb').textContent = display;
}, signals);

const dragonJobPlans = { 英雄: { opening: '究極突刺' }, 箭神: { opening: '鳳凰' } };

async function verifyDragonJobSources(browser, source) {
  const fromRoom = source === 'room';
  const mixed = source === 'mixed';
  await withPage(browser, async page => {
    await enter(page, { ...(fromRoom ? {} : { stage: null }), job: '箭神', liveJob: '', cards: false, field: firstMaze });
    const skills = fromRoom || mixed ? ['暴風神射', '究極突刺'] : ['暴風神射'];
    await showDragonJobSources(page, { skills, damage: ['四連箭', '究極突刺'] });
    if (!mixed) {
      await page.evaluate(() => raidFixture.cards('選一個起手技能', [{ name: '究極突刺' }, { name: '鳳凰' }]));
      await page.locator('#events').filter({ hasText: '自動 鳳凰' }).waitFor({ timeout: 2800 });
    }
    if (mixed) {
      assert.equal(await moveCount(page), 0);
      await confirmSolo(page).waitFor({ timeout: 1500 });
      const help = await panel(page).locator('#farm-pinkbean-confirm-help').textContent();
      assert.match(help, /核對.*面板「箭神」/u);
      await confirmSolo(page).click();
    } else assert.equal(await confirmSolo(page).isVisible(), false);
    await near(page, -2400, 2740, 160, 4800);
    assert.equal(await start(page).textContent(), '自動戰鬥中');
  }, { raidPlanJob: mixed ? '箭神' : '英雄', plans: dragonJobPlans });
  console.log(`龍王本人配法通過 ${source} 的職業回放`);
}

async function verifyDragonJobRecovery(browser) {
  await withPage(browser, async page => {
    await enter(page, { job: '箭神', liveJob: '英雄', cards: false, field: firstMaze });
    await status(page).filter({ hasText: /出發房間.*箭神.*戰鬥職業欄.*英雄/u }).waitFor({ timeout: 1800 });
    assert.equal(await confirmSolo(page).isVisible(), false, '仍在的明文衝突不得由面板覆蓋');
    assert.equal(await moveCount(page), 0);
    await showDragonJobSources(page, { display: '箭神' });
    assert.equal(await confirmSolo(page).isVisible(), false);
    await near(page, -2400, 2740, 160, 4800);
  }, { raidPlanJob: '英雄', plans: dragonJobPlans });

  await withPage(browser, async page => {
    await enter(page, { stage: null, job: '箭神', liveJob: '', cards: false, field: { ...firstMaze, speed: 0 } });
    await confirmSolo(page).click();
    await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 3400 });
    const moves = await moveCount(page);
    await showDragonJobSources(page, { skills: ['暴風神射'] });
    await page.waitForTimeout(1000);
    assert.ok(await moveCount(page) > moves, '晚到的本人技能可更正面板選擇並恢復走位');
    assert.equal(await confirmSolo(page).isVisible(), false);
  }, { raidPlanJob: '英雄', plans: dragonJobPlans });
  console.log('房間與戰鬥明文矛盾持續時不走位，直到可核對實際職業');
}

async function verifyDragonJobBoundaries(browser) {
  await withPage(browser, async page => {
    await enter(page, { job: '箭神', liveJob: '', cards: false, field: firstMaze });
    await showDragonJobSources(page, { skills: ['究極突刺'] });
    await status(page).filter({ hasText: /出發房間.*箭神.*主動技能.*英雄/u }).waitFor({ timeout: 1800 });
    assert.equal(await confirmSolo(page).isVisible(), false);
    await page.evaluate(() => challengeFixture.announcement('闇黑龍王・困難'));
    await status(page).filter({ hasText: '難度或倍率與單人普通不符' }).waitFor({ timeout: 1800 });
    await showDragonJobSources(page, { skills: ['暴風神射'] });
    await page.evaluate(() => challengeFixture.announcement(''));
    await page.waitForTimeout(400);
    assert.match(await status(page).textContent(), /難度或倍率與單人普通不符/u);
    assert.equal(await confirmSolo(page).isVisible(), false, '職業恢復後仍保留本場已知的難度反證');
    assert.equal(await moveCount(page), 0);
  });

  await withPage(browser, async page => {
    const help = panel(page).locator('#farm-pinkbean-confirm-help');
    await enter(page, { stage: null, job: '英雄', cards: false, field: { ...firstMaze, hideTerrain: true } });
    await status(page).filter({ hasText: /英雄 · 自動選卡中/u }).waitFor({ timeout: 1800 });
    await page.evaluate(() => document.querySelector('#hud .oh-status').remove());
    await showDragonJobSources(page, { skills: ['暴風神射'] });
    await status(page).filter({ hasText: /箭神 · 自動選卡中/u }).waitFor({ timeout: 1800 });

    await showDragonJobSources(page, { skills: ['暴風神射', '三飛閃'] });
    await status(page).filter({ hasText: /主動技能.*箭神.*夜使者.*先按 F8/u }).waitFor({ timeout: 1800 });
    assert.equal(await confirmSolo(page).isVisible(), false, '面板英雄不在候選，無法確認');
    await page.keyboard.press('F8');
    await panel(page).locator('details.config > summary').click();
    await panel(page).getByLabel('配法職業', { exact: true }).selectOption('箭神');
    await setField(page, { hideTerrain: false });
    await help.filter({ hasText: /核對.*面板「箭神」/u }).waitFor({ timeout: 1800 });
    assert.equal(await moveCount(page), 0);
    await confirmSolo(page).click();
    await near(page, -2400, 2740, 160, 4800);
  }, { raidPlanJob: '英雄', plans: dragonJobPlans });
  console.log('獨立保留難度反證，舊明文消失後依本人技能，混合時 F8 核對面板再確認');
}

async function verifyHudRefresh(browser) {
  await withPage(browser, async page => {
    await enter(page, { stage: null, job: '箭神', field: { ...firstMaze, speed: 0 }, cards: false });
    await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 3800 });
    await page.evaluate(() => {
      const announcement = document.querySelector('.ix-ann');
      announcement.hidden = false;
      announcement.querySelector('.ix-ann-in').className = 'ix-ann-in intro';
      announcement.querySelector('span').textContent = '闇黑龍王';
    });
    await page.waitForTimeout(400);
    assert.equal(await start(page).textContent(), '自動戰鬥中', '同場首次片頭晚到時保留確認');
    await page.evaluate(() => {
      const progress = document.querySelector('.ih-next');
      const replacement = progress.cloneNode(true);
      replacement.textContent = '迷宮室 1／3　鑰匙龍還在　剩 6 隻　暈眩 1';
      progress.replaceWith(replacement);
    });
    // 等助手在保有原小地圖時讀到新進度，再重繪第二個節點。
    await page.waitForTimeout(400);
    assert.equal(await start(page).textContent(), '自動戰鬥中');
    await page.evaluate(() => {
      const canvas = document.querySelector('.ix-mini canvas');
      const replacement = canvas.cloneNode();
      replacement.getContext('2d').drawImage(canvas, 0, 0);
      canvas.replaceWith(replacement);
    });
    await page.waitForTimeout(600);
    assert.equal(await start(page).textContent(), '自動戰鬥中', await status(page).textContent());
    assert.equal(await confirmSolo(page).isVisible(), false, '同場兩項接續重繪後不重問確認');
  });
  console.log('先更新龍王進度再重繪小地圖，保留同場的本人確認資格');
}

async function verifySoloLimits(browser) {
  const reasons = { difficulty: '難度或倍率與單人普通不符', teammate: null, identity: '職業資訊矛盾',
    'party-room': null, loader: null, 'loader-job': /出發房間.*拳霸.*讀取畫面.*英雄/u };
  for (const blocked of Object.keys(reasons)) {
    await withPage(browser, async page => {
      const room = { stage: blocked === 'difficulty' ? '闇黑龍王・普通 × 2' : undefined,
        solo: blocked !== 'party-room' };
      await prepareRoom(page, room);
      if (blocked === 'teammate') await page.evaluate(() => document.querySelector('.cv-cards').insertAdjacentHTML('beforeend',
        '<button data-who="member" hidden>其他隊員</button>'));
      const cannotDepart = ['difficulty', 'party-room'].includes(blocked);
      const expected = cannotDepart ? '等待手動進場' : '開始';
      await start(page).filter({ hasText: expected }).waitFor({ timeout: 2500 });
      if (cannotDepart) {
        await start(page).click();
        assert.equal(await log(page), '');
      }
      await page.locator('.cv-go').click();
      if (blocked === 'loader' || blocked === 'loader-job') {
        await page.evaluate(blocked => {
          raidFixture.loading('暗黑龍王洞穴・普通', blocked === 'loader-job' ? '英雄' : '拳霸', true);
          if (blocked === 'loader-job') document.querySelector('.cv-lcards .pc:not(:has(.pc-you))').remove();
        }, blocked);
        await status(page).filter({ hasText: '正在讀取' }).waitFor({ timeout: 2300 });
      }
      await enter(page, { stage: null, liveJob: blocked === 'identity' ? '英雄' : '拳霸', cards: false, field: firstMaze });
      if (!reasons[blocked]) {
        await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 2300 });
        assert.equal(await confirmSolo(page).isVisible(), false);
        return;
      }
      await status(page).filter({ hasText: reasons[blocked] }).waitFor({ timeout: 2300 });
      await page.waitForTimeout(550);
      assert.equal(await confirmSolo(page).isVisible(), false, `${blocked} 不得提供確認按鈕`);
      assert.equal(await moveCount(page), 0, `${blocked} 不得走位`);
    });
  }
  await withPage(browser, async page => {
    await enter(page, { load: true, job: '箭神', hint: openGate, cards: false, field: { ...firstMaze, hideTerrain: true } });
    await status(page).filter({ hasText: '等待辨識本場龍王畫面' }).waitFor({ timeout: 2300 });
    assert.equal(await confirmSolo(page).isVisible(), false, '讀取頁及通用門提示不足以辨識當場');
    await page.evaluate(() => challengeFixture.announcement('闇黑龍王・混沌 ×2'));
    await status(page).filter({ hasText: reasons.difficulty }).waitFor({ timeout: 2300 });
    await setField(page, { hint: '迷宮室 1／3　鑰匙龍還在　剩 7 隻', hideTerrain: false });
    assert.equal(await confirmSolo(page).isVisible(), false, '明確難度矛盾出現後不得提供確認');
    assert.equal(await moveCount(page), 0);
  });
  await withPage(browser, async page => {
    await enter(page, { cards: false, field: { ...firstMaze, speed: 0 } });
    await page.evaluate(() => challengeFixture.onMove(() => {
      const hud = document.querySelector('#hud .ih');
      if (!hud.querySelector('.ix-comm')) hud.insertAdjacentHTML('beforeend', '<div class="ix-comm" hidden></div>');
    }));
    await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 4000 });
    await page.waitForFunction(() => document.querySelector('#hud .ix-comm'));
    assert.equal(await start(page).textContent(), '自動戰鬥中');
    await page.evaluate(() => document.querySelector('.ix-comm').remove());
    await page.keyboard.press('F8');
    const moves = await moveCount(page);
    await page.waitForTimeout(650);
    assert.equal(await confirmSolo(page).isVisible(), false);
    assert.equal(await moveCount(page), moves);
  });
  console.log('房間副標限制代按，成員及通訊不阻擋場內；難度與職業矛盾仍停步');
}

async function verifyReplacedScene(browser) {
  for (const recording of [false, true]) {
    await withPage(browser, async page => {
      const ui = panel(page);
      await enter(page, { job: '箭神', hint: '迷宮室 2／3　鑰匙龍還在　剩 7 隻', cards: false,
        field: { player: { x: 0, y: 3090 }, size: 'large', speed: 0 } });
      await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 4000 });
      if (recording) {
        await page.keyboard.press('F8');
        await ui.locator('#farm-horntail-coordinates > summary').click();
        await ui.locator('#farm-horntail-record-stand').click();
      }
      await page.evaluate(({ field }) => {
        const hud = document.querySelector('#hud .ih');
        document.getElementById('events').textContent = '';
        challengeFixture.battle('horntail', { ...field, job: '箭神', intro: '闇黑龍王',
          hint: '迷宮室 1／3　鑰匙龍還在　剩 12 隻', size: 'large', speed: 0 });
        const fresh = document.querySelector('#hud .ih');
        hud.replaceChildren(...fresh.childNodes);
        fresh.replaceWith(hud);
      }, { field: firstMaze });
      await page.waitForTimeout(1250);
      assert.equal(await moveCount(page), 0, '同一 HUD 裡的新戰鬥不得沿用上一場的走位資格');
      assert.deepEqual((await fieldState(page)).held, []);
      assert.equal(await ui.locator('#farm-horntail-gate').isVisible(), false);
      assert.equal(await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('tuohuang-horntail-point-v1:'))), false);
      if (recording) assert.match(await ui.locator('#farm-horntail-record-status').textContent(), /座標未儲存/u);
      await start(page).click();
      await page.locator('#events').filter({ hasText: '自動 keydown Arrow' }).waitFor({ timeout: 4000 });
    });
  }
  console.log('沿用 HUD 外殼的新戰鬥須重新確認，阻止前場走位及採樣接續把方向鍵帶入新場');
}

async function verifySlowGates(browser) {
  await withPage(browser, async page => {
    await enter(page, { stage: null, liveJob: '暗影神偷', hint: openGate, cards: false,
      field: { player: { x: -2410, y: 3180 }, speed: 100, size: 'normal', zoomControls: {} } });
    await page.evaluate(() => {
      const hud = document.querySelector('#hud .ih');
      hud.insertAdjacentHTML('beforeend', '<div class="ix-comm" hidden></div>');
      hud.querySelector('.ix-mini').classList.add('tap');
    });
    const destination = { x: 0, y: 3260 };
    await setField(page, { gate: { x: -2400, y: 2520, destination } });
    await page.locator('#events').filter({ hasText: '自動 keydown ArrowUp' }).waitFor({ timeout: 7500 });
    await warpCount(page, 1, 10000);
    await page.waitForTimeout(720);
    const landed = await fieldState(page);
    assert.equal(landed.blocked, 0);
    assert.equal(landed.postWarpPulses, 0);
    assert.deepEqual(landed.held, []);
    assert.ok(Math.hypot(landed.player.x - destination.x, landed.player.y - destination.y) < 70);
  });

  await withPage(browser, async page => {
    await enter(page, { hint: openGate, cards: false,
      field: { player: { x: -2410, y: 3180 }, speed: 100, size: 'normal', zoomControls: {} } });
    await page.waitForFunction(() => challengeFixture.state().player.y < 2900, null, { timeout: 7500 });
    await setField(page, { speed: 0 });
    await page.waitForTimeout(560);
    const stopped = await fieldState(page);
    assert.deepEqual(stopped.held, []);
    const moves = await moveCount(page);
    await page.waitForTimeout(800);
    assert.deepEqual(await fieldState(page), stopped);
    assert.equal(await moveCount(page), moves);
  });
  console.log('低速龍王可穿過樹門、落地不追舊門，白點凍結仍放鍵');
}

(async () => {
  const scenarios = { room: verifyRoomStart, 'immediate-room-resume': verifyImmediateRoomResume,
    confirmation: verifyConfirmation, 'running-confirmation': verifyRunningConfirmation,
    'job-room': browser => verifyDragonJobSources(browser, 'room'), 'job-skills': browser => verifyDragonJobSources(browser, 'skills'),
    'job-mixed': browser => verifyDragonJobSources(browser, 'mixed'), 'job-recovery': verifyDragonJobRecovery, 'job-boundaries': verifyDragonJobBoundaries,
    guards: verifySoloLimits, 'hud-refresh': verifyHudRefresh, 'replaced-scene': verifyReplacedScene,
    zoom: verifyEntryZoom, maze: verifyMaze, 'fast-gates': verifyFastGates, 'slow-gates': verifySlowGates, marker: verifyGateMarker,
    recording: verifyRecording, 'recorded-route': verifyRecordedRoute, 'recording-guards': verifyRecordingGuards,
    light: browser => verifyPath(browser, -1), dark: browser => verifyPath(browser, 1), boss: verifyBoss };
  const selected = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    args: ['--disable-background-networking'] });
  try {
    for (const name of selected.length ? selected : Object.keys(scenarios)) {
      assert.ok(scenarios[name], `Unknown dragon scenario: ${name}`);
      await scenarios[name](browser);
    }
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
