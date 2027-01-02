'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'challenge-fixture.html')).href + '?case=camp';
const prefix = 'tuohuang-zakum-point-v1:';
const panel = page => page.locator('#tuohuang-farm-controls');
const details = page => panel(page).locator('#farm-zakum-coordinates');
const useCoordinates = page => details(page).getByRole('checkbox', { name: '使用炎魔自訂座標' });
const location = page => details(page).locator('#farm-zakum-world-position');
const outcome = page => details(page).locator('#farm-zakum-record-status');
const record = (page, kind) => details(page).getByRole('button', { name: kind, exact: true });
const saved = page => details(page).getByLabel('已保存的座標');
const runStatus = page => panel(page).locator('#farm-run-status');
const preferences = page => page.evaluate(() => localStorage.getItem('tuohuang-farm-settings'));
const points = page => page.evaluate(prefix => Object.fromEntries(Object.keys(localStorage)
  .filter(key => key.startsWith(prefix)).map(key => [key.slice(prefix.length), JSON.parse(localStorage.getItem(key))])), prefix);
const hint = '第 1 關：剩 3 隻';
const target = { type: 'elite', x: 270, y: 2430 };
const spawn = { x: -435, y: 2430 };

async function withPage(browser, check, mode = 'zakum-battle', deviceScaleFactor = 1, initScript) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 }, deviceScaleFactor });
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(mode => {
      const key = 'tuohuang-farm-settings';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ mode, job: '英雄', autoResume: true }));
    }, mode);
    if (initScript) await page.addInitScript(initScript);
    await page.goto(fixture);
    await panel(page).waitFor();
    await check(page);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(await runStatus(page).textContent(), await location(page).textContent(), await outcome(page).textContent(),
      await page.evaluate(() => challengeFixture.state()), errors);
    throw error;
  } finally {
    await page.close();
  }
}

async function enter(page, { manualResume = false, ...options } = {}) {
  await page.evaluate(({ target, spawn, hint, options }) => {
    window.routeKeys = [];
    if (!window.routeCapture) {
      window.routeCapture = true;
      for (const type of ['keydown', 'keyup']) document.addEventListener(type, event => {
        if (!event.isTrusted && event.code.startsWith('Arrow')) {
          window.routeKeys.push({ type, key: event.code, at: performance.now(), player: challengeFixture.state().player });
        }
      });
    }
    challengeFixture.battle('zakum', { intro: '殘暴炎魔', job: '英雄', hint, player: spawn, entities: [target], speed: 0, ...options });
  }, { target, spawn, hint, options });
  if (manualResume) await resume(page);
  await panel(page).locator('#start').getByText('自動戰鬥中').waitFor({ timeout: 3200 });
}

const setField = (page, options) => page.evaluate(options => challengeFixture.update(options), options);
const resume = page => panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
const inspectRoute = page => page.evaluate(() => routeKeys);
const near = (a, b, radius) => a && Math.hypot(a.x - b.x, a.y - b.y) <= radius;
const gateHint = '門開了：往北到試煉洞窟';
const gateWithPotions = {
  player: { x: 0, y: 2390 }, job: '機甲戰神', opened: 1, hint: gateHint, zoom: 3.2, size: 'normal', playerRadius: 2.85,
};
const lowerZoomPotionGate = { ...gateWithPotions, player: { x: 3, y: 2402 }, zoom: 2.4 };
const potionsAt = player => [[-10.1, -2.2], [-3.6, -1.2], [-3, 2], [5.6, -3.1], [2, 6.8], [0, 0]]
  .map(([offsetX, offsetY]) => ({ ...player, type: 'potion', offsetX, offsetY }));
const gatePotions = potionsAt(gateWithPotions.player);

async function enableCoordinates(page) {
  const summary = details(page).locator('summary');
  await summary.click();
  await useCoordinates(page).check();
  await summary.click();
}

async function settledNear(page, point, radius, timeout = 6000) {
  await page.waitForFunction(({ point, radius }) => {
    const { player, held } = challengeFixture.state();
    return player && !held.length && Math.hypot(player.x - point.x, player.y - point.y) <= radius;
  }, { point, radius }, { timeout });
}

async function verifyNorthFirst(browser) {
  for (const upgraded of [false, true]) {
    await withPage(browser, async page => {
      const old = { version: 1, x: -405, y: 2640 };
      if (upgraded) await page.evaluate(({ prefix, old }) => {
        localStorage.setItem(`${prefix}stand:first`, JSON.stringify(old));
      }, { prefix, old });
      await enter(page, { player: upgraded ? spawn : { x: 0, y: 2590 }, entities: upgraded ? [
        { type: 'elite', x: -445, y: 2700 },
      ] : [], zoom: 1.6, size: 'large', speed: 715 });
      await page.waitForFunction(() => routeKeys.some(({ type, key }) => type === 'keydown' && key === 'ArrowUp'));
      await page.waitForFunction(() => {
        const { player, held } = challengeFixture.state();
        return Math.abs(player.x) <= 65 && player.y >= 2150 && player.y <= 2290 && !held.length;
      });
      const keys = await inspectRoute(page);
      assert.ok(keys.every(({ key }) => key !== 'ArrowDown'), '閉門前向北走位，附近出現側怪也不往南追');
      assert.equal((await page.evaluate(() => challengeFixture.state())).blocked, 0, '在閉門的南側安全停步');
      await details(page).locator('summary').click();
      assert.equal(await useCoordinates(page).isChecked(), false);
      assert.deepEqual(await points(page), upgraded ? { 'stand:first': old } : {});
    });
  }
  console.log('空白設定與升級設定都向北靠近第一道門，閉門安全停步並保留舊座標');
}

