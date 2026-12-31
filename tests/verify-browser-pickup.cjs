'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'pickup-fixture.html')).href;
const potion = (x, y, name = '藥水') => ({ type: 'potion', x, y, name });
const magnet = { type: 'magnet', x: 0.417, y: 0.478, name: '磁鐵' };
const loot = (type, x, y, name) => ({ type, x, y, name });
const halfPixel = { x: 0.5 + 0.5 / 132, y: 0.5 + 0.5 / 104 };
const distantChest = loot('chest', 0.66, 0.5, '寶箱');
const flickeringGear = loot('equip', 0.629, 0.5, '裝備');
const scenarios = {
  'idle-patrol': { hp: 100, x: 0.62, y: 0.44, drops: [], expected: [], patrolWithoutDrops: true },
  priority: { hp: 70, drops: [potion(0.634, 0.524), potion(0.5, 0.664, '第二瓶'), magnet],
    expected: ['藥水', '磁鐵'] },
  'opposed-potions': { hp: 67, minimapSize: [168, 132], keepPotionDirection: true,
    drops: [potion(0.633, 0.5), potion(0.33, 0.53, '左側藥水')], expected: ['藥水'] },
  shield: { hp: 69, shield: true, dpr: 1.25, zoom: 2.4, drops: [potion(0.666, 0.51)], expected: ['藥水'] },
  'pushed-near-potion': { hp: 70, push: true, drops: [potion(0.708, 0.562)], expected: ['藥水'] },
  'return-after-pickup': { hp: 100, x: 0.59, y: 0.46, drops: [loot('equip', 0.735, 0.46, '裝備')],
    expected: ['裝備'], returnToStart: true },
  'resume-return': { hp: 100, x: 0.59, y: 0.46, drops: [loot('equip', 0.735, 0.46, '裝備')],
    expected: ['裝備'], returnToStart: true, interruptReturn: true },
  'heal-during-return': { hp: 100, x: 0.56, y: 0.47, drops: [loot('equip', 0.707, 0.47, '裝備')],
    expected: ['裝備', '回程藥水'], returnToStart: true, emergencyReturn: true },
  'linked-corner-drops': { hp: 100, corner: true, revealDuringBatchWait: true,
    drops: [loot('equip', 0.60, 0.50, '轉角裝備')], nextDrops: [loot('equip', 0.60, 0.63, '通道裝備')],
    expected: ['轉角裝備', '通道裝備'], returnToStart: true, sameBatch: true },
  'late-corner-drop': { hp: 100, corner: true, revealAfterReturn: true,
    drops: [loot('equip', 0.60, 0.50, '轉角裝備')], nextDrops: [loot('equip', 0.60, 0.63, '較晚的通道裝備')],
    expected: ['轉角裝備', '較晚的通道裝備'], returnToStart: true },
  'bounded-pickup-batch': { hp: 100, drops: [loot('equip', 0.552, 0.50, '第一件')],
    nextDrops: [loot('equip', 0.60, 0.50, '第二件'), loot('equip', 0.65, 0.50, '第三件'), loot('equip', 0.708, 0.50, '第四件')],
    expected: ['第一件', '第二件', '第三件', '第四件'], returnToStart: true, cappedBatch: true },
  'stationary-local-next': { hp: 100, movement: 'stationary-pickup', drops: [loot('equip', 0.548, 0.5, '第一件裝備')],
    nextDrops: [loot('equip', 0.591, 0.5, '下一件裝備'), loot('equip', 0.714, 0.5, '遠處裝備')],
    expected: ['第一件裝備', '下一件裝備'], stayStill: true },
  'near-right': { hp: 85, native: false, x: 0.66575, step: 0.00065, radius: 0.009, firstKey: 'ArrowRight',
    drops: [loot('equip', 0.675, 0.5, '近距離裝備')], expected: ['近距離裝備'] },
  'near-left': { hp: 85, native: false, x: 0.33425, step: 0.00065, radius: 0.009, firstKey: 'ArrowLeft',
    drops: [loot('equip', 0.325, 0.5, '近距離裝備')], expected: ['近距離裝備'] },
  'chest-icon': { hp: 100, dpr: 1.25, drops: [loot('chest', 0.648, 0.503, '寶箱')], expected: ['寶箱'] },
  'half-pixel-player': { hp: 88, ...halfPixel, drops: [distantChest], expected: ['寶箱'] },
  'two-player-points': { hp: 88, ...halfPixel, otherPlayer: distantChest, drops: [distantChest], expected: [] },
  'overlapping-magnet': { hp: 88, x: 0.43465, y: 0.478,
    drops: [potion(0.634, 0.524), potion(0.5, 0.664, '第二瓶'), magnet], expected: ['磁鐵'] },
  'flickering-loot': { hp: 88, minimapSize: [168, 132], lootFlicker: 'brief', drops: [flickeringGear], expected: ['裝備'] },
  'vanished-loot': { hp: 88, minimapSize: [168, 132], lootFlicker: 'gone', drops: [flickeringGear],
    expected: [], returnToStart: true },
  'blank-ring': { hp: 60, drops: [loot('blank', 0.635, 0.5, '無色空環')], expected: [] },
  'healed-on-approach': { hp: 70, cancel: 88, drops: [potion(0.692, 0.5)], expected: [] },
  'unknown-on-approach': { hp: 70, cancel: 'unknown', drops: [potion(0.692, 0.5)], expected: [] },
  'full-health': { hp: 71, drops: [potion(0.635, 0.5)], expected: [] },
  'zero-health': { hp: 0, drops: [potion(0.635, 0.5)], expected: [] },
  'no-pickup': { hp: 55, movement: 'stationary-no-pickup', drops: [potion(0.635, 0.5), magnet], expected: [] },
};

