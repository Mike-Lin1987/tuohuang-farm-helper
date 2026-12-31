'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'challenge-fixture.html')).href + '?case=camp';
const start = { x: -440, y: 2430 };
const enemy = { type: 'elite', x: 320, y: 2430 };

async function withBattle(browser, verify, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(() => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({
        mode: 'challenge-battle', job: '暗影神偷', autoResume: true,
      }));
    });
    await page.goto(fixture);
    await page.evaluate(({ start, enemy, options }) => {
      challengeFixture.battle('zakum', { intro: '殘暴炎魔', hint: '第 1 關：剩 3 隻', job: '暗影神偷',
        player: start, entities: [enemy], speed: 715, ...options });
      window.motionEvents = [];
      for (const type of ['keydown', 'keyup']) {
        document.addEventListener(type, event => {
          if (event.isTrusted || !event.code.startsWith('Arrow')) return;
          window.motionEvents.push({ type, key: event.code, at: performance.now(), player: challengeFixture.state().player });
        });
      }
    }, { start, enemy, options });
    await verify(page);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(verify.name, await page.evaluate(() => ({ state: window.challengeFixture?.state(),
      events: window.motionEvents?.slice(-6),
      status: document.getElementById('tuohuang-farm-controls')?.shadowRoot.querySelector('[role="status"]')?.textContent })), errors);
    throw error;
  } finally {
    await page.close();
  }
}

async function waitForAttackStop(page, target, timeout = 4800) {
  const stopped = await page.waitForFunction(target => {
    const { player, held } = challengeFixture.state();
    const latest = window.motionEvents.at(-1);
    const gap = Math.hypot(player.x - target.x, player.y - target.y);
    return gap <= 175 && !held.length && latest?.type === 'keyup' && performance.now() - latest.at >= 400 && { player, gap };
  }, target, { timeout });
  return stopped.jsonValue();
}

async function verifyStraightWalk(page) {
  await page.waitForFunction(() => window.motionEvents.some(event => event.type === 'keyup'), null, { timeout: 4500 });
  const events = await page.evaluate(() => window.motionEvents.slice(0, 2));
  assert.deepEqual(events.map(({ type, key }) => [type, key]), [['keydown', 'ArrowRight'], ['keyup', 'ArrowRight']]);
  const [press, release] = events;
  const elapsed = Math.round(release.at - press.at);
  const moved = Math.round(release.player.x - press.player.x);
  assert.ok(elapsed >= 360 && moved >= 245, `炎魔長路首次持鍵僅 ${elapsed} ms／${moved} 世界單位`);
  const { player, gap } = await waitForAttackStop(page, enemy);
  assert.ok(player.x < enemy.x, `炎魔放鍵前越過目標：${JSON.stringify(player)}`);
  console.log(`炎魔長路首次連續按住 ${elapsed} ms，向東移動 ${moved} 世界單位，距目標 ${Math.round(gap)} 停妥`);
}

async function waitForRightwardMovement(page, distance) {
  await page.waitForFunction(({ start, distance }) => {
    const { player, held } = challengeFixture.state();
    return held.includes('ArrowRight') && player.x - start.x >= distance;
  }, { start, distance }, { timeout: 4500 });
}