async function verifyNorthPotionOverlap(browser) {
  const views = [
    [1.25, gateWithPotions],
    [1.25, { ...gateWithPotions, currentPaintScale: true }],
    [1, lowerZoomPotionGate],
  ];
  for (const [deviceScaleFactor, view] of views) {
    await withPage(browser, async page => {
      await enter(page, { ...view, entities: potionsAt(view.player), speed: 715 });
      await runStatus(page).filter({ hasText: '已通過門口' }).waitFor({ timeout: 5200 });
      const steps = (await inspectRoute(page)).filter(({ type }) => type === 'keydown');
      assert.equal(steps[0]?.key, 'ArrowUp');
      const state = await page.evaluate(() => challengeFixture.state());
      assert.ok(state.player.y <= 1735, '越過第一道門進入試煉洞窟');
      assert.deepEqual(state.held, []);
      assert.equal(state.blocked, 0);
    }, 'zakum-battle', deviceScaleFactor);
  }
  console.log('在兩種縮放及繪圖比例下，本人白點疊在多個藥水環上仍可向北走過第一道門');
}

async function verifyNorthExpiredFirstFrame(browser) {
  await withPage(browser, async page => {
    await page.evaluate(() => {
      const status = document.getElementById('tuohuang-farm-controls').shadowRoot.getElementById('farm-run-status');
      const trace = window.northReadDelay = { delayAt: null, delayedFrame: null, freshReadsBeforeKey: 0, messages: [] };
      new MutationObserver(() => trace.messages.push(status.textContent)).observe(status, { childList: true });
      const getImageData = CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData = function (...args) {
        const image = getImageData.apply(this, args);
        if (!this.canvas.isConnected && image.width === 672 && image.height === 528 && trace.delayAt !== null &&
            window.routeKeys.length === 0) trace.freshReadsBeforeKey += 1;
        return image;
      };
    });
    await enter(page, { ...gateWithPotions, entities: gatePotions, speed: 615 });
    await page.waitForFunction(() => northReadDelay.delayedFrame !== null);
    const stale = await page.evaluate(() => northReadDelay.delayedFrame);
    assert.match(stale.status, /等待小地圖中的本人位置更新/u, '延遲落在已可起步的畫格');
    assert.equal(stale.keys, 0, '首步畫格已過期，不能用它發出方向鍵');
    await runStatus(page).filter({ hasText: '已通過門口' }).waitFor({ timeout: 6000 });
    const trace = await page.evaluate(() => northReadDelay);
    assert.ok(trace.freshReadsBeforeKey >= 2, '重新確認穩定位置才起步');
    assert.ok(trace.messages.every(message => !message.includes('走位受阻')), '尚未送鍵的過期畫格不計入走位受阻');
    assert.equal((await inspectRoute(page)).find(({ type }) => type === 'keydown')?.key, 'ArrowUp');
    const state = await page.evaluate(() => challengeFixture.state());
    assert.ok(state.player.y <= 1735);
    assert.deepEqual(state.held, []);
    assert.equal(state.blocked, 0);
  }, 'zakum-battle', 1.25, () => {
    Object.defineProperty(window, 'TuohuangRules', {
      configurable: true,
      set(rules) {
        const delayedRules = Object.freeze({ ...rules, challengeMovement(objective, ...args) {
          const keys = rules.challengeMovement(objective, ...args);
          const trace = window.northReadDelay;
          if (trace && trace.delayAt === null && objective?.reason === 'gate' && keys.includes('ArrowUp')) {
            trace.delayAt = performance.now();
            while (performance.now() - trace.delayAt < 475) { /* 模擬首步前的畫格處理耗時。 */ }
            queueMicrotask(() => {
              const status = document.getElementById('tuohuang-farm-controls').shadowRoot.getElementById('farm-run-status');
              trace.delayedFrame = { keys: window.routeKeys.length, status: status.textContent };
            });
          }
          return keys;
        } });
        Object.defineProperty(window, 'TuohuangRules', { configurable: true, writable: true, value: delayedRules });
      },
    });
  });
  console.log('首步畫格過期先放棄，重新取得穩定白點後向北通過第一道門');
}

async function verifyNorthPotionAmbiguity(browser) {
  await withPage(browser, async page => {
    const { player } = lowerZoomPotionGate;
    await enter(page, { ...lowerZoomPotionGate,
      entities: [...potionsAt(player), { x: 240, y: player.y, type: 'white' }] });
    await page.waitForTimeout(650);
    assert.deepEqual(await inspectRoute(page), [], '可能有兩個人時不可把較清楚的白點當成自己');
    await runStatus(page).filter({ hasText: '等待辨識本人的小地圖位置，已停步' }).waitFor();
  });
  console.log('抗鋸齒白點旁出現另一顆清楚白點時維持停步');
}

