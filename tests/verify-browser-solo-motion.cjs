'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'challenge-fixture.html')).href + '?case=camp';
const raids = {
  horntail: { mode: 'dragon-battle', room: '闇黑龍王・普通 × 1', job: '拳霸',
    hint: '打碎一座龍像選路', player: { x: -330, y: 1880 }, enemy: { type: 'boss', x: -330, y: 1110 } },
  pinkbean: { mode: 'pinkbean-battle', room: '皮卡啾・普通 × 1', job: '英雄',
    hint: '祭司的儀式　第 1／3 波　剩 7 隻', player: { x: 0, y: 700 },
    enemy: { type: 'enemy', x: 0, y: 70 } },
};

async function openBattle(page, kind, raid) {
  await page.addInitScript(({ mode, job }) => {
    localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ mode, job, autoResume: true }));
  }, raid);
  await page.goto(fixture);
  await page.locator('#tuohuang-farm-controls').waitFor();
  await page.evaluate(({ room, job }) => {
    raidFixture.room(room, job);
    document.querySelector('.crm').dataset.sologo = '1';
  }, raid);
  await page.locator('button.cv-go').click();
  await page.evaluate(({ kind, raid: { hint, job, player, enemy } }) => {
    challengeFixture.battle(kind, { hint, job, player, entities: [enemy], speed: 630 });
    window.motionEvents = [];
    for (const type of ['keydown', 'keyup']) {
      document.addEventListener(type, event => {
        if (event.isTrusted || !event.code.startsWith('Arrow')) return;
        window.motionEvents.push({ type, key: event.code, at: performance.now(),
          position: challengeFixture.state().player });
      });
    }
  }, { kind, raid });
}

async function verifyStraightWalk(page, raid) {
  await page.waitForFunction(() => window.motionEvents.some(event => event.type === 'keyup'), null, { timeout: 5000 });
  const events = await page.evaluate(() => window.motionEvents.slice(0, 2));
  const [press, release] = events;
  assert.equal(press.key, 'ArrowUp');
  assert.equal(release.type, 'keyup', JSON.stringify(events));
  const elapsed = Math.round(release.at - press.at);
  const moved = Math.round(press.position.y - release.position.y);
  assert.ok(moved >= 280 && elapsed >= 430, `首次按住 ${elapsed} ms，只移動 ${moved} 世界單位便放鍵`);
  assert.ok(release.position.y > raid.enemy.y, `放鍵前越過目標：${JSON.stringify(release.position)}`);
  const stopped = await page.waitForFunction(enemy => {
    const { player, held } = challengeFixture.state();
    const last = window.motionEvents.at(-1);
    const gap = Math.hypot(player.x - enemy.x, player.y - enemy.y);
    return !held.length && last?.type === 'keyup' && performance.now() - last.at >= 400 && gap <= 174 && { player, gap };
  }, raid.enemy, { timeout: 4500 });
  const { player, gap } = await stopped.jsonValue();
  assert.ok(player.y > raid.enemy.y, `最終站位越過目標：${JSON.stringify(player)}`);
  console.log(`${raid.room} 首次連續按住 ${elapsed} ms，向北移動 ${moved} 世界單位，距目標 ${Math.round(gap)} 停妥`);
}

async function verifyStalePosition(page, raid, refreshEnemies) {
  await page.waitForFunction(startY => {
    const { player, held } = challengeFixture.state();
    return held.includes('ArrowUp') && startY - player.y >= 155;
  }, raid.player.y, { timeout: 4500 });
  const freeze = await page.evaluate(({ refreshEnemies, enemy }) => {
    challengeFixture.update({ speed: 0 });
    if (refreshEnemies) {
      let offset = 100;
      window.enemyAnimation = setInterval(() => {
        challengeFixture.update({ entities: [{ ...enemy, x: enemy.x + offset }] });
        offset = -offset;
      }, 55);
    }
    return { at: performance.now(), player: challengeFixture.state().player };
  }, { refreshEnemies, enemy: raid.enemy });
  await page.waitForFunction(at => window.motionEvents.some(event => event.type === 'keyup' && event.at >= at),
    freeze.at, { timeout: 1000 });
  await page.waitForTimeout(700);
  const snapshot = await page.evaluate(at => ({ state: challengeFixture.state(),
    events: window.motionEvents.filter(event => event.at >= at) }), freeze.at);
  assert.deepEqual(snapshot.events.map(({ type }) => type), ['keyup'], JSON.stringify(snapshot));
  assert.deepEqual(snapshot.state.player, freeze.player);
  assert.deepEqual(snapshot.state.held, []);
  const elapsed = Math.round(snapshot.events[0].at - freeze.at);
  assert.ok(elapsed <= 465, `本人小地圖位置停更後 ${elapsed} ms 仍未放鍵`);
  await page.evaluate(({ enemy, player }) => {
    clearInterval(window.enemyAnimation);
    challengeFixture.update({ player: { x: player.x, y: player.y - 60 }, speed: 630, entities: [enemy] });
  }, { enemy: raid.enemy, player: freeze.player });
  await page.waitForFunction(at => window.motionEvents.some(event => event.type === 'keydown' && event.at > at),
    snapshot.events[0].at, { timeout: 2300 });
  console.log(`${raid.room} ${refreshEnemies ? '只有敵人位置刷新' : '小地圖重複同畫格'}時在 ${elapsed} ms 放鍵，位置更新後恢復`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    args: ['--disable-background-networking'] });
  try {
    let failures = 0;
    for (const kind of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(raids)) {
      const raid = raids[kind];
      assert.ok(raid, `未知副本 ${kind}`);
      const scenarios = {
        straight: verifyStraightWalk,
        frozen: (page, raid) => verifyStalePosition(page, raid, false),
        'enemy-refresh': (page, raid) => verifyStalePosition(page, raid, true),
      };
      for (const [scenario, verify] of Object.entries(scenarios)) {
        const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        try {
          await openBattle(page, kind, raid);
          await verify(page, raid);
          assert.deepEqual(errors, []);
        } catch (error) {
          failures += 1;
          const last = await page.evaluate(() => ({ state: globalThis.challengeFixture?.state(),
            events: globalThis.motionEvents?.slice(-6), status: document.getElementById('tuohuang-farm-controls')
              ?.shadowRoot.getElementById('farm-run-status')?.textContent }));
          console.error(raid.room, scenario, error.message, last, errors);
        } finally {
          await page.close();
        }
      }
    }
    process.exitCode = Number(failures !== 0);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