function configure({ hp, shield, drops, nextDrops = [], push, zoom = 1, native = true, x = 0.5, y = 0.5, otherPlayer, minimapSize, lootFlicker,
  corner, revealDuringBatchWait, revealAfterReturn, step = 0.00165, radius = 0.010 }) {
  const mini = document.querySelector('.ix-mini');
  const canvas = mini.querySelector('canvas');
  const [cssWidth, cssHeight] = minimapSize ?? (native ? [132, 104] : [168, 132]);
  const backing = native ? devicePixelRatio * zoom : 1;
  const scale = native ? devicePixelRatio * zoom ** 0.4 : 1;
  canvas.width = Math.round(cssWidth * backing);
  canvas.height = Math.round(cssHeight * backing);
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  if (native) {
    const bar = document.createElement('div');
    bar.className = 'ix-minibar';
    mini.before(bar);
  }
  if (zoom > 1) {
    mini.classList.add('big');
    mini.style.transform = `scale(${zoom})`;
  }

  const ctx = canvas.getContext('2d');
  const pos = { x, y };
  const held = new Set();
  const collected = [];
  const presses = [];
  const betweenDrops = [];
  const finishedReturns = [];
  let furthestFromStart = 0;
  const statesBeforeFirstPickup = [];
  const statesAfterFirstPickup = [];
  let pressesAtFirstPickup;
  let lootHiddenAt = null;
  let loss = null;
  let lastPickup = null;
  let closestToStartAfterPickup = Infinity;
  let items = push ? [] : drops;
  let pendingDrop = null;
  let revealedDuringWait = false;
  let reportedHome = false;
  const health = document.querySelector('.ih-st .num');
  const fill = document.querySelector('.ih-st .f');
  function setHealth(value) {
    health.textContent = value === 'unknown' ? '' : `[${value * 10}/1000]${shield ? '+60' : ''}`;
    fill.style.transform = shield || value === 'unknown' ? 'none' : `translateX(${value - 100}%)`;
  }
  setHealth(push ? 100 : hp);
  for (const type of ['keydown', 'keyup']) document.addEventListener(type, event => {
    if (event.isTrusted || !event.code.startsWith('Arrow')) return;
    if (type === 'keydown') {
      held.add(event.code);
      presses.push(event.code);
    } else held.delete(event.code);
  });

  function circle(point, size, fill, outline = '', width = 1) {
    ctx.beginPath();
    ctx.arc(point.x * canvas.width, point.y * canvas.height, size * scale, 0, 2 * Math.PI);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = width * scale;
      ctx.stroke();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const gearHidden = lootHiddenAt !== null && performance.now() - lootHiddenAt < 260;
    for (const item of items) {
      if (gearHidden && item.type === 'equip') continue;
      if (item.type === 'potion' || item.type === 'blank') {
        circle(item, 4, 'rgba(12,16,24,.82)', '#fff', 1.4);
        if (item.type === 'potion') circle(item, 2, '#ff5a6e');
      } else {
        const [size, color] = { chest: [6.4, '#ffd04b'], equip: [5, '#55ffaa'], magnet: [4.6, '#43caff'] }[item.type];
        if (!native) {
          // 固定舊式小地圖觀測的整數像素，和模擬器的實際碰撞位置分開。
          circle({ ...item, x: Math.round(item.x * canvas.width) / canvas.width }, 5, '', color, 2.3);
          continue;
        }
        if (item.type !== 'magnet') {
          ctx.globalAlpha = 0.6;
          circle(item, size + 2.2, '', color, 1.4);
          ctx.globalAlpha = 1;
        }
        circle(item, size, 'rgba(12,16,24,.82)', color, 1.6);
        circle(item, size * 0.45, color);
        if (item.type === 'chest') circle({ x: item.x + 0.2 * scale / canvas.width,
          y: item.y - 1.4 * scale / canvas.height }, size * 0.31, '#f4f4f4');
      }
    }
    if (native) {
      if (otherPlayer) circle(otherPlayer, 3, '#fff', 'rgba(0,0,0,.75)', 1.2);
      circle(pos, 3, '#fff', 'rgba(0,0,0,.75)', 1.2);
    } else circle({ ...pos, x: Math.round(pos.x * canvas.width) / canvas.width }, 2.4, '#fff');
  }

  draw();
  setInterval(() => {
    const message = document.querySelector('#tuohuang-farm-controls').shadowRoot.querySelector('[role=status]').textContent;
    const states = collected.length ? statesAfterFirstPickup : statesBeforeFirstPickup;
    if (message !== states.at(-1)) states.push(message);
    const atHome = message.includes('已回到固定中心');
    if (atHome && !reportedHome) finishedReturns.push({ after: collected.length,
      distance: Math.hypot(pos.x - x, pos.y - y), stopped: held.size === 0 });
    reportedHome = atHome;
    if (pendingDrop && revealDuringBatchWait && message.includes('確認附近是否還有同批掉落')) {
      items.push(pendingDrop);
      pendingDrop = null;
      revealedDuringWait = true;
    }
    if (pendingDrop && revealAfterReturn && message.includes('已回到固定中心')) {
      items.push(pendingDrop);
      pendingDrop = null;
    }
    const next = { x: pos.x + step * (Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'))),
      y: pos.y + step * (Number(held.has('ArrowDown')) - Number(held.has('ArrowUp'))) };
    if (!corner || (next.x >= 0.47 && next.x <= 0.633 && next.y >= 0.476 &&
        (next.y <= 0.524 || (next.x >= 0.575 && next.y <= 0.657)))) Object.assign(pos, next);
    furthestFromStart = Math.max(furthestFromStart, Math.hypot(pos.x - x, pos.y - y));
    if (lootFlicker && lootHiddenAt === null && pos.x >= 0.574) {
      lootHiddenAt = performance.now();
      loss = { ...pos, presses: presses.length };
      if (lootFlicker === 'gone') items = [];
    }
    const previousCount = collected.length;
    items = items.filter(item => {
      if (Math.hypot(item.x - pos.x, item.y - pos.y) >= radius) return true;
      pressesAtFirstPickup ??= presses.length;
      collected.push(item.name);
      lastPickup = { ...pos, presses: presses.length };
      if (item.type === 'potion') setHealth(88);
      return false;
    });
    if (collected.length > previousCount) {
      if (previousCount) betweenDrops.push(closestToStartAfterPickup);
      closestToStartAfterPickup = Infinity;
      const nextDrop = nextDrops[previousCount];
      if (nextDrop && (revealDuringBatchWait || revealAfterReturn)) pendingDrop = nextDrop;
      else if (nextDrop) items.push(nextDrop);
    }
    if (collected.length || loss) closestToStartAfterPickup = Math.min(closestToStartAfterPickup, Math.hypot(pos.x - x, pos.y - y));
    draw();
  }, 16);
  window.pickupFixture = {
    pushPlayer() {
      pos.x = 0.735;
      items = drops;
      setHealth(hp);
      draw();
    },
    read() {
      return { collected, presses, pressesAtFirstPickup, statesBeforeFirstPickup, statesAfterFirstPickup,
        position: pos, held: [...held], hp: health.textContent, lootHiddenAt, loss, lastPickup, furthestFromStart,
        closestToStartAfterPickup, betweenDrops, revealedDuringWait, finishedReturns };
    },
    setHealth,
    setOtherPlayer(point) {
      otherPlayer = point;
      draw();
    },
    addEmergencyPotion() {
      setHealth(70);
      items.push({ type: 'potion', x: Math.min(0.72, pos.x + 0.024), y: pos.y + 0.043, name: '回程藥水' });
      draw();
    },
    player() {
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      const read = copy.getContext('2d', { willReadFrequently: true });
      read.globalCompositeOperation = 'copy';
      read.drawImage(canvas, 0, 0);
      return TuohuangRules.analyzeMinimap(read.getImageData(0, 0, copy.width, copy.height), null, scale,
        false, undefined, {}, true, native).player;
    },
    nearOffsets() {
      const marks = TuohuangRules.analyzeMinimap(ctx.getImageData(0, 0, canvas.width, canvas.height), null, 1, false);
      return marks.player && marks.loot[0] && {
        x: (marks.loot[0].x - marks.player.x) * canvas.width,
        y: (marks.loot[0].y - marks.player.y) * canvas.height,
        oldKeys: TuohuangRules.movement(marks.player, marks.loot[0], 0.0065),
      };
    },
  };
}

async function verify(browser, name, scenario) {
  const context = await browser.newContext({ deviceScaleFactor: scenario.dpr ?? 1, viewport: { width: 1050, height: 760 } });
  try {
    await context.addInitScript(movement => localStorage.setItem('tuohuang-farm-settings', JSON.stringify({
      autoResume: false, map: '巨大的樹木', movement,
    })), scenario.movement ?? 'patrol');
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(fixture);
    await page.evaluate(configure, scenario);
    const panel = page.locator('#tuohuang-farm-controls');
    const status = panel.locator('[role=status]');
    if (scenario.otherPlayer) assert.equal(await page.evaluate(() => pickupFixture.player()), null,
      '半像素本人與疊在寶箱上的真白點都存在時，不能從兩者任選其一');
    if (scenario.firstKey) {
      const observed = await page.evaluate(() => pickupFixture.nearOffsets());
      assert.ok(observed && Math.abs(Math.abs(observed.x) - 1) < 1e-6 && Math.abs(observed.y) < 1e-6,
        `${name} ${JSON.stringify(observed)}`);
      assert.deepEqual(observed.oldKeys, []);
    }
    await panel.getByRole('button', { name: '接續本場', exact: true }).click({ timeout: 4000 });
    if (scenario.push) {
      await status.filter({ hasText: '在接續位置等待附近掉落' }).waitFor({ timeout: 4000 });
      await page.evaluate(() => pickupFixture.pushPlayer());
    }
    if (scenario.cancel) {
      await status.filter({ hasText: '優先走向補血藥水' }).waitFor({ timeout: 4000 });
      await page.evaluate(value => pickupFixture.setHealth(value), scenario.cancel);
      await status.filter({ hasNotText: /藥水/u }).waitFor({ timeout: 1000 });
    }
    if (scenario.interruptReturn || scenario.emergencyReturn) {
      await status.filter({ hasText: '沿來時路線返回固定中心' }).waitFor({ timeout: 6500 });
      if (scenario.emergencyReturn) await page.evaluate(() => pickupFixture.addEmergencyPotion());
      else {
        await page.keyboard.press('F8');
        const paused = await page.evaluate(() => pickupFixture.read());
        assert.deepEqual(paused.held, []);
        await page.waitForTimeout(400);
        assert.deepEqual((await page.evaluate(() => pickupFixture.read())).position, paused.position);
        await page.evaluate(() => pickupFixture.setOtherPlayer({ x: 0.33, y: 0.31 }));
        await panel.getByRole('button', { name: '接續本場', exact: true }).click();
        await status.filter({ hasText: '等待重新辨識小地圖位置' }).waitFor({ timeout: 3000 });
        await page.waitForTimeout(500);
        const ambiguous = await page.evaluate(() => pickupFixture.read());
        assert.deepEqual(ambiguous.presses, paused.presses, '同場接續看到兩個白點時保持放鍵');
        assert.deepEqual(ambiguous.held, []);
        await page.evaluate(() => pickupFixture.setOtherPlayer(null));
      }
    }
    if (scenario.expected.length) {
      await page.waitForFunction(count => pickupFixture.read().collected.length >= count, scenario.expected.length,
        { timeout: scenario.revealAfterReturn ? 10500 : scenario.cappedBatch ? 8500 : 5100 }).catch(() => {});
    } else if (scenario.lootFlicker === 'gone') {
      await page.waitForFunction(() => pickupFixture.read().loss !== null, undefined, { timeout: 5500 });
      await page.waitForTimeout(1200);
    } else await page.waitForTimeout(1650);
    if (scenario.keepPotionDirection) await page.waitForTimeout(1600);
    if (scenario.stayStill) await page.waitForTimeout(1300);
    if (scenario.revealAfterReturn) {
      if ((await page.evaluate(() => pickupFixture.read().collected.length)) === scenario.expected.length) {
        await page.waitForFunction(count => pickupFixture.read().finishedReturns.some(entry => entry.after === count),
          scenario.expected.length, { timeout: 10000 }).catch(() => {});
      }
    } else if (scenario.returnToStart) {
      await page.waitForFunction(() => pickupFixture.read().closestToStartAfterPickup <= 0.016,
        undefined, { timeout: 5000 }).catch(() => {});
    }

    const state = await page.evaluate(() => pickupFixture.read());
    const detail = `${name} ${JSON.stringify(state)} ${await status.textContent()}`;
    await page.keyboard.press('F8');
    assert.deepEqual(state.collected, scenario.expected, detail);
    if (scenario.patrolWithoutDrops) {
      assert.ok(state.presses.length >= 3, detail);
      assert.ok(state.furthestFromStart >= 0.02 && state.furthestFromStart <= 0.05, detail);
    }
    if (scenario.returnToStart) {
      assert.ok(state.closestToStartAfterPickup <= 0.016, detail);
      assert.ok(state.presses.slice((state.lastPickup ?? state.loss).presses).includes('ArrowLeft'), detail);
    }
    if (scenario.sameBatch) {
      assert.equal(state.revealedDuringWait, true, detail);
      assert.ok(state.betweenDrops[0] > 0.035, detail);
    }
    if (scenario.revealAfterReturn) {
      assert.ok(state.betweenDrops[0] <= 0.016, detail);
      const finalReturn = state.finishedReturns.find(entry => entry.after === scenario.expected.length);
      assert.ok(finalReturn?.stopped && finalReturn.distance <= 0.016, detail);
    }
    if (scenario.cappedBatch) {
      assert.ok(state.betweenDrops.slice(0, 2).every(distance => distance > 0.035), detail);
      assert.ok(state.betweenDrops[2] <= 0.016, detail);
    }
    if (scenario.stayStill) {
      assert.ok(Math.hypot(state.position.x - state.lastPickup.x, state.position.y - state.lastPickup.y) <= 0.012, detail);
      assert.deepEqual(state.held, [], detail);
    }
    if (!scenario.expected.length && !scenario.cancel && !scenario.lootFlicker && !scenario.patrolWithoutDrops) {
      if (scenario.otherPlayer || scenario.movement === 'stationary-no-pickup' || scenario.hp === 0) {
        assert.deepEqual(state.presses, [], detail);
      } else {
        assert.ok(state.furthestFromStart <= 0.05, detail);
        assert.ok(!state.statesBeforeFirstPickup.some(message => /朝寶箱|走向補血|靠近藥水/u.test(message)), detail);
      }
    }
    if (scenario.firstKey) {
      assert.equal(state.presses[0], scenario.firstKey, detail);
      assert.ok(!state.statesBeforeFirstPickup.some(message => message.includes('小範圍走位')), detail);
    }
    if (scenario.keepPotionDirection || scenario.lootFlicker === 'brief') {
      const approach = state.presses.slice(0, state.pressesAtFirstPickup);
      assert.equal(approach[0], 'ArrowRight', detail);
      assert.ok(!approach.includes('ArrowLeft'), detail);
    }
    if (scenario.lootFlicker === 'brief') assert.notEqual(state.lootHiddenAt, null, detail);
    if (scenario.keepPotionDirection) {
      const healingState = state.statesAfterFirstPickup.findIndex(message => !/藥水|F8/u.test(message));
      assert.ok(healingState >= 0, detail);
      const afterHealing = state.statesAfterFirstPickup.slice(healingState);
      assert.ok(afterHealing.every(message => !message.includes('藥水')), detail);
    }
    if (scenario.expected.includes('藥水')) assert.match(state.hp, /^\[880\/1000\]/u, detail);
    assert.deepEqual(await page.evaluate(() => pickupFixture.read().held), [], detail);
    assert.deepEqual(errors, [], detail);
    console.log(`${name} 通過`);
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  try {
    const cases = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(scenarios);
    for (const name of cases) await verify(browser, name, scenarios[name]);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