async function verifyNorthPotionGuards(browser) {
  await withPage(browser, async page => {
    const { player, playerRadius } = gateWithPotions;
    await enter(page, { ...gateWithPotions, entities: gatePotions });
    await page.waitForFunction(() => challengeFixture.state().held.includes('ArrowUp'));
    await setField(page, { player: null });
    await runStatus(page).filter({ hasText: '等待辨識本人的小地圖位置，已停步' }).waitFor();
    const stopped = await inspectRoute(page);
    assert.equal(stopped.at(-1)?.type, 'keyup', '只剩藥水環時釋放方向鍵');
    assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);

    const uncertainFrames = [
      ['只有藥水環', { player: null }],
      ['只有模糊白點', { player: null, entities: [...gatePotions,
        { ...player, type: 'white', radius: playerRadius, color: 'rgba(255,255,255,.55)' }] }],
      ['同時兩個白點', { player, entities: [...gatePotions, { x: 185, y: player.y, type: 'white' }] }],
    ];
    for (const [message, field] of uncertainFrames) {
      await setField(page, field);
      await page.waitForTimeout(570);
      assert.deepEqual(await inspectRoute(page), stopped, message);
    }

    await page.keyboard.press('F8');
    await setField(page, { player, entities: gatePotions });
    await details(page).locator('summary').click();
    await location(page).filter({ hasText: '可記錄第一道門前路點' }).waitFor();
    await record(page, '記錄門前路點').click();
    await outcome(page).filter({ hasText: '已記錄第一道門前路點' }).waitFor();
    assert.ok(near((await points(page))['gate:gate1'], player, 10), '記點使用本人圓心');
    assert.deepEqual(await inspectRoute(page), stopped, '停止與記點時維持放鍵');
    await details(page).locator('summary').click();
    await setField(page, { speed: 715 });
    await resume(page);
    await runStatus(page).filter({ hasText: '已通過門口' }).waitFor({ timeout: 5200 });
  }, 'zakum-battle', 1.25);
  console.log('定位不明時停步，唯一白點恢復後可記點及接續通過第一道門');
}

async function verifyNorthClearsStalledMob(browser) {
  await withPage(browser, async page => {
    const mob = { type: 'elite', x: -285, y: 2540 };
    await enter(page, { player: { x: 0, y: 2230 }, entities: [mob], zoom: 1.6, size: 'large', speed: 715 });
    await runStatus(page).filter({ hasText: '在北側門前等待開門' }).waitFor();
    await page.waitForTimeout(1450);
    await setField(page, { hint: '第 1 關：剩 2 隻' });
    await page.waitForTimeout(1400);
    assert.deepEqual(await inspectRoute(page), [], '怪數仍在下降時留在門前');
    await settledNear(page, mob, 165);
    assert.equal((await page.evaluate(() => challengeFixture.state())).blocked, 0);
    assert.ok((await inspectRoute(page)).some(({ key }) => key === 'ArrowDown'), '清怪停滯後才折往剩餘目標');
    const engaged = (await inspectRoute(page)).length;
    await page.waitForTimeout(650);
    assert.equal((await inspectRoute(page)).length, engaged, '進入攻擊距離後留在原地清怪');
  });
  console.log('進度更新延續北門等候，停滯才前往剩餘目標並站定');
}

async function passNorthGate(page, opened, hint, exit) {
  const before = await page.evaluate(({ opened, hint }) => {
    const trace = { count: routeKeys.length, held: challengeFixture.state().held };
    challengeFixture.update({ opened, hint });
    return trace;
  }, { opened, hint });
  await page.waitForFunction(count => routeKeys.slice(count).some(({ type, key }) => type === 'keydown' && key === 'ArrowUp'),
    before.count, { timeout: 2600 });
  if (opened === 1) {
    assert.ok(before.held.includes('ArrowDown'), '門打開時仍在追第一關小怪');
    const afterOpening = (await inspectRoute(page)).slice(before.count);
    const released = afterOpening.findIndex(({ type, key }) => type === 'keyup' && key === 'ArrowDown');
    assert.ok(released >= 0 && released < afterOpening.findIndex(({ type }) => type === 'keydown'), '開門先放開追怪方向鍵');
    await page.waitForFunction(() => {
      const { player, held } = challengeFixture.state();
      return player.y < 2050 && player.y > 1800 && held.includes('ArrowUp');
    });
    await page.keyboard.press('F8');
    const stopped = await inspectRoute(page);
    assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);
    await page.waitForTimeout(450);
    assert.deepEqual(await inspectRoute(page), stopped);
    await resume(page);
    await page.waitForFunction(count => routeKeys.slice(count).some(({ type }) => type === 'keydown'), stopped.length);
    assert.equal((await inspectRoute(page))[stopped.length]?.key, 'ArrowUp', '通道中接續仍從目前位置向北');
  }
  await runStatus(page).filter({ hasText: '已通過門口' }).waitFor({ timeout: 6500 });
  const state = await page.evaluate(() => challengeFixture.state());
  assert.ok(state.player.y <= exit + 35);
  assert.deepEqual(state.held, []);
  assert.equal(state.blocked, 0);
  const passed = await inspectRoute(page);
  await page.waitForTimeout(470);
  assert.deepEqual(await inspectRoute(page), passed, '門口提示及前區怪點殘留時停在新區');
}