async function verifyFrozenPlayer(page) {
  await waitForRightwardMovement(page, 165);
  const freeze = await page.evaluate(enemy => {
    challengeFixture.update({ speed: 0 });
    let offset = 80;
    window.enemyTimer = setInterval(() => {
      challengeFixture.update({ entities: [{ ...enemy, x: enemy.x + offset }] });
      offset = -offset;
    }, 55);
    return { at: performance.now(), player: challengeFixture.state().player };
  }, enemy);
  await page.waitForFunction(at => window.motionEvents.some(event => event.type === 'keyup' && event.at >= at),
    freeze.at, { timeout: 1000 });
  await page.waitForTimeout(650);
  const after = await page.evaluate(at => ({ state: challengeFixture.state(),
    events: window.motionEvents.filter(event => event.at >= at) }), freeze.at);
  assert.deepEqual(after.events.map(({ type, key }) => [type, key]), [['keyup', 'ArrowRight']]);
  assert.deepEqual(after.state.player, freeze.player);
  assert.deepEqual(after.state.held, []);
  const elapsed = Math.round(after.events[0].at - freeze.at);
  assert.ok(elapsed <= 465, `本人位置停更後經過 ${elapsed} ms 才放鍵`);
  await page.evaluate(({ player, enemy }) => {
    clearInterval(window.enemyTimer);
    challengeFixture.update({ player: { x: player.x + 60, y: player.y }, entities: [enemy], speed: 715 });
  }, { player: freeze.player, enemy });
  await waitForRightwardMovement(page, freeze.player.x - start.x + 125);
  await page.evaluate(() => challengeFixture.update({ player: null }));
  await page.waitForFunction(() => challengeFixture.state().held.length === 0, null, { timeout: 500 });
  const count = await page.evaluate(() => window.motionEvents.length);
  await page.waitForTimeout(380);
  assert.equal(await page.evaluate(() => window.motionEvents.length), count);
  console.log(`炎魔只有敵人位置刷新時在 ${elapsed} ms 放鍵，本人位置恢復才續走，白點消失後放鍵`);
}

async function verifyChangedTarget(page) {
  await waitForRightwardMovement(page, 255);
  const west = { ...enemy, x: -475 };
  const turnedAt = await page.evaluate(west => {
    challengeFixture.update({ entities: [west], hint: '第 1 關：剩 2 隻' });
    return performance.now();
  }, west);
  await page.waitForFunction(at => window.motionEvents.some(event => event.at >= at && event.type === 'keydown' && event.key === 'ArrowLeft'),
    turnedAt, { timeout: 2000 });
  const events = await page.evaluate(at => window.motionEvents.filter(event => event.at >= at), turnedAt);
  assert.deepEqual(events.slice(0, 2).map(({ type, key }) => [type, key]), [['keyup', 'ArrowRight'], ['keydown', 'ArrowLeft']]);
  const { player: westStop } = await waitForAttackStop(page, west);
  assert.ok(westStop.x > west.x);
  await page.evaluate(enemy => challengeFixture.update({ entities: [enemy], hint: '第 1 關：剩 1 隻' }), enemy);
  const { player: eastStop } = await waitForAttackStop(page, enemy);
  assert.ok(eastStop.x - westStop.x >= 380);
  console.log('炎魔在同一關更換方向時先放開舊鍵，到站後更換敵人也能再起步');
}

const altarBoss = { type: 'boss', x: 0, y: -342 };

async function verifyLavaRecovery(page) {
  await waitForAttackStop(page, altarBoss);
  await page.evaluate(() => challengeFixture.announcement('熔岩上漲'));
  await page.waitForFunction(() => {
    const { player, held } = challengeFixture.state();
    const distance = (x, y) => Math.hypot(x - player.x, y - player.y);
    const status = document.getElementById('tuohuang-farm-controls').shadowRoot.getElementById('farm-run-status').textContent;
    return status.includes('在石台等待熔岩危險期') && !held.length &&
      [-1, 1].some(side => distance(470 * side, -250) < 100 || distance(330 * side, 20) < 100);
  }, null, { timeout: 5000 });
  const sheltered = await page.evaluate(() => {
    challengeFixture.announcement('炎魔本體');
    return { player: challengeFixture.state().player, count: window.motionEvents.length };
  });
  await page.waitForTimeout(550);
  assert.equal(await page.evaluate(() => window.motionEvents.length), sheltered.count);
  const { player } = await waitForAttackStop(page, altarBoss, 13000);
  assert.ok(Math.hypot(player.x - sheltered.player.x, player.y - sheltered.player.y) >= 195);
  console.log('炎魔在石台停妥等候熔岩危險期，危險解除後可回到首領身旁');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    args: ['--disable-background-networking'] });
  try {
    await withBattle(browser, verifyStraightWalk);
    await withBattle(browser, verifyFrozenPlayer);
    await withBattle(browser, verifyChangedTarget);
    await withBattle(browser, verifyLavaRecovery, { opened: 3, intro: '', hint: '', announcement: '炎魔本體',
      player: { x: 0, y: 95 }, entities: [altarBoss] });
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
