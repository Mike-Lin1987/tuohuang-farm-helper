'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'village-fixture.html')).href;
const map = '黃昏的勇士之村';
const panel = page => page.locator('#tuohuang-farm-controls');
const resume = page => panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
const status = page => panel(page).locator('[role=status]');

async function replay(browser, { query = {}, settings = {}, dpr = 1 }, verify) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: dpr });
  try {
    await context.addInitScript(values => localStorage.setItem('tuohuang-farm-settings', JSON.stringify(values)),
      { job: '龍魔導', map, autoResume: false, movement: 'stationary-no-pickup', ...settings });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error));
    await page.goto(`${fixture}?${new URLSearchParams(query)}`);
    try {
      await verify(page);
      assert.deepEqual(errors, []);
    } catch (error) {
      console.error(await page.evaluate(() => {
        const { x, y, directions, presses, collisions, rides, trace, taken } = window.villageReplay;
        const panelStatus = document.querySelector('#tuohuang-farm-controls').shadowRoot.querySelector('[role=status]').textContent;
        return { x, y, directions, presses, collisions, rides, taken, recentTrace: trace.slice(-4), status: panelStatus };
      }));
      throw error;
    }
  } finally {
    await context.close();
  }
}

async function arrive(page, x, y, radius = 15, timeout = 27000) {
  await page.waitForFunction(({ x, y, radius }) => {
    const avatar = window.villageReplay;
    return Math.hypot(avatar.x - x, avatar.y - y) <= radius && !avatar.directions.length &&
      performance.now() - avatar.lastMotionAt >= 350;
  }, { x, y, radius }, { timeout });
}

async function staysPut(page, time = 480) {
  const before = await page.evaluate(() => {
    const { x, y, presses } = window.villageReplay;
    return { x, y, presses };
  });
  await page.waitForTimeout(time);
  assert.deepEqual(await page.evaluate(() => {
    const { x, y, presses } = window.villageReplay;
    return { x, y, presses };
  }), before);
}

async function allSites(browser, movement, automatic = false) {
  await replay(browser, { query: { x: 95, y: 361, speed: 46, ropes: 'ab', ...(automatic ? {} : { intro: map }) },
    settings: { movement, autoResume: automatic } }, async page => {
    if (!automatic) await resume(page);
    await arrive(page, 262, 78, 15, 32000);
    await staysPut(page);
    await page.evaluate(() => { window.villageReplay.ready = 'abc'; window.villageReplay.target = 1; });
    await arrive(page, 214, 436);
    await staysPut(page);
    await page.evaluate(() => { window.villageReplay.ready = 'abcd'; window.villageReplay.target = 2; });
    await arrive(page, 556, 168);
    await staysPut(page);
    await page.evaluate(() => { window.villageReplay.target = 3; });
    await arrive(page, 462, 64);
    await staysPut(page);
    assert.deepEqual(await page.evaluate(() => window.villageReplay.rides.map(ride => [ride.id, ride.type])),
      [['c', 'start'], ['c', 'arrive'], ['d', 'start'], ['d', 'arrive']]);
  });
}