async function verifyNorthJourney(browser) {
  await withPage(browser, async page => {
    const mob = { type: 'elite', x: -350, y: 2570 };
    await enter(page, { player: { x: 370, y: 2540 }, entities: [mob], zoom: 1.6, size: 'large', speed: 715 });
    await runStatus(page).filter({ hasText: '在北側門前等待開門' }).waitFor({ timeout: 5500 });
    await page.waitForFunction(() => challengeFixture.state().held.includes('ArrowDown'), null, { timeout: 3800 });
    await passNorthGate(page, 1, gateHint, 1700);

    const guard = { type: 'boss', x: 425, y: 1565 };
    await setField(page, { hint: '第 2 關：守關王', entities: [guard] });
    await runStatus(page).filter({ hasText: '在北側門前等待開門' }).waitFor({ timeout: 5500 });
    await settledNear(page, guard, 169, 6200);
    await passNorthGate(page, 2, '門開了：往北到通往殘暴炎魔之門', 865);

    const totems = [[-340, 770], [-180, 895], [185, 875], [355, 740]];
    for (const [index, [x, y]] of totems.entries()) {
      const totem = { type: 'elite', x, y };
      await setField(page, { hint: `封印圖騰 ${index}／4`, entities: [totem] });
      if (index === 0) await runStatus(page).filter({ hasText: '在北側門前等待開門' }).waitFor({ timeout: 5500 });
      await settledNear(page, totem, 166, 6200);
    }
    await passNorthGate(page, 3, '門開了：往北到炎魔祭壇', 110);

    await page.evaluate(() => challengeFixture.announcement('熔岩上漲'));
    await runStatus(page).filter({ hasText: '在石台等待熔岩危險期' }).waitFor({ timeout: 5500 });
    const sheltered = (await page.evaluate(() => challengeFixture.state())).player;
    assert.ok([-1, 1].some(side => near(sheltered, { x: side * 470, y: -250 }, 90) || near(sheltered, { x: side * 330, y: 20 }, 90)));

    const finalBoss = { type: 'boss', x: -420, y: -610 };
    await setField(page, { hint: '', entities: [finalBoss] });
    await page.evaluate(() => challengeFixture.announcement('暴虐炎魔'));
    await settledNear(page, finalBoss, 175, 7500);
    await page.evaluate(() => raidFixture.reward());
    await runStatus(page).filter({ hasText: /結束|通關/u }).waitFor();
    assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);
    assert.equal((await page.evaluate(() => challengeFixture.state())).blocked, 0);
  });
  console.log('依序實走三道門、守關王與四座圖騰，通道可停機接續，進祭壇優先上石台並接近暴虐炎魔');
}

async function verifyNorthPauses(browser) {
  await withPage(browser, async page => {
    await enter(page, { player: { x: 0, y: 2760 }, entities: [], speed: 715 });
    await page.waitForFunction(() => {
      const { player, held } = challengeFixture.state();
      return player.y < 2620 && held.includes('ArrowUp');
    });
    const frozenAt = await page.evaluate(() => {
      challengeFixture.update({ speed: 0 });
      return performance.now();
    });
    await page.waitForFunction(() => challengeFixture.state().held.length === 0);
    const paused = await inspectRoute(page);
    const released = paused.find(({ at, type }) => at >= frozenAt && type === 'keyup');
    assert.ok(released && released.at - frozenAt <= 465, '白點停止更新時按既有時限放鍵');
    await setField(page, { entities: [{ type: 'elite', x: 315, y: 2460 }] });
    await page.waitForTimeout(650);
    assert.deepEqual(await inspectRoute(page), paused, '怪點更新不會重啟凍結中的走位');
    await setField(page, { player: null });
    await page.waitForTimeout(450);
    assert.deepEqual(await inspectRoute(page), paused, '白點消失時仍保持停步');

    await setField(page, { player: { x: 0, y: 2550 }, speed: 715 });
    await page.waitForFunction(() => challengeFixture.state().held.includes('ArrowUp'));
    await page.evaluate(() => raidFixture.cards('本局等級提升！Lv. 2', [{ name: '迴旋斬', disabled: true }]));
    await page.waitForFunction(() => challengeFixture.state().held.length === 0);
    const choosing = await inspectRoute(page);
    await page.waitForTimeout(500);
    assert.deepEqual(await inspectRoute(page), choosing, '選卡畫面停留時不送方向鍵');
    await page.locator('#modal').evaluate(modal => modal.replaceChildren());
    await runStatus(page).filter({ hasText: '在北側門前等待開門' }).waitFor({ timeout: 5500 });
    assert.equal((await page.evaluate(() => challengeFixture.state())).blocked, 0);
  });
  console.log('白點停更與選卡均能放開方向鍵，恢復可操作畫面後向北續走');
}

