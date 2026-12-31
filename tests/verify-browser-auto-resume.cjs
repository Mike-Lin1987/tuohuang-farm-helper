'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(path.join(__dirname, 'browser-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const events = page => page.locator('#events');
const gameButton = (page, name) => page.locator('#app').getByRole('button', { name, exact: true });
const control = (page, name) => page.getByRole('button', { name, exact: true });
async function wait(page, selector, pattern, timeout = 15000) {
  try {
    await page.waitForFunction(
      ({ selector, pattern }) => new RegExp(pattern, 'u').test(
        (document.getElementById('tuohuang-farm-controls')?.shadowRoot?.querySelector(selector) ??
          document.querySelector(selector))?.textContent ?? ''),
      { selector, pattern: pattern.source }, { timeout });
  } catch (error) {
    console.error(await page.evaluate(() => ({
      hidden: document.hidden, focused: document.hasFocus(),
      layers: [...document.querySelectorAll('#modal > *,#windows > *')].map(layer => layer.className),
      samples: [...document.querySelectorAll('.ix-mini canvas,#gl,.ic-card')].map(element => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return [element.outerHTML.slice(0, 100), rect.toJSON(), hit?.outerHTML.slice(0, 100)];
      }),
    })));
    throw new Error(`等待 ${pattern} 時，狀態與事件為:\n${await text(status(page))}\n${await text(events(page))}`, { cause: error });
  }
}
const click = (page, name) => control(page, name).click();
const text = selector => selector.textContent();
const quiet = page => page.waitForTimeout(800);
const battleControls = page => page.locator('.fixture-battle-controls');
const directionPresses = async page => Number(await battleControls(page).getAttribute('data-direction-presses'));
const missingPosition = /等待重新辨識小地圖位置/u;

async function expectStoppedMovement(page, round, duration = 3200) {
  await page.waitForFunction(() => !document.querySelector('.fixture-battle-controls').dataset.directions);
  const presses = await directionPresses(page);
  await page.waitForTimeout(duration);
  const currentStatus = await text(status(page));
  assert.ok(currentStatus.startsWith(`${round} 場 · `), currentStatus);
  assert.match(currentStatus, missingPosition, currentStatus);
  assert.equal(await panel(page).locator('#stop').isEnabled(), true);
  assert.equal(await directionPresses(page), presses, '白點未確認期間不能再按方向鍵');
}

async function launchManually(page) {
  await gameButton(page, '出發拓荒').click();
  await gameButton(page, '出發').click();
}