const cases = {
  'preview': browser => replay(browser, { query: { ringOnly: 1 }, settings: { map: '巨大的樹木' } }, async page => {
    await resume(page);
    await arrive(page, 262, 78);
    await staysPut(page);
    const trace = await page.evaluate(() => window.villageReplay.trace);
    assert.ok(trace.some(([x, y]) => y >= 128 && y <= 158 && x >= 278 && x <= 296), '角色實際通過墓地吊橋');
  }),
  'pointer-only': browser => replay(browser, { query: { pointerOnly: 1, zoom: 2.4 }, dpr: 1.25,
    settings: { map: '巨大的樹木' } }, async page => {
    await resume(page);
    await arrive(page, 262, 78);
    await staysPut(page);
  }),
  'compact-next-boss': browser => replay(browser, { query: { x: 556, y: 168, target: 3, compact: 1, zoom: 1.6, ringOnly: 1 },
    dpr: 1.25, settings: { map: '巨大的樹木' } }, async page => {
    const terrain = () => page.evaluate(() => {
      const canvas = document.querySelector('.ix-mini canvas');
      const { width, height } = canvas;
      const ratio = Math.min(devicePixelRatio, 2) * Math.min(1.6, 1.3 * 1.6 ** 0.4);
      const image = canvas.getContext('2d').getImageData(0, 0, width, height);
      return TuohuangRules.villageMinimapMatches(image, TuohuangRules.villageProjection(width, height, ratio));
    });
    assert.equal(await terrain(), true, '幽靈之地的白點與終王標記不會遮掉小圖的地形辨識');
    await page.evaluate(() => { window.villageReplay.terrain = false; window.villageReplay.resize(1.6); });
    assert.equal(await terrain(), false, '有王標記的錯誤地形仍無法接續');
    await page.evaluate(() => { window.villageReplay.terrain = true; window.villageReplay.resize(1.6); });
    await resume(page);
    await arrive(page, 462, 64);
  }),
  'fast-mine': browser => replay(browser, { query: { x: 252, y: 78, target: 1, ropes: 'c', intro: map } }, async page => {
    await resume(page);
    await page.waitForFunction(() => window.villageReplay.rides.some(ride => ride.id === 'c' && ride.type === 'start'),
      undefined, { timeout: 6500 });
    await arrive(page, 214, 436);
    await staysPut(page);
    const { rides, keysOtherThanMovement } = await page.evaluate(() => window.villageReplay);
    assert.deepEqual(rides.map(ride => [ride.id, ride.type]), [['c', 'start'], ['c', 'arrive']]);
    assert.deepEqual([rides[1].x, rides[1].y], [234, 426]);
    assert.ok(rides[1].at - rides[0].at > 2000, '角色沿索段前進而非直接設定終點');
    assert.deepEqual(keysOtherThanMovement, []);
  }),
  'blue-mine': browser => replay(browser, { query: { x: 312, y: 281, target: 1, ropes: 'a' } }, async page => {
    await resume(page);
    await arrive(page, 214, 436);
    assert.deepEqual(await page.evaluate(() => window.villageReplay.rides.map(ride => [ride.id, ride.type, ride.x, ride.y]).slice(-1)),
      [['a', 'arrive', 196, 438]]);
  }),
  'blue-final': browser => replay(browser, { query: { x: 310, y: 78, target: 3, ropes: 'b', zoom: 1.6 }, dpr: 1.25 }, async page => {
    await resume(page);
    await arrive(page, 462, 64);
    assert.deepEqual(await page.evaluate(() => window.villageReplay.rides.map(ride => [ride.id, ride.type, ride.x, ride.y]).slice(-1)),
      [['b', 'arrive', 392, 66]]);
  }),
  'reverse-blue': browser => replay(browser, { query: { x: 414, y: 62, target: 0, ropes: 'b', compact: 1, speed: 24 } }, async page => {
    await resume(page);
    await arrive(page, 262, 78);
    assert.deepEqual(await page.evaluate(() => window.villageReplay.rides.map(ride => [ride.id, ride.type, ride.x, ride.y]).slice(-1)),
      [['b', 'arrive', 330, 84]]);
  }),
  'reverse-mine': browser => replay(browser, { query: { x: 212, y: 433, target: 0, ropes: 'a' } }, async page => {
    await resume(page);
    await arrive(page, 262, 78);
    assert.deepEqual(await page.evaluate(() => window.villageReplay.rides.map(ride => [ride.id, ride.type, ride.x, ride.y]).slice(-1)),
      [['a', 'arrive', 300, 300]]);
  }),
  'dark-with-hint': browser => replay(browser, { query: { x: 214, y: 92, target: 1, ropes: 'a', hint: 'c' } }, async page => {
    await resume(page);
    await arrive(page, 214, 436);
    assert.deepEqual(await page.evaluate(() => window.villageReplay.rides.map(ride => ride.id)), ['a', 'a']);
  }),
  'failed-rope': browser => replay(browser, { query: { x: 252, y: 78, target: 1, ropes: 'ac', blocked: 'c' } }, async page => {
    await resume(page);
    await arrive(page, 214, 436, 15, 33000);
    assert.deepEqual(await page.evaluate(() => window.villageReplay.rides.map(ride => ride.id)), ['a', 'a']);
    assert.ok(await page.evaluate(() => window.villageReplay.trace.some(([x, y]) => Math.hypot(x - 214, y - 92) <= 3.3)));
  }),
  'stop-and-recover': browser => replay(browser, { query: { x: 318, y: 220, intro: map },
    settings: { autoResume: true } }, async page => {
    await page.waitForFunction(() => window.villageReplay.y < 208);
    await page.evaluate(() => window.villageReplay.openCard());
    await page.waitForFunction(() => window.villageReplay.directions.length === 0);
    await page.waitForFunction(() => window.villageReplay.cards === 1);
    await page.evaluate(() => { window.villageReplay.player = 'double'; });
    await status(page).filter({ hasText: /等待辨識小地圖位置/u }).waitFor();
    await staysPut(page);
    await page.evaluate(() => { window.villageReplay.player = 'single'; window.villageReplay.resize(2.4); });
    await page.waitForFunction(() => window.villageReplay.directions.length > 0);
    await page.keyboard.press('F8');
    assert.match(await status(page).textContent(), /已按 F8 停止/u);
    await staysPut(page);
    await resume(page);
    await arrive(page, 262, 78);
  }),
  'wrong-terrain': browser => replay(browser, { query: { wrongTerrain: 1 } }, async page => {
    await page.evaluate(() => window.villageReplay.showBoss(0, 282, 126));
    await resume(page);
    await staysPut(page, 1000);
    assert.equal(await page.evaluate(() => window.villageReplay.presses), 0);
  }),
  'heal-before-pursuit': browser => replay(browser, { query: { x: 318, y: 215, intro: map },
    settings: { movement: 'stationary-pickup' } }, async page => {
    await page.evaluate(() => {
      window.villageReplay.setHealth(70);
      window.villageReplay.loot = [{ x: 334, y: 221, kind: 'potion' }];
    });
    await resume(page);
    await arrive(page, 262, 78);
    assert.equal(await page.evaluate(() => window.villageReplay.taken[0]?.kind), 'potion');
  }),
  'local-loot': browser => replay(browser, { query: { x: 269, y: 100, intro: map },
    settings: { movement: 'patrol' } }, async page => {
    await resume(page);
    await arrive(page, 262, 78);
    const center = await page.evaluate(() => ({ x: window.villageReplay.x, y: window.villageReplay.y }));
    await page.evaluate(() => {
      window.villageReplay.loot = [{ x: 248, y: 77, kind: 'gear' }, { x: 300, y: 64, kind: 'far-gear' }];
    });
    await page.waitForFunction(() => window.villageReplay.taken.some(drop => drop.kind === 'gear'), undefined, { timeout: 6500 });
    await arrive(page, center.x, center.y, 7);
    await staysPut(page);
    assert.deepEqual(await page.evaluate(() => window.villageReplay.taken.map(drop => drop.kind)), ['gear']);
  }),
  'moving-boss': browser => replay(browser, { query: { x: 268, y: 105, intro: map } }, async page => {
    await resume(page);
    await arrive(page, 262, 78);
    await page.evaluate(() => window.villageReplay.showBoss(0, 301, 81));
    await arrive(page, 301, 81);
    await staysPut(page);
  }),
  'patrol-all': browser => allSites(browser, 'patrol'),
  'stationary-all': browser => allSites(browser, 'stationary-pickup'),
  'no-pickup-all': browser => allSites(browser, 'stationary-no-pickup', true),
};

async function verify() {
  const selected = new Set(process.argv.slice(2));
  for (const name of selected) {
    if (!Object.hasOwn(cases, name)) throw new Error(`未辨識的回放案例 ${name}`);
  }
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM });
  try {
    for (const [name, test] of Object.entries(cases)) {
      if (selected.size && !selected.has(name)) continue;
      await test(browser);
      console.log(`黃昏離線回放通過 ${name}`);
    }
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