async function verifyRecording(browser) {
  await withPage(browser, async page => {
    const standing = { x: 130, y: 2440 };
    await enter(page, { player: standing, party: true, zoom: 1.6, size: 'large' });
    await details(page).getByText('炎魔走位座標', { exact: true }).click({ timeout: 2400 });
    const save = record(page, '記錄站位');
    assert.equal(await save.isDisabled(), true, '自動戰鬥中不得記錄');
    await page.keyboard.press('F8');
    const before = await preferences(page);
    const keys = await page.evaluate(() => routeKeys.length);
    await location(page).filter({ hasText: /第一關.*X \d+.*Y \d+.*可記錄/u }).waitFor({ timeout: 2400 });
    await save.evaluate(button => button.click());
    assert.deepEqual(await points(page), {});
    await save.click();
    await outcome(page).filter({ hasText: /已記錄第一關站位/u }).waitFor({ timeout: 2400 });
    const first = (await points(page))['stand:first'];
    assert.equal(first.version, 1);
    assert.ok(Math.hypot(first.x - standing.x, first.y - standing.y) < 24);
    assert.equal(await page.evaluate(() => routeKeys.length), keys);
    assert.deepEqual(await preferences(page), before);

    const totems = { version: 1, x: -150, y: 810 };
    const badVersion = { version: 2, x: 120, y: 1580 };
    const badGeometry = { version: 1, x: 0, y: 815 };
    await page.evaluate(({ prefix, totems, badVersion, badGeometry }) => {
      localStorage.setItem(`${prefix}stand:totems`, JSON.stringify(totems));
      localStorage.setItem(`${prefix}stand:second`, JSON.stringify(badVersion));
      localStorage.setItem(`${prefix}gate:gate1`, JSON.stringify(badGeometry));
      localStorage.setItem(`${prefix}stand:altar`, '{壞資料');
      localStorage.setItem('tuohuang-horntail-point-v1:stand:maze1', JSON.stringify({ version: 1, x: -2325, y: 2760 }));
    }, { prefix, totems, badVersion, badGeometry });
    await page.reload();
    await details(page).locator('summary').click();
    const item = saved(page).getByRole('option', { name: /第一關站位/u });
    assert.equal(await item.count(), 1);
    assert.equal(await saved(page).getByRole('option').count(), 3, '清單只列有效的兩筆炎魔座標和預設項目');
    await saved(page).selectOption('stand:first');
    await record(page, '恢復內建').click();
    await outcome(page).filter({ hasText: /第一關站位已恢復內建/u }).waitFor({ timeout: 2400 });
    const remaining = await page.evaluate(prefix => {
      const read = id => localStorage.getItem(id);
      return [read(`${prefix}stand:first`), read(`${prefix}stand:totems`), read('tuohuang-horntail-point-v1:stand:maze1')];
    }, prefix);
    assert.deepEqual(remaining, [null, JSON.stringify(totems), JSON.stringify({ version: 1, x: -2325, y: 2760 })]);
    assert.deepEqual(await preferences(page), before);
  });
  console.log('炎魔執行中不得記點，F8 後由本人記錄，重整後可逐點還原');
}

async function verifyRecordedRoute(browser) {
  await withPage(browser, async page => {
    const standing = { x: 210, y: 2330 };
    const gatePoint = { x: -180, y: 2290 };
    await enter(page, { player: standing, zoom: 1.6, size: 'large' });
    await page.keyboard.press('F8');
    await details(page).locator('summary').click();
    await location(page).filter({ hasText: /可記錄第一關站位/u }).waitFor({ timeout: 2400 });
    await record(page, '記錄站位').click();
    await outcome(page).filter({ hasText: /已記錄第一關站位/u }).waitFor({ timeout: 2400 });
    await useCoordinates(page).check();
    await setField(page, { player: spawn, speed: 715 });
    await resume(page);
    await settledNear(page, standing, 54);
    assert.equal((await page.evaluate(() => challengeFixture.state())).blocked, 0);

    await page.keyboard.press('F8');
    await setField(page, { opened: 1, hint: gateHint, player: gatePoint, entities: [] });
    await location(page).filter({ hasText: /可記錄第一道門前路點/u }).waitFor({ timeout: 2400 });
    await record(page, '記錄門前路點').click();
    await outcome(page).filter({ hasText: /已記錄第一道門前路點/u }).waitFor({ timeout: 2400 });
    await setField(page, { player: { x: 350, y: 2530 } });
    const beginGate = (await inspectRoute(page)).length;
    await resume(page);
    const exit = { x: 0, y: 1700 };
    await settledNear(page, exit, 60, 8500);
    assert.ok((await inspectRoute(page)).slice(beginGate).some(({ player }) => near(player, gatePoint, 95)), '開門後經過已記的南側路點');
    assert.equal((await page.evaluate(() => challengeFixture.state())).blocked, 0);

    await page.keyboard.press('F8');
    await setField(page, { player: { x: 355, y: 2450 } });
    const afterPassing = (await inspectRoute(page)).length;
    await resume(page);
    await settledNear(page, exit, 60, 6500);
    assert.ok((await inspectRoute(page)).slice(afterPassing).every(({ player }) => !near(player, gatePoint, 95)),
      '同場 F8 後不再次走已通過的路點');

    await page.reload();
    await enter(page, { zoom: 1.6, size: 'large', speed: 715 });
    await settledNear(page, standing, 54);
    await setField(page, { opened: 1, hint: gateHint, player: { x: 355, y: 2450 }, entities: [] });
    const nextGate = (await inspectRoute(page)).length;
    await settledNear(page, exit, 60, 8500);
    assert.ok((await inspectRoute(page)).slice(nextGate).some(({ player }) => near(player, gatePoint, 95)), '新場重新使用路點');

    await page.keyboard.press('F8');
    await details(page).locator('summary').click();
    assert.equal(await useCoordinates(page).isChecked(), true, '明確勾選跨重整保留');
    await useCoordinates(page).uncheck();
    await page.reload();
    await enter(page, { entities: [], zoom: 1.6, size: 'large', speed: 715, manualResume: true });
    await settledNear(page, { x: 0, y: 2230 }, 65);
    assert.equal(Object.keys(await points(page)).length, 2, '取消使用仍保留已記錄的兩個點');
  });
  console.log('炎魔接續與新場先走記錄站位，開門經中繼並向北穿過，同場中繼不重走');
}