async function open(browser, suffix, viewport = { width: 1100, height: 1250 }) {
  const context = await browser.newContext({ viewport });
  context.setDefaultTimeout(10000);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${fixture}?${suffix}`);
  return { context, page, errors };
}

async function verifyCardExposureOnNarrowResume(browser) {
  const { page, context, errors } = await open(browser,
    'standing-trial=1&standing-edge=1&start-map=結冰的平原II', { width: 768, height: 920 });
  const autoResume = panel(page).getByLabel('自動接續本場');
  await autoResume.uncheck();
  await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
  await panel(page).getByLabel('走位模式').selectOption('stationary-pickup');
  await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
  await launchManually(page);
  const centerHit = await page.locator('#modal button.ic-card').evaluate(card => {
    const { left, top, width, height } = card.getBoundingClientRect();
    const currentHit = document.elementFromPoint(left + width / 2, top + height / 2)?.id;
    const mask = document.createElement('div');
    mask.id = 'fixture-game-mask';
    Object.assign(mask.style, { position: 'fixed', left: `${left}px`, top: `${top}px`,
      width: `${width}px`, height: `${height}px`, background: '#0008', zIndex: '2147483647' });
    document.getElementById('app').append(mask);
    return currentHit;
  });
  assert.equal(centerHit, 'tuohuang-farm-controls', '牌心應落在助手面板下方');
  await autoResume.evaluate(toggle => toggle.click());
  await quiet(page);
  assert.doesNotMatch(await text(events(page)), /選擇/u, '遊戲遮罩蓋牌期間不能選卡');
  assert.equal(await panel(page).locator('#start').isEnabled(), true);
  await page.locator('#fixture-game-mask').evaluate(mask => mask.remove());
  await wait(page, '#events', /選擇 迴旋斬/u);
  assert.deepEqual(errors, []);
  await context.close();
}

async function verifyOverlappingCardsOnResume(browser) {
  const { page, context, errors } = await open(browser, 'auto-resume-trial=opening');
  const autoResume = panel(page).getByLabel('自動接續本場');
  await autoResume.uncheck();
  await launchManually(page);
  await page.locator('#modal button.ic-card').evaluate(card => {
    const previous = card.closest('#modal > *').cloneNode(true);
    previous.id = 'fixture-previous-hand';
    previous.querySelector('.ic-name').textContent = '舊牌窗技能';
    previous.querySelector('button.ic-card').addEventListener('click', () => {
      document.getElementById('events').textContent += '\n選擇 舊牌窗技能\n';
    });
    document.getElementById('modal').prepend(previous);
  });
  await autoResume.check();
  await quiet(page);
  const transitionStatus = await text(status(page));
  assert.doesNotMatch(transitionStatus, /已停止/u, transitionStatus);
  assert.equal(await panel(page).locator('#start').isEnabled(), true);
  assert.equal(await panel(page).locator('#stop').isEnabled(), true);
  assert.doesNotMatch(await text(events(page)), /選擇/u);

  await page.locator('#fixture-previous-hand').evaluate(previous => previous.remove());
  await wait(page, '#events', /選擇 迴旋斬/u);
  assert.doesNotMatch(await text(events(page)), /選擇 舊牌窗技能/u);
  await page.keyboard.press('F8');
  await quiet(page);
  assert.match(await text(status(page)), /F8 停止/u);
  assert.deepEqual(errors, []);
  await context.close();
}

async function verifySelectionDuringMovement(browser) {
  const { page, context, errors } = await open(browser, 'auto-resume-trial=hud');
  await launchManually(page);
  await wait(page, '[role=status]', /在接續位置/u);
  await click(page, '模擬附近掉落');
  await page.waitForFunction(() => /ArrowRight/u.test(document.querySelector('.fixture-battle-controls').dataset.directions));
  const strikes = await directionPresses(page);
  await control(page, '走位中開啟兩組選卡').evaluate(button => button.click());
  await page.waitForTimeout(250);
  const transitionEvents = await text(events(page));
  assert.doesNotMatch(transitionEvents, /選卡轉場仍按住方向鍵/u, transitionEvents);
  assert.equal(await directionPresses(page), strikes);
  await wait(page, '#events', /選擇 迴旋斬/u);
  await page.waitForTimeout(540);
  assert.equal(await directionPresses(page), strikes, '短暫撤下上一手時仍須等待下一手');
  await wait(page, '#events', /選擇 迴旋斬[\s\S]*選擇 迴旋斬/u);
  assert.doesNotMatch(await text(events(page)), /失敗|非指定技能|牌面尚未完整/u);
  await page.waitForFunction(() => /ArrowRight/u.test(document.querySelector('.fixture-battle-controls').dataset.directions));
  assert.deepEqual(errors, []);
  await context.close();

  const diagonal = await open(browser, 'auto-resume-trial=hud');
  await launchManually(diagonal.page);
  await wait(diagonal.page, '[role=status]', /在接續位置/u);
  await click(diagonal.page, '首個方向鍵同步開啟升級卡');
  await wait(diagonal.page, '#events', /選擇 迴旋斬/u);
  assert.doesNotMatch(await text(events(diagonal.page)), /失敗|非指定技能|牌面尚未完整/u);
  assert.deepEqual(diagonal.errors, []);
  await diagonal.context.close();
}

async function expectStandingHere(page, expectedX) {
  const player = page.locator('#hud .ih');
  await page.waitForFunction(() => !document.querySelector('.fixture-battle-controls').dataset.directions);
  const presses = await directionPresses(page);
  const stoppedX = Number(await player.getAttribute('data-player-x'));
  assert.ok(Math.abs(stoppedX - expectedX) <= 0.015, `站樁位置 ${stoppedX} 應在 ${expectedX} 附近`);
  await page.waitForTimeout(1100);
  assert.equal(await directionPresses(page), presses, '拾取或目標消失後不能再往原點送方向鍵');
  assert.equal(Number(await player.getAttribute('data-player-x')), stoppedX);
  assert.equal(await battleControls(page).getAttribute('data-directions'), '');
}

async function expectCentralPatrol(page, x, y) {
  await wait(page, '[role=status]', /固定中心附近小範圍走位/u);
  const distances = await page.locator('#hud .ih').evaluate(async (hud, center) => {
    const samples = [];
    for (let index = 0; index < 20; index++) {
      samples.push(Math.hypot(Number(hud.dataset.playerX) - center.x, Number(hud.dataset.playerY) - center.y));
      await new Promise(resolve => setTimeout(resolve, 55));
    }
    return samples;
  }, { x, y });
  assert.ok(distances.some(distance => distance >= 0.012) && distances.every(distance => distance <= 0.05),
    `移動應留在安全區內的固定中心附近 ${JSON.stringify(distances)}`);
}

async function verifyStationaryPickup(browser) {
  const { page, context, errors } = await open(browser, 'auto-resume-trial=hud&start-player-x=0.76');
  const autoResume = panel(page).getByLabel('自動接續本場');
  await autoResume.uncheck();
  await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
  await panel(page).getByLabel('走位模式').selectOption('stationary-pickup');
  await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
  await launchManually(page);
  await click(page, '移除玩家白點');
  await autoResume.check();
  await wait(page, '[role=status]', /原地站樁，等待辨識/u);
  await click(page, '短暫顯示單一近點');
  await click(page, '模擬附近掉落');
  await quiet(page);
  assert.match(await text(status(page)), /原地站樁，等待辨識/u);
  assert.equal(await directionPresses(page), 0);
  await click(page, '顯示玩家白點');
  await page.waitForFunction(() => /ArrowLeft/u.test(document.querySelector('.fixture-battle-controls').dataset.directions));
  await wait(page, '#events', /走到裝備/u);
  await wait(page, '[role=status]', /原地站樁，等待下一件掉落/u);
  await expectStandingHere(page, 0.715);
  await click(page, '模擬升級卡');
  await wait(page, '#events', /選擇 迴旋斬/u);
  await wait(page, '[role=status]', /原地站樁，等待下一件掉落/u);
  await expectStandingHere(page, 0.715);
  assert.deepEqual(errors, []);
  await context.close();

  const vanished = await open(browser, 'auto-resume-trial=hud&start-player-x=0.76');
  try {
    const config = panel(vanished.page).getByText('職業、技能與關卡', { exact: true });
    await config.click();
    await panel(vanished.page).getByLabel('走位模式').selectOption('stationary-pickup');
    await config.click();
    await launchManually(vanished.page);
    await wait(vanished.page, '[role=status]', /原地站樁，等待下一件掉落/u);
    await click(vanished.page, '模擬附近掉落');
    await vanished.page.waitForFunction(() => Number(document.querySelector('#hud .ih').dataset.playerX) <= 0.742);
    await control(vanished.page, '移除掉落裝備').evaluate(button => button.click());
    await wait(vanished.page, '[role=status]', /原地站樁，等待下一件掉落/u);
    await expectStandingHere(vanished.page, 0.735);
    assert.doesNotMatch(await text(events(vanished.page)), /走到裝備/u);
    assert.deepEqual(vanished.errors, []);
  } finally {
    await vanished.context.close();
  }
}

async function verifyIceField(browser) {
  const scenario = 'auto-resume-trial=hud&start-map=結冰的平原II&ice-regression';
  const edge = await open(browser, `${scenario}&start-player-x=0.79`);
  const center = await open(browser, scenario);
  try {
    await launchManually(edge.page);
    await launchManually(center.page);
    await wait(center.page, '[role=status]', /冰原中央|固定中心/u);
    await click(center.page, '冰原延遲顯示升級');
    const cards = wait(center.page, '#events', /底欄顯示 迴旋斬[\s\S]*選擇 迴旋斬/u);
    const outside = wait(edge.page, '[role=status]', /冰原安全拾取區外/u);
    const result = await Promise.allSettled([cards, outside]);
    for (const check of result) if (check.status === 'rejected') console.error(check.reason.message);
    assert.ok(result.every(check => check.status === 'fulfilled'), '先等指定升級卡，接續在冰原外圍時停鍵');
    assert.doesNotMatch(await text(events(center.page)), /選擇 落葉斬|尚未顯示就選卡/u);
    await expectStandingHere(edge.page, 0.79);
    assert.equal(await directionPresses(edge.page), 0);
    await click(edge.page, '模擬玩家進入安全拾取區');
    await wait(edge.page, '[role=status]', /固定中心附近小範圍走位/u);
    await click(edge.page, '冰原邊緣裝備');
    await expectCentralPatrol(edge.page, 0.5, 0.5);
    assert.doesNotMatch(await text(events(edge.page)), /走到裝備/u);
    await click(edge.page, '冰原近處裝備');
    await wait(edge.page, '#events', /走到裝備/u);
    await wait(edge.page, '[role=status]', /已回到固定中心/u);
    assert.deepEqual([...edge.errors, ...center.errors], []);
    console.log('冰原接續在外圍時停步，進入安全區後可撿近物，並等待指定牌的等級欄。');
  } finally {
    await edge.context.close();
    await center.context.close();
  }

  const standing = await open(browser, `${scenario}&start-player-x=0.79`);
  try {
    await panel(standing.page).getByText('職業、技能與關卡', { exact: true }).click();
    await panel(standing.page).getByLabel('走位模式').selectOption('stationary-pickup');
    await panel(standing.page).getByText('職業、技能與關卡', { exact: true }).click();
    await launchManually(standing.page);
    await wait(standing.page, '[role=status]', /冰原安全拾取區外/u);
    await expectStandingHere(standing.page, 0.79);
    assert.equal(await directionPresses(standing.page), 0);
    await click(standing.page, '模擬玩家進入安全拾取區');
    await wait(standing.page, '[role=status]', /在冰原中央等待掉落/u);
    await click(standing.page, '冰原近處裝備');
    await wait(standing.page, '#events', /走到裝備/u);
    await wait(standing.page, '[role=status]', /在冰原中央等待掉落/u);
    await expectStandingHere(standing.page, 0.545);
    assert.deepEqual(standing.errors, []);
    console.log('冰原站樁拾取在外圍停步，進入安全區可拾取並留在當地。');
  } finally {
    await standing.context.close();
  }
}

async function verifyIceTerrainLimit(browser) {
  const scenario = 'auto-resume-trial=hud&start-map=結冰的平原II&ice-regression';
  const late = await open(browser, `${scenario}&ice-late-terrain&start-player-x=0.21&start-player-y=0.60`);
  const native = await open(browser, `${scenario}&ice-native&start-player-x=0.65&start-player-y=0.42`);
  try {
    for (const sample of [late, native]) {
      await panel(sample.page).getByText('職業、技能與關卡', { exact: true }).click();
      await panel(sample.page).getByLabel('走位模式').selectOption('stationary-pickup');
      await panel(sample.page).getByText('職業、技能與關卡', { exact: true }).click();
      if (sample === late) {
        // 模擬助手接手已開始的場次，沒有收到人類點出發的事件或地圖片頭。
        for (const name of ['出發拓荒', '出發']) await gameButton(sample.page, name).evaluate(button => button.click());
      } else await launchManually(sample.page);
    }
    await wait(late.page, '[role=status]', /等待下一件掉落|等待確認冰原小地圖/u);
    await click(late.page, '顯示冰原地形');
    await Promise.all([
      wait(late.page, '[role=status]', /冰原安全拾取區外/u),
      wait(native.page, '[role=status]', /冰原安全拾取區外/u),
    ]);
    await Promise.all([expectStandingHere(late.page, 0.21), expectStandingHere(native.page, 0.65)]);
    assert.equal(await directionPresses(late.page), 0);
    assert.equal(await directionPresses(native.page), 0);
    await click(native.page, '模擬升級卡');
    await wait(native.page, '#events', /選擇 迴旋斬/u);
    await wait(native.page, '[role=status]', /冰原安全拾取區外/u);
    assert.equal(await directionPresses(native.page), 0, '選完卡後仍在外圍停鍵');
    await click(native.page, '模擬玩家進入安全拾取區');
    await wait(native.page, '[role=status]', /在冰原中央等待掉落/u);
    await click(native.page, '冰原近處裝備');
    await wait(native.page, '#events', /走到裝備/u);
    await expectStandingHere(native.page, 0.545);
    assert.deepEqual([...late.errors, ...native.errors], []);
    console.log('冰原晚辨識地形與 125% 縮放時，外圍保持放鍵，選卡後仍可撿取區內掉落。');
  } finally {
    await late.context.close();
    await native.context.close();
  }
}

async function verifyTerrace(browser) {
  const scenario = `auto-resume-trial=hud&start-map=${encodeURIComponent('雲彩露臺＜4＞')}&terrace-trial`;
  const center = await open(browser, `${scenario}&start-player-x=0.504&start-player-y=0.514`);
  const bridge = await open(browser, `${scenario}&start-player-x=0.704&start-player-y=0.514`);
  const outer = await open(browser, `${scenario}&start-player-x=0.795&start-player-y=0.22`);
  try {
    await panel(bridge.page).getByText('職業、技能與關卡', { exact: true }).click();
    await panel(bridge.page).getByLabel('走位模式').selectOption('stationary-pickup');
    await panel(bridge.page).getByText('職業、技能與關卡', { exact: true }).click();
    // 模擬中途才載入助手，讓它由特大尺寸小地圖辨識關卡。
    for (const sample of [center, bridge, outer]) {
      for (const name of ['出發拓荒', '出發']) await gameButton(sample.page, name).evaluate(button => button.click());
    }
    await wait(center.page, '[role=status]', /在露臺中央島|固定中心/u);
    await click(center.page, '露臺外圍掉落');
    await expectCentralPatrol(center.page, 0.504, 0.514);
    assert.doesNotMatch(await text(events(center.page)), /走到裝備/u);
    await click(center.page, '露臺中央掉落');
    await wait(center.page, '#events', /走到裝備/u);
    await wait(center.page, '[role=status]', /已回到固定中心/u);
    await wait(bridge.page, '[role=status]', /露臺安全拾取區外/u);
    await expectStandingHere(bridge.page, 0.704);
    assert.equal(await directionPresses(bridge.page), 0, '從中央橋上接手保持放鍵');
    await click(bridge.page, '模擬玩家進入安全拾取區');
    await wait(bridge.page, '[role=status]', /在露臺中央島等待/u);
    await click(bridge.page, '露臺中央掉落');
    await wait(bridge.page, '#events', /走到裝備/u);
    await wait(bridge.page, '[role=status]', /在露臺中央島等待/u);
    await expectStandingHere(bridge.page, 0.548);
    await wait(outer.page, '[role=status]', /露臺安全拾取區外/u);
    assert.equal(await directionPresses(outer.page), 0, '外圍維持停步');
    assert.deepEqual([...center.errors, ...bridge.errors, ...outer.errors], []);
    console.log('露臺特大小地圖中途接手，安全區外停步，區內略過斜對面掉落並拾取近處裝備。');
  } finally {
    await center.context.close();
    await bridge.context.close();
    await outer.context.close();
  }
}

async function verifyTimedSession(browser) {
  const { page, context, errors } = await open(browser, 'auto-resume-trial=hud');
  const epoch = Date.parse('2026-12-12T02:00:00Z');
  const deadline = epoch + 12 * 60 * 60_000;
  const fixClock = timestamp => page.evaluate(value => {
    sessionStorage.setItem('fixture-timing-now', String(value));
    Date.now = () => Number(sessionStorage.getItem('fixture-timing-now'));
  }, timestamp);
  try {
    await page.addInitScript(() => {
      Date.now = () => Number(sessionStorage.getItem('fixture-timing-now'));
    });
    await fixClock(epoch);
    const mode = panel(page).getByLabel('執行方式');
    const hours = panel(page).getByLabel('掛網時間（小時）');
    await mode.selectOption('time');
    await hours.fill('15');
    await hours.press('Tab');
    assert.equal(await hours.inputValue(), '12');
    await launchManually(page);
    await wait(page, '#farm-remaining-time', /剩餘掛網時間 12:00:00/u);

    // 用同一場合法快照模擬已打超過 20 場，在正常的重新整理入口驗證時限與進度。
    const saved = await page.evaluate(() => {
      const key = 'tuohuang-battle-v1';
      const checkpoint = JSON.parse(sessionStorage.getItem(key));
      checkpoint.progress.done = 21;
      sessionStorage.setItem(key, JSON.stringify(checkpoint));
      return checkpoint.progress.deadline;
    });
    assert.equal(saved, deadline);
    await fixClock(deadline - 60_000);
    await page.reload();
    await wait(page, '[role=status]', /已完成 21 場 · /u);
    await wait(page, '#farm-remaining-time', /剩餘掛網時間 00:01:00/u);
    assert.equal(await hours.inputValue(), '12');
    await click(page, '模擬結算');
    await wait(page, '#events', /出發 [^\n]+[\s\S]*完成第 1 場[\s\S]*出發 [^\n]+/u, 25000);
    await page.waitForFunction(() => document.querySelector('#hud .ix-mini canvas') !== null);
    await fixClock(deadline + 1000);
    await wait(page, '#farm-remaining-time', /掛網時間已到，結算本場後停止/u);
    await click(page, '模擬升級卡');
    await wait(page, '#events', /出發 [^\n]+\n選擇 迴旋斬/u);
    await click(page, '模擬結算');
    await wait(page, '[role=status]', /掛網時間已到。已完成 23 場.*已返回獵人營地/u);
    await quiet(page);
    assert.equal((await text(events(page))).match(/^出發 /gmu).length, 2, '到期結算後不可再開下一場');
    assert.equal(await mode.isEnabled(), true);
    assert.deepEqual(errors, []);
    console.log('限時掛網回歸通過：上限 12 小時、重整後接續原截止時間、超過 20 場仍可續刷、到期完成本場後回營。');
  } finally {
    await context.close();
  }
}

async function verify() {
  const browser = await chromium.launch({
    executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    headless: process.env.TUOHUANG_HEADFUL !== '1',
  });
  try {
    if (process.env.TUOHUANG_TERRACE_ONLY === '1') return await verifyTerrace(browser);
    if (process.env.TUOHUANG_ICE_RETURN_ONLY === '1') return await verifyIceTerrainLimit(browser);
    if (process.env.TUOHUANG_ICE_ONLY === '1') return await verifyIceField(browser);
    if (process.env.TUOHUANG_TIMING_ONLY === '1') return await verifyTimedSession(browser);
    await verifyCardExposureOnNarrowResume(browser);
    await verifyOverlappingCardsOnResume(browser);
    await verifySelectionDuringMovement(browser);
    await verifyStationaryPickup(browser);
    const main = await open(browser, 'auto-resume-trial=opening');
    const { context, page } = main;
    await quiet(page);
    assert.equal(await text(events(page)), '', '營地不能自動開第一場');
    assert.equal(await panel(page).getByLabel('自動接續本場').isChecked(), true);
    await panel(page).locator('#round-limit').fill('2');
    await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
    await panel(page).getByLabel('遊戲畫面可見時，失焦仍繼續', { exact: true }).uncheck();
    await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
    await launchManually(page);
    await wait(page, '#events', /選擇 迴旋斬/u);
    assert.match(await text(status(page)), /^0\/2 場/u);

    const other = await context.newPage();
    for (const tab of [page, other]) {
      const cdp = await context.newCDPSession(tab);
      await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    }
    await other.bringToFront();
    await page.waitForFunction(() => document.hidden || !document.hasFocus());
    await wait(page, '[role=status]', /已暫停刷圖/u);
    await page.bringToFront();
    await page.waitForFunction(() => !document.hidden && document.hasFocus());
    await wait(page, '[role=status]', /0\/2 場 · (?:接續本場|在接續位置)/u);
    assert.equal((await text(events(page))).match(/選擇 迴旋斬/gu).length, 1);
    await page.evaluate(() => {
      const layer = document.createElement('div');
      layer.className = 'u2-scr-pause';
      const menu = document.createElement('section');
      menu.className = 'ip2';
      Object.assign(menu.style, { position: 'fixed', top: '160px', left: '320px', zIndex: '100' });
      const close = document.createElement('button');
      close.className = 'go';
      close.dataset.r = 'resume';
      close.textContent = '繼續拓荒';
      close.addEventListener('click', () => layer.remove());
      menu.append(close);
      layer.append(menu);
      document.getElementById('app').append(layer);
    });
    await wait(page, '[role=status]', /遊戲選單已開啟/u);
    await page.waitForTimeout(4800);
    assert.match(await text(status(page)), /等待關閉後接續本場/u);
    assert.equal(await gameButton(page, '繼續拓荒').isVisible(), true);
    await gameButton(page, '繼續拓荒').click();
    await wait(page, '[role=status]', /0\/2 場 · (?:接續本場|在接續位置)/u);
    assert.equal((await text(events(page))).match(/選擇 迴旋斬/gu).length, 1);

    await click(page, '模擬結算');
    await wait(page, '#events', /結算賣出 2 件[\s\S]*出發[\s\S]*選擇 迴旋斬/u, 25000);
    assert.match(await text(status(page)), /^1\/2 場/u);
    const gameScript = new URL('../chrome-extension/game.js', fixture).href;
    await page.addScriptTag({ url: gameScript });
    assert.match(await text(status(page)), /^1\/2 場/u);
    await panel(page).evaluate(host => { host.dataset.version = 'older-fixture'; });
    await page.addScriptTag({ url: gameScript });
    await wait(page, '[role=status]', /1\/2 場 · (?:接續本場|在接續位置)/u);
    await page.reload();
    await wait(page, '[role=status]', /1\/2 場 · (?:接續本場|在接續位置)/u);
    assert.equal(await panel(page).locator('#round-limit').inputValue(), '2');
    assert.equal((await text(events(page))).match(/選擇 迴旋斬/gu).length, 2);
    await page.keyboard.press('F8');
    await panel(page).locator('#round-limit').fill('3');
    await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
    await panel(page).getByLabel('走位模式').selectOption('stationary-no-pickup');
    await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
    await panel(page).getByRole('button', { name: '接續本場' }).click();
    await wait(page, '[role=status]', /1\/3 場 · .*站樁.*不拾取/u);
    await page.keyboard.press('F8');
    await panel(page).locator('#round-limit').fill('1');
    await panel(page).getByRole('button', { name: '接續本場' }).click();
    await wait(page, '[role=status]', /1\/2 場 · .*站樁.*不拾取/u);
    assert.equal(await panel(page).locator('#round-limit').inputValue(), '2');
    await click(page, '模擬結算');
    await wait(page, '[role=status]', /已完成 2 場，累計賣出 4 件/u);
    assert.equal((await text(events(page))).match(/結算賣出/gu).length, 2);
    await page.reload();
    await wait(page, '[role=status]', /營地可開始，副本中可接續本場/u);
    assert.equal((await text(events(page))).match(/結算賣出/gu).length, 2);
    assert.equal(await gameButton(page, '一鍵賣裝備').isVisible(), false);
    assert.equal(await gameButton(page, '出發拓荒').isEnabled(), true);
    assert.equal(await panel(page).getByRole('button', { name: '開始', exact: true }).isEnabled(), true);
    assert.deepEqual(main.errors, []);
    await context.close();

    const stop = await open(browser, 'auto-resume-trial=hud');
    await click(stop.page, '切換遮罩');
    await launchManually(stop.page);
    await quiet(stop.page);
    assert.doesNotMatch(await text(status(stop.page)), /0\/1 場/u);
    assert.equal(await panel(stop.page).locator('#stop').isEnabled(), true);
    await stop.page.keyboard.press('F8');
    await click(stop.page, '切換遮罩');
    await quiet(stop.page);
    assert.match(await text(status(stop.page)), /F8 停止/u);
    await stop.page.reload();
    await quiet(stop.page);
    assert.equal(await panel(stop.page).locator('#start').isEnabled(), true);
    await panel(stop.page).getByRole('button', { name: '接續本場' }).click();
    await wait(stop.page, '[role=status]', /0\/1 場/u);
    await stop.page.keyboard.press('w');
    await quiet(stop.page);
    assert.match(await text(status(stop.page)), /手動走位.*停止/u);
    await click(stop.page, '模擬結算');
    await quiet(stop.page);
    assert.doesNotMatch(await text(events(stop.page)), /回營地|結算賣出|一鍵賣/u);
    await gameButton(stop.page, '回到獵人營地').click();
    await launchManually(stop.page);
    await wait(stop.page, '[role=status]', /0\/1 場/u);
    await panel(stop.page).getByRole('button', { name: '停止 F8' }).click();
    await quiet(stop.page);
    assert.match(await text(status(stop.page)), /已手動停止/u);
    assert.deepEqual(stop.errors, []);
    await stop.context.close();

    const optOut = await open(browser, 'auto-resume-trial=hud&start-map=結冰的平原II&start-difficulty=煉獄');
    const toggle = panel(optOut.page).getByLabel('自動接續本場');
    await toggle.uncheck();
    await launchManually(optOut.page);
    await quiet(optOut.page);
    assert.doesNotMatch(await text(status(optOut.page)), /0\/1 場/u);
    await optOut.page.reload();
    await panel(optOut.page).locator('#round-limit').fill('3');
    assert.equal(await toggle.isChecked(), false);
    await quiet(optOut.page);
    assert.equal(await panel(optOut.page).locator('#start').isEnabled(), true);
    await toggle.check();
    await wait(optOut.page, '[role=status]', /0\/3 場 · (?:在冰原中央|在固定中心)/u);
    await click(optOut.page, '模擬附近掉落');
    await optOut.page.waitForFunction(() => /ArrowRight/u.test(document.querySelector('.fixture-battle-controls').dataset.directions));
    await click(optOut.page, '移除玩家白點');
    await expectStoppedMovement(optOut.page, '0/3');
    const waitingPresses = await directionPresses(optOut.page);
    await click(optOut.page, '短暫顯示單一近點');
    await expectStoppedMovement(optOut.page, '0/3', 650);
    assert.equal(await directionPresses(optOut.page), waitingPresses, '短暫出現的唯一近點也不能觸發方向鍵');
    await click(optOut.page, '模擬升級卡');
    await wait(optOut.page, '#events', /選擇 迴旋斬/u);
    await wait(optOut.page, '[role=status]', missingPosition);
    await click(optOut.page, '顯示玩家白點');
    await optOut.page.waitForFunction(() => /ArrowRight/u.test(document.querySelector('.fixture-battle-controls').dataset.directions));
    await click(optOut.page, '移除玩家白點');
    await expectStoppedMovement(optOut.page, '0/3');
    await click(optOut.page, '顯示兩個白點');
    await expectStoppedMovement(optOut.page, '0/3', 800);
    await click(optOut.page, '顯示玩家白點');
    await wait(optOut.page, '[role=status]', /0\/3 場 · 在冰原安全拾取區外/u);
    await expectStandingHere(optOut.page, 0.79);
    await click(optOut.page, '移除玩家白點');
    await wait(optOut.page, '[role=status]', missingPosition);
    await click(optOut.page, '模擬結算');
    await wait(optOut.page, '[role=status]', /1\/3 場 · (?:開場在中央|在出生點|在固定中心)/u, 25000);
    await click(optOut.page, '移除玩家白點');
    await wait(optOut.page, '[role=status]', missingPosition);
    await optOut.page.keyboard.press('F8');
    const stoppedPresses = await directionPresses(optOut.page);
    await click(optOut.page, '顯示兩個白點');
    await click(optOut.page, '顯示玩家白點');
    await quiet(optOut.page);
    assert.match(await text(status(optOut.page)), /F8 停止/u);
    assert.equal(await directionPresses(optOut.page), stoppedPresses);
    assert.deepEqual(optOut.errors, []);
    await optOut.context.close();

    const fallback = await open(browser, 'auto-resume-trial=fallback');
    await launchManually(fallback.page);
    await wait(fallback.page, '#events', /選擇 迴旋斬/u);
    await wait(fallback.page, '[role=status]', /在接續位置/u);
    assert.deepEqual(fallback.errors, []);
    await fallback.context.close();
    console.log('Chromium fixture 通過：手動開場、窄窗選牌與重疊牌窗等待自動接手、焦點暫停與接續、重複注入、同頁換版、刷新保留進度、每場只販售一次、遮罩、F8／手動走位／停止按鈕、下場重新接手、開關持久化、白點失聯停步與同場重新定位、2D 畫布。');
  } finally {
    await browser.close();
  }
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