async function verifyRecordingGuards(browser) {
  await withPage(browser, async page => {
    const standing = { x: 170, y: 2360 };
    await enter(page, { player: standing, zoom: 1.6, size: 'large' });
    await page.keyboard.press('F8');
    await details(page).locator('summary').click();
    await location(page).filter({ hasText: /可記錄第一關站位/u }).waitFor({ timeout: 2400 });
    await record(page, '記錄站位').click();
    await setField(page, { hint: '第 1 關：剩 2 隻' });
    await outcome(page).filter({ hasText: /已記錄第一關站位/u }).waitFor({ timeout: 2400 });
    const previous = await points(page);

    await record(page, '記錄站位').click();
    await page.locator('.ih-next').evaluate(node => node.replaceWith(node.cloneNode(true)));
    await outcome(page).filter({ hasText: /已改變|資格已變更|進度無法確認/u }).waitFor({ timeout: 2400 });
    assert.deepEqual(await points(page), previous);

    await page.reload();
    await enter(page, { player: standing, zoom: 1.6, size: 'large', manualResume: true });
    await page.keyboard.press('F8');
    await details(page).locator('summary').click();
    await location(page).filter({ hasText: /可記錄第一關站位/u }).waitFor({ timeout: 2400 });
    await record(page, '記錄站位').click();
    await setField(page, { player: null });
    await outcome(page).filter({ hasText: /無法辨識唯一的本人白點/u }).waitFor({ timeout: 2400 });
    assert.deepEqual(await points(page), previous);

    await setField(page, { player: { x: 0, y: 2150 }, opened: 1, hint: gateHint, entities: [] });
    await location(page).filter({ hasText: /離入口約 150 至 500 世界單位/u }).waitFor({ timeout: 2400 });
    assert.equal(await record(page, '記錄門前路點').isDisabled(), true);
    assert.deepEqual(await points(page), previous);

    for (const y of [2040, 1700]) {
      await setField(page, { player: { x: 0, y } });
      await location(page).filter({ hasText: /已進入通道.*等下一階段再記錄/u }).waitFor({ timeout: 2400 });
      assert.equal(await record(page, '記錄門前路點').isDisabled(), true);
      assert.deepEqual(await points(page), previous);
    }
  });
  console.log('炎魔怪數更新可完成採樣，進度節點更換、白點消失與通道入口無法誤寫');
}

async function verifyFallbackAndLava(browser) {
  await withPage(browser, async page => {
    const unreachable = { x: -280, y: 2670 };
    const updated = { x: 215, y: 2350 };
    await page.evaluate(({ prefix, unreachable }) => {
      localStorage.setItem(`${prefix}stand:first`, JSON.stringify({ version: 1, ...unreachable }));
    }, { prefix, unreachable });
    await enableCoordinates(page);
    await enter(page, { zoom: 1.6, size: 'large', speed: 715 });
    await settledNear(page, unreachable, 48);
    await settledNear(page, target, 160);
    assert.deepEqual((await points(page))['stand:first'], { version: 1, ...unreachable });

    await page.keyboard.press('F8');
    await setField(page, { player: spawn });
    const afterFallback = (await inspectRoute(page)).length;
    await resume(page);
    await settledNear(page, target, 160);
    assert.ok((await inspectRoute(page)).slice(afterFallback).every(({ player }) => !near(player, unreachable, 80)),
      '記錄點已判定打不到，同場接續不再回頭嘗試');

    await page.keyboard.press('F8');
    await setField(page, { player: updated });
    await details(page).locator('summary').click();
    await location(page).filter({ hasText: /可記錄第一關站位/u }).waitFor({ timeout: 2400 });
    await record(page, '記錄站位').click();
    await outcome(page).filter({ hasText: /已更新第一關站位/u }).waitFor({ timeout: 2400 });
    await setField(page, { player: spawn });
    await resume(page);
    await settledNear(page, updated, 45);
  });
  await withPage(browser, async page => {
    const standing = { x: 0, y: -330 };
    const body = { x: 0, y: -205, type: 'boss' };
    await page.evaluate(({ prefix, standing }) => {
      localStorage.setItem(`${prefix}stand:altar`, JSON.stringify({ version: 1, ...standing }));
    }, { prefix, standing });
    await enableCoordinates(page);
    await enter(page, { opened: 3, intro: '', hint: '', announcement: '炎魔本體', zoom: 1.6, size: 'large',
      player: { x: -420, y: 110 }, entities: [body], speed: 715 });
    await page.waitForFunction(() => challengeFixture.state().held.length > 0);
    const atLava = await page.evaluate(() => {
      const at = routeKeys.length;
      challengeFixture.update({ entities: [] });
      challengeFixture.announcement('熔岩上漲');
      return at;
    });
    await runStatus(page).filter({ hasText: '在石台等待熔岩危險期' }).waitFor({ timeout: 6000 });
    assert.equal((await inspectRoute(page))[atLava]?.type, 'keyup', '熔岩出現先釋放原方向鍵');
    const { player } = await page.evaluate(() => challengeFixture.state());
    assert.ok([-1, 1].some(side => near(player, { x: side * 470, y: -250 }, 90) || near(player, { x: side * 330, y: 20 }, 90)));

    await page.keyboard.press('F8');
    await details(page).locator('summary').click();
    await location(page).filter({ hasText: '熔岩危險期間無法記錄' }).waitFor({ timeout: 2400 });
    assert.equal(await record(page, '記錄站位').isDisabled(), true);
    assert.deepEqual((await points(page))['stand:altar'], { version: 1, ...standing });
    await page.evaluate(() => challengeFixture.announcement('炎魔本體'));
    await setField(page, { entities: [body] });
    await resume(page);
    await settledNear(page, standing, 49, 13500);
  });
  console.log('無法攻擊時同場跳過原座標，重記後可套用，熔岩先放鍵上石台並暫禁記錄');
}

async function verifyModeIsolation(browser) {
  await withPage(browser, async page => {
    const standing = { x: 210, y: 2330 };
    await page.evaluate(({ prefix, standing }) => {
      localStorage.setItem(`${prefix}stand:first`, JSON.stringify({ version: 1, ...standing }));
    }, { prefix, standing });
    assert.equal(await details(page).isVisible(), false);
    await enter(page, { zoom: 1.6, size: 'large', speed: 715 });
    await settledNear(page, target, 160);
    assert.ok((await inspectRoute(page)).every(({ player }) => !near(player, standing, 68)));
    assert.equal(await details(page).isVisible(), false);
  }, 'challenge-battle');
  console.log('少林寺／炎魔模式維持內建追怪，座標控制不顯示');
}

async function verifyRouteStall(browser) {
  await withPage(browser, async page => {
    const standing = { x: -260, y: 2660 };
    await page.evaluate(({ prefix, standing }) => {
      localStorage.setItem(`${prefix}stand:first`, JSON.stringify({ version: 1, ...standing }));
    }, { prefix, standing });
    await enableCoordinates(page);
    await enter(page, { zoom: 1.6, size: 'large' });
    await page.waitForFunction(() => routeKeys.some(event => event.type === 'keyup'), null, { timeout: 2500 });
    const firstStop = await inspectRoute(page);
    const press = firstStop.find(event => event.type === 'keydown');
    const release = firstStop.find(event => event.type === 'keyup' && event.key === press?.key);
    assert.ok(release && release.at - press.at <= 465, '失去本人位移後在既有上限內放鍵');
    await page.waitForTimeout(1350);
    assert.deepEqual(await inspectRoute(page), firstStop, '位置不更新時，回退也不能觸發新的按鍵');

    await setField(page, { player: { x: -355, y: 2430 }, speed: 715 });
    await settledNear(page, target, 160);
    assert.ok((await inspectRoute(page)).slice(firstStop.length).every(({ player }) => !near(player, standing, 80)),
      '白點更新後，略過受阻站位並直接追怪');
    assert.deepEqual((await points(page))['stand:first'], { version: 1, ...standing });
  });
  console.log('自訂路線受阻正常放鍵，白點未更新不重按，位置更新後走內建路線');
}

async function verifyRouteStallWithTargetChange(browser) {
  await withPage(browser, async page => {
    const standing = { version: 1, x: 166, y: 2388 };
    const player = { x: -380, y: 2430 };
    const hint = '第 1 關：剩 55 隻　增援還有 84 隻';
    await page.evaluate(({ prefix, standing }) => {
      localStorage.setItem(`${prefix}stand:first`, JSON.stringify(standing));
    }, { prefix, standing });
    await enableCoordinates(page);
    await enter(page, { player, hint, zoom: 1.6, size: 'large', entities: [{ type: 'elite', x: 160, y: 2520 }] });
    await page.waitForFunction(() => challengeFixture.state().held.includes('ArrowRight'), null, { timeout: 3000 });
    await page.waitForTimeout(870);
    const frozen = await inspectRoute(page);
    assert.deepEqual(await page.evaluate(() => challengeFixture.state().held), []);
    await setField(page, { entities: [{ type: 'elite', x: 225, y: 2630 }] });
    await page.waitForTimeout(1480);
    assert.deepEqual(await inspectRoute(page), frozen, '換怪不准再次操作沒有更新的白點');
    assert.deepEqual(await page.evaluate(() => challengeFixture.state().player), player);

    await setField(page, { player: { x: -298, y: 2440 }, entities: [{ type: 'elite', x: -450, y: 2590 }], speed: 605 });
    await page.waitForFunction(count => routeKeys.slice(count).some(event => event.type === 'keydown'), frozen.length, { timeout: 3500 });
    const firstStep = (await inspectRoute(page)).slice(frozen.length).find(event => event.type === 'keydown');
    assert.equal(firstStep?.key, 'ArrowLeft', '本人位置更新後第一步應朝內建追怪方向');
    assert.deepEqual((await points(page))['stand:first'], standing);
  });
  console.log('白點凍結時換怪不會重按，白點恢復後首步轉向內建目標');
}

async function verifyAltarFallbackAtSmallMinimap(browser) {
  await withPage(browser, async page => {
    const standing = { version: 1, x: -89, y: -200 };
    const stoppingPoint = { x: -93.13010154361224, y: -193.17939845638796 };
    const boss = { type: 'boss', x: 0, y: -342 };
    await page.evaluate(({ prefix, standing, stoppingPoint }) => {
      localStorage.setItem(`${prefix}stand:altar`, JSON.stringify(standing));
      const status = document.getElementById('tuohuang-farm-controls').shadowRoot.getElementById('farm-run-status');
      window.approachingSavedStand = false;
      new MutationObserver(() => {
        if (status.textContent.includes('前往炎魔的記錄站位')) window.approachingSavedStand = true;
      }).observe(status, { childList: true });
      document.addEventListener('keydown', function moveToStand(event) {
        if (event.isTrusted || !event.code.startsWith('Arrow')) return;
        document.removeEventListener('keydown', moveToStand);
        setTimeout(() => challengeFixture.update({ player: stoppingPoint }), 95);
      });
    }, { prefix, standing, stoppingPoint });
    await enableCoordinates(page);
    await enter(page, { opened: 3, intro: '', hint: '', announcement: '炎魔本體', job: '暗影神偷', zoom: 1,
      player: { x: -158.7, y: -127.6 }, entities: [boss] });
    await settledNear(page, stoppingPoint, 1, 3000);
    assert.equal(await page.evaluate(() => approachingSavedStand), true, '確實先前往記錄的祭壇站位');
    assert.ok(!near((await page.evaluate(() => challengeFixture.state())).player, boss, 175), '已到記錄站位但仍在攻擊距離外');
    await setField(page, { speed: 605 });
    await settledNear(page, boss, 175, 3500);
    assert.deepEqual((await points(page))['stand:altar'], standing);
  });
  console.log('小地圖的祭壇舊紅點偏移時，回退能繼續接近目前首領位置');
}

async function verifyFallbackWithoutVisibleProgress(browser) {
  await withPage(browser, async page => {
    const standing = { version: 1, x: -197, y: 1550 };
    const boss = { type: 'boss', x: -197, y: 1428 };
    await page.evaluate(({ prefix, standing }) => {
      localStorage.setItem(`${prefix}stand:second`, JSON.stringify(standing));
    }, { prefix, standing });
    await enableCoordinates(page);
    await enter(page, { opened: 1, hint: '第 2 關：守關王', player: { x: 405, y: 1545 }, entities: [boss],
      zoom: 1.6, size: 'large', speed: 600 });
    await settledNear(page, standing, 55);
    await runStatus(page).filter({ hasText: '已到記錄站位' }).waitFor();
    assert.equal(await page.locator('.ih-boss-p:visible').count(), 0);
    const before = await inspectRoute(page);
    const builtIn = runStatus(page).filter({ hasText: '接近敵人，站定施放技能' });
    await builtIn.waitFor({ timeout: 6400 });
    assert.deepEqual(await inspectRoute(page), before, '已在內建攻擊範圍內，回退時不按方向鍵');

    await page.keyboard.press('F8');
    const resumedAt = { x: -91, y: 1380 };
    await setField(page, { player: resumedAt });
    await resume(page);
    await builtIn.waitFor();
    await page.waitForTimeout(500);
    assert.deepEqual(await inspectRoute(page), before, 'F8 接續後仍略過同一記錄站位');
    assert.deepEqual(await page.evaluate(() => challengeFixture.state().player), resumedAt);

    const newBoss = { type: 'boss', x: 403, y: 1540 };
    await setField(page, { entities: [newBoss] });
    await settledNear(page, newBoss, 171);
    assert.deepEqual((await points(page))['stand:second'], standing);
  });
  console.log('沒有可讀怪數或血量也會退回內建，接續同場保留略過結果');
}

const scenarios = { 'north-first': verifyNorthFirst, 'north-stalled': verifyNorthClearsStalledMob, 'north-journey': verifyNorthJourney,
  'north-pauses': verifyNorthPauses, 'north-potion-overlap': verifyNorthPotionOverlap, 'north-potion-guards': verifyNorthPotionGuards,
  'north-potion-ambiguity': verifyNorthPotionAmbiguity, 'north-expired-first-frame': verifyNorthExpiredFirstFrame,
  recording: verifyRecording, 'recording-guards': verifyRecordingGuards, 'recorded-route': verifyRecordedRoute,
  'fallback-lava': verifyFallbackAndLava, 'mode-isolation': verifyModeIsolation, 'route-stall': verifyRouteStall,
  'route-stall-target-change': verifyRouteStallWithTargetChange, 'altar-fallback-small-minimap': verifyAltarFallbackAtSmallMinimap,
  'unreadable-progress': verifyFallbackWithoutVisibleProgress };
(async () => {
  const requested = process.argv.slice(2);
  const names = requested.length ? requested : Object.keys(scenarios);
  for (const name of names) assert.ok(scenarios[name], `未知測試情境 ${name}`);
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    args: ['--disable-background-networking'] });
  try {
    for (const name of names) await scenarios[name](browser);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
