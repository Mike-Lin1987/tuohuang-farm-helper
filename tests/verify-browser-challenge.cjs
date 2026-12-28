'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');
const { jobs, maps } = require('../chrome-extension/rules.js');

const fixture = pathToFileURL(join(__dirname, 'challenge-fixture.html')).href + '?case=camp';
const ui = page => page.locator('#tuohuang-farm-controls');
const status = page => ui(page).locator('[role=status]');
const log = page => page.locator('#events').textContent();
const player = page => page.evaluate(() => globalThis.challengeFixture.state());

async function withPage(browser, scenario, { mode = 'challenge-battle', autoResume = true, dpr = 1, settings, setup } = {}) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: dpr });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    if (setup) await page.addInitScript(setup);
    await page.addInitScript(({ mode, autoResume, settings }) => {
      const key = 'tuohuang-farm-settings';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ mode, autoResume, job: '暗影神偷',
        plans: { 英雄: { opening: '究極突刺' }, 暗影神偷: { opening: '迴旋斬' } }, movement: 'stationary-no-pickup', ...settings }));
    }, { mode, autoResume, settings });
    await page.goto(fixture);
    await scenario(page);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function near(page, { x, y }, radius, timeout = 6500) {
  try {
    await page.waitForFunction(({ x, y, radius }) => {
      const point = globalThis.challengeFixture.state().player;
      return point && Math.hypot(point.x - x, point.y - y) <= radius;
    }, { x, y, radius }, { timeout });
  } catch (cause) {
    throw new Error(`未到達 (${x},${y}) ±${radius}：${JSON.stringify(await player(page))}；${await status(page).textContent()}`, { cause });
  }
}

async function idle(page, duration = 550) {
  await page.waitForTimeout(130);
  assert.deepEqual((await player(page)).held, []);
  const before = await log(page);
  await page.waitForTimeout(duration);
  assert.equal(await log(page), before);
}

async function verifyShaolin(browser, party) {
  await withPage(browser, async page => {
    await page.evaluate(party => {
      globalThis.challengeFixture.battle('shaolin', { party, job: '英雄', player: { x: 0, y: 775 } });
      const count = document.querySelector('.ix-chal .m i');
      count.textContent = '';
      if (party) count.insertAdjacentHTML('afterend', '<i data-extra-count></i>');
      globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }]);
    }, party);
    await page.locator('#events').filter({ hasText: '自動 究極突刺' }).waitFor({ timeout: 3500 });
    assert.equal(await ui(page).locator('#farm-job').inputValue(), '暗影神偷');
    if (party) {
      await page.evaluate(() => {
        globalThis.challengeFixture.update({ wave: '第二波 18／2,435', entities: [{ type: 'elite', x: -510, y: 70 }] });
        globalThis.raidFixture.cards('本局等級提升！Lv. 2', [{ name: '究極突刺', level: 'Lv. 1 → 2' }]);
      });
      await page.locator('#events').filter({ hasText: /自動 究極突刺\s+自動 究極突刺/u }).waitFor({ timeout: 3500 });
      await idle(page);
      assert.deepEqual((await player(page)).player, { x: 0, y: 775 });
      return;
    }
    assert.match(await status(page).textContent(), /^少林寺 · 英雄 · /u);
    await near(page, { x: 0, y: 295 }, 120);
    await page.evaluate(() => globalThis.challengeFixture.update({ wave: '第一波 314／2,435', entities: [
      { type: 'enemy', x: 665, y: 40 }, { type: 'ally', x: -280, y: 40 },
      { type: 'down', x: -170, y: 60 }, { type: 'ring', x: 130, y: 150 },
    ] }));
    await near(page, { x: 665, y: 40 }, 165);
    await status(page).filter({ hasText: '接近敵人，站定施放技能' }).waitFor({ timeout: 3600 });
    await idle(page);
    const east = await player(page);
    await page.evaluate(() => globalThis.challengeFixture.update({ wave: '第二波 18／2,435', entities: [
      { type: 'elite', x: -510, y: 70 }, { type: 'white', x: 120, y: 180 }, { type: 'ally', x: 100, y: 30 },
    ] }));
    await idle(page);
    assert.deepEqual((await player(page)).player, east.player);
    await page.evaluate(() => globalThis.challengeFixture.update({ entities: [{ type: 'enemy', x: -490, y: 70 }],
      zoom: 1.35, size: 'large' }));
    await near(page, { x: -490, y: 70 }, 165, 8500);
    await page.evaluate(() => globalThis.challengeFixture.update({ wave: '武林妖僧 38%', entities: [
      { type: 'boss', x: 0, y: -635 }, { type: 'enemy', x: -400, y: 40 },
    ] }));
    await near(page, { x: 0, y: -635 }, 170, 8500);
    await page.evaluate(() => {
      globalThis.challengeFixture.update({ wave: '全破', entities: [{ type: 'enemy', x: 390, y: 30 }] });
      globalThis.raidFixture.reward();
    });
    await idle(page);
    await ui(page).locator('.config > summary').click();
    await ui(page).locator('#farm-mode').selectOption('normal');
    await page.evaluate(() => {
      globalThis.raidFixture.result();
      document.querySelector('.ir2 .ttl > i').textContent = '少林寺・百僧陣';
    });
    await idle(page);
    await page.evaluate(() => globalThis.raidFixture.camp());
    const after = await log(page);
    await page.waitForTimeout(700);
    assert.equal(await log(page), after);
    assert.doesNotMatch(after, /自動 (?:開啟寶箱|KeyF|出發|收下)|一鍵賣裝備|回到獵人營地/u);
  }, { dpr: party ? 1.25 : 1 });
  console.log(party ? '組隊少林寺：本人起手、第二波升級與零走位' : '單人少林寺：準備、兩波、本人定位、武林妖僧及結算');
}

async function verifyRedAreas(browser, red) {
  await withPage(browser, async page => {
    await page.evaluate(red => {
      const prototype = CanvasRenderingContext2D.prototype;
      const drawImage = prototype.drawImage;
      globalThis.challengeSceneReads = 0;
      prototype.drawImage = function (source, ...args) {
        if (source.id === 'cv') globalThis.challengeSceneReads += 1;
        return drawImage.call(this, source, ...args);
      };
      const player = { x: -400, y: 40 };
      globalThis.challengeFixture.battle('shaolin', { size: 'large', wave: '第一波 314／2,435', player,
        entities: [{ type: 'enemy', x: -270, y: 40 }], warning: red ? player : null });
    }, red);
    const sceneIsRed = () => page.evaluate(() => {
      const scene = document.getElementById('cv');
      const image = scene.getContext('2d').getImageData(0, 0, scene.width, scene.height);
      const marked = globalThis.TuohuangMagnet.findHazards(image);
      return Array.from({ length: 20 }, (_, i) => (i + 1) / 21).some(x => marked(x, 0.49));
    });
    assert.equal(await sceneIsRed(), red);
    await status(page).filter({ hasText: '接近敵人，站定施放技能' }).waitFor({ timeout: 3500 });
    await idle(page);
    assert.deepEqual((await player(page)).player, { x: -400, y: 40 });
    assert.equal(await log(page), '');
    await page.evaluate(red => globalThis.challengeFixture.update({ wave: '第二波 15／2,435',
      entities: [{ type: 'enemy', x: 450, y: 40 }], warning: red ? { x: -40, y: 40, band: true } : null }), red);
    assert.equal(await sceneIsRed(), red);
    await near(page, { x: 450, y: 40 }, 170);
    const directions = [...(await log(page)).matchAll(/^自動 keydown (Arrow\w+)$/gmu)].map(match => match[1]);
    assert.deepEqual([...new Set(directions)], ['ArrowRight']);
    assert.equal((await player(page)).player.y, 40);
    await idle(page);
    assert.equal(await page.evaluate(() => globalThis.challengeSceneReads), 0);
    console.log(`少林寺${red ? '紅圈及紅帶' : '無紅區對照'}：站定不偏移，沿直線接近紅色怪物，無場景採樣`);
  });
}

async function verifyZakum(browser, party) {
  await withPage(browser, async page => {
    await page.evaluate(party => {
      globalThis.challengeFixture.battle('zakum', { party, job: '英雄', intro: '殘暴炎魔',
        hint: '第 1 關：剩 5 隻　增援還有 3 隻', player: { x: -250, y: 2570 },
        entities: [{ type: 'enemy', x: 320, y: 2430 }, { type: 'ally', x: 50, y: 2310 }] });
      globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }], party ? 'wait' : 'close');
    }, party);
    await page.locator('#events').filter({ hasText: '自動 究極突刺' }).waitFor({ timeout: 3500 });
    if (party) {
      await idle(page);
      await page.evaluate(() => {
        globalThis.challengeFixture.update({ opened: 1, hint: '門開了：往北到試煉洞窟' });
        globalThis.raidFixture.cards('本局等級提升！Lv. 2', [{ name: '究極突刺', level: 'Lv. 1 → 2' }]);
      });
      await page.locator('#events').filter({ hasText: /自動 究極突刺\s+自動 究極突刺/u }).waitFor({ timeout: 3500 });
      await page.evaluate(() => globalThis.raidFixture.reward());
      await idle(page);
      assert.deepEqual((await player(page)).player, { x: -250, y: 2570 });
      return;
    }
    await near(page, { x: 320, y: 2430 }, 175);
    await page.evaluate(() => globalThis.challengeFixture.update({ entities: [
      { type: 'boss', x: 0, y: 1420 }, { type: 'ring', x: 10, y: 2200 }, { type: 'ally', x: 10, y: 2180 },
    ] }));
    await idle(page);
    assert.ok((await player(page)).player.y > 2200);
    await page.evaluate(() => globalThis.challengeFixture.update({ opened: 1, hint: '門開了：往北到試煉洞窟' }));
    await near(page, { x: 0, y: 1700 }, 64);
    await page.evaluate(() => globalThis.challengeFixture.update({
      hint: '第 2 關：剩 1 隻', entities: [{ type: 'boss', x: -240, y: 1450 }],
    }));
    await near(page, { x: -240, y: 1450 }, 175);
    await page.evaluate(() => globalThis.challengeFixture.update({
      opened: 2, hint: '門開了：往北到通往殘暴炎魔之門', entities: [],
    }));
    await near(page, { x: 0, y: 865 }, 70);
    await page.evaluate(() => globalThis.challengeFixture.update({
      hint: '封印圖騰 3／4', entities: [{ type: 'boss', x: 350, y: 710 }],
    }));
    await near(page, { x: 350, y: 710 }, 174);
    await page.evaluate(() => globalThis.challengeFixture.update({
      opened: 3, hint: '門開了：往北到炎魔祭壇', entities: [],
    }));
    await near(page, { x: 0, y: 110 }, 75);
    await page.evaluate(() => {
      globalThis.challengeFixture.update({ hint: '', entities: [{ type: 'boss', x: 0, y: -342 }] });
      globalThis.challengeFixture.announcement('炎魔本體');
    });
    await near(page, { x: 0, y: -342 }, 168);
    await page.evaluate(() => globalThis.challengeFixture.announcement('熔岩上漲'));
    await page.waitForFunction(() => {
      const { player } = globalThis.challengeFixture.state();
      return [-1, 1].some(side => [[470 * side, -250], [330 * side, 20]].some(([x, y]) => Math.hypot(x - player.x, y - player.y) < 100));
    }, null, { timeout: 5500 });
    await page.evaluate(() => {
      globalThis.challengeFixture.announcement('');
      globalThis.challengeFixture.update({ entities: [{ type: 'boss', x: 0, y: -342 }] });
    });
    await idle(page);
    await page.evaluate(() => globalThis.challengeFixture.announcement('討伐成功'));
    await page.evaluate(() => globalThis.raidFixture.reward());
    await idle(page);
    assert.doesNotMatch(await log(page), /自動 (?:開啟寶箱|KeyF|出發|收下)|一鍵賣裝備/u);
  }, { dpr: party ? 1.25 : 1 });
  console.log(party ? '組隊炎魔：本人起手、等待隊友、過門選卡與手動領獎' : '單人炎魔：三關／過門、圖騰、祭壇、石台及手動領獎');
}

async function verifyCoveredZakumBody(browser) {
  await withPage(browser, async page => {
    await page.evaluate(() => globalThis.challengeFixture.battle('zakum', { opened: 3, announcement: '炎魔本體',
      player: { x: 27.19, y: -161.73 }, entities: [] }));
    for (const type of [null, 'ring', 'ally']) {
      await page.evaluate(type => globalThis.challengeFixture.update({ entities: type ? [{ type, x: 0, y: -342 }] : [] }), type);
      await idle(page, 680);
      assert.equal(await log(page), '');
    }
    await page.evaluate(() => globalThis.challengeFixture.update({ entities: [{ type: 'boss', x: 0, y: -342 }] }));
    await near(page, { x: 0, y: -342 }, 168);
    assert.match(await log(page), /^自動 keydown ArrowUp$/mu);
    await idle(page, 850);
  });
  await withPage(browser, async page => {
    await page.evaluate(() => {
      globalThis.challengeFixture.battle('zakum', { opened: 1, intro: '殘暴炎魔', hint: '第 2 關：剩 1 隻',
        player: { x: -45, y: 1740 }, entities: [{ type: 'boss', x: -240, y: 1450 }] });
      globalThis.challengeFixture.update({ speed: 0 });
    });
    await page.waitForFunction(() => /自動 keydown Arrow/u.test(document.getElementById('events').textContent), null, { timeout: 3800 });
    await page.evaluate(() => globalThis.challengeFixture.update({ speed: 715, player: { x: -121.54, y: 1621.24 } }));
    await near(page, { x: -240, y: 1450 }, 175);
    await idle(page, 850);
  });
  console.log('DPR 1 固定兩個首領停點驗收實心殘部，進入原攻擊驗收半徑後停步，空畫面／紅環／隊友均零送鍵');
}

async function verifyStopping(browser) {
  await withPage(browser, async page => {
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ hint: '第 1 關：剩 1 隻' });
      globalThis.raidFixture.cards();
    });
    await ui(page).locator('#start').click();
    await idle(page);
    assert.equal(await log(page), '');
    await page.keyboard.press('F8');
    await page.evaluate(() => globalThis.raidFixture.setHint('封印圖騰 1／4'));
    await idle(page);
    assert.equal(await log(page), '');
    await ui(page).locator('#start').click();
    await page.locator('#events').filter({ hasText: '自動 迴旋斬' }).waitFor();
    await page.evaluate(() => {
      globalThis.challengeFixture.battle('shaolin', { wave: '第一波 20／2,435',
        player: { x: -260, y: 280 }, entities: [{ type: 'boss', x: 550, y: -195 }] });
      globalThis.challengeFixture.onMove(() => {
        globalThis.challengeFixture.onMove(null);
        globalThis.raidFixture.cards('選一個道具', [{ name: '不允許的道具' }]);
      });
    });
    await page.waitForFunction(() => Boolean(document.querySelector('.ic-win')));
    assert.equal((await log(page)).split('\n').filter(line => /^自動 keydown Arrow/u.test(line)).length, 1);
    await idle(page);
    await page.evaluate(() => document.getElementById('modal').replaceChildren());
    await near(page, { x: 260, y: -20 }, 245);
    await page.keyboard.press('w');
    await idle(page);
    await ui(page).locator('#start').click();
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await idle(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await near(page, { x: 550, y: -195 }, 170);
    await page.evaluate(() => {
      globalThis.challengeFixture.update({ entities: [{ type: 'elite', x: -475, y: 30 }] });
      globalThis.challengeFixture.onMove(() => {
        globalThis.challengeFixture.onMove(null);
        document.getElementById('tuohuang-farm-controls').dispatchEvent(new Event('tuohuang-farm-unload'));
        document.body.dataset.unloaded = '1';
      });
    });
    await page.waitForFunction(() => document.body.dataset.unloaded === '1' && window.challengeFixture.state().held.length === 0);
    await idle(page);
  });
  console.log('未知場次、準備中 F8、同步牌窗、手動走位、隱藏和卸載均釋鍵');
}

async function verifyMigration(browser) {
  await withPage(browser, async page => {
    assert.equal(await ui(page).locator('#farm-mode').inputValue(), 'challenge-battle');
    assert.equal(await ui(page).locator('#farm-auto-resume').isChecked(), false);
    await page.reload();
    assert.equal(await ui(page).locator('#farm-auto-resume').isChecked(), false);
    await page.evaluate(() => {
      globalThis.challengeFixture.battle('zakum', { hint: '封印圖騰 0／4',
        player: { x: -230, y: 770 }, entities: [{ type: 'boss', x: 350, y: 890 }] });
      globalThis.raidFixture.cards();
    });
    await idle(page);
    assert.equal(await log(page), '');
    await ui(page).locator('#start').click();
    await page.locator('#events').filter({ hasText: '自動 迴旋斬' }).waitFor();
    await near(page, { x: 350, y: 890 }, 164);
  }, { mode: 'raid-skills' });
  console.log('舊炎魔設定遷移保留配法，重載仍需玩家啟動新模式');
}

async function verifyContactAndFreeze(browser) {
  const downs = async page => (await log(page)).split('\n').filter(line => line.startsWith('自動 keydown Arrow')).length;
  await withPage(browser, async page => {
    await page.evaluate(() => {
      const indicator = document.getElementById('tuohuang-farm-controls').shadowRoot.querySelector('[role=status]');
      const trace = globalThis.contactTrace = { presses: [] };
      document.addEventListener('keydown', event => {
        if (!event.isTrusted && event.code.startsWith('Arrow')) trace.presses.push(performance.now());
      });
      const next = [{ type: 'elite', x: 510, y: 230 }];
      const contact = new MutationObserver(() => {
        if (!indicator.textContent.includes('接近敵人，站定施放技能')) return;
        contact.disconnect();
        trace.startedAt = performance.now();
        trace.firstContact = globalThis.challengeFixture.state();
        globalThis.challengeFixture.update({ entities: next });
        setTimeout(() => {
          trace.progressAt = performance.now();
          globalThis.challengeFixture.update({ wave: '第一波 16／2,435', entities: next });
        }, 570);
      });
      contact.observe(indicator, { childList: true });
      globalThis.challengeFixture.battle('shaolin', { wave: '第一波 15／2,435',
        player: { x: 0, y: 505 }, entities: [{ type: 'enemy', x: 0, y: 100 }, ...next] });
    });
    await page.waitForFunction(() => globalThis.contactTrace.presses.some(time => time > globalThis.contactTrace.progressAt),
      null, { timeout: 6800 });
    const trace = await page.evaluate(() => globalThis.contactTrace);
    assert.ok(trace.presses.some(time => time < trace.startedAt));
    assert.ok(Math.hypot(trace.firstContact.player.x, trace.firstContact.player.y - 100) <= 170);
    assert.deepEqual(trace.firstContact.held, []);
    assert.deepEqual(trace.presses.filter(time => time >= trace.startedAt && time < trace.startedAt + 570), []);
  });
  await withPage(browser, async page => {
    await page.evaluate(() => {
      globalThis.challengeFixture.battle('shaolin', { wave: '第一波 10／2,435',
        player: { x: 0, y: 505 }, entities: [{ type: 'enemy', x: 395, y: 85 }] });
      globalThis.challengeFixture.update({ speed: 0 });
    });
    await page.waitForFunction(() => document.getElementById('events').textContent.includes('自動 keydown Arrow'));
    await page.waitForTimeout(1700);
    const stopped = await downs(page);
    assert.ok(stopped > 0 && stopped <= 4, `凍結仍發出 ${stopped} 個方向鍵`);
    assert.deepEqual((await player(page)).held, []);
    await page.waitForTimeout(700);
    assert.equal(await downs(page), stopped);
  });
  console.log('首次確認可攻擊後遮住敵點不重送方向鍵，更新進度後可換目標，凍結僅允許有限脈衝');
}

async function verifyTeamTerrainAndElite(browser) {
  await withPage(browser, async page => {
    await page.evaluate(() => globalThis.challengeFixture.battle('shaolin', { wave: '第一波 10／2,435',
      player: { x: 0, y: 760 }, size: 'normal',
      entities: [{ type: 'enemy', x: 0, y: 40 }, { type: 'ally', x: -1150, y: 68 }, { type: 'down', x: 1120, y: 128 }] }));
    await near(page, { x: 0, y: 40 }, 165, 6200);
    const terrain = await page.evaluate(() => {
      const canvas = document.querySelector('.ix-mini canvas');
      const ctx = canvas.getContext('2d');
      return TuohuangRules.challengeTerrainMatches('zakum', ctx.getImageData(0, 0, canvas.width, canvas.height), 1);
    });
    assert.equal(terrain, false);
  });
  await withPage(browser, async page => {
    await page.evaluate(() => globalThis.challengeFixture.battle('zakum', { intro: '殘暴炎魔', size: 'normal',
      hint: '第 1 關：剩 1 隻', player: { x: -96, y: 2288 },
      entities: [{ type: 'elite', x: 276, y: 2490 }, { type: 'ally', x: 407, y: 2580 }, { type: 'ring', x: 385, y: 2470 }] }));
    await near(page, { x: 276, y: 2490 }, 171, 5500);
    await page.evaluate(() => globalThis.challengeFixture.update({ hint: '第 2 關：剩 1 隻', opened: 1,
      player: { x: 279, y: 1605 }, entities: [{ type: 'enemy', x: -392, y: 1670 }, { type: 'down', x: -320, y: 1600 }] }));
    await near(page, { x: -392, y: 1670 }, 179, 7500);
    await page.evaluate(() => globalThis.challengeFixture.update({ hint: '第 2 關：剩 0 隻', entities: [
      { type: 'ring', x: 198, y: 1550 }, { type: 'down', x: 252, y: 1480 },
      { type: 'orange-ring', x: -130, y: 1450 }, { type: 'ally', x: -88, y: 1500 },
    ] }));
    await status(page).filter({ hasText: '等待可確認的戰鬥目標' }).waitFor({ timeout: 2500 });
    await idle(page);
  });
  console.log('少林遮擋下確認地形並排除錯圖，炎魔辨識菁英與小怪殘部，同色裝備環零走位');
}

async function verifyLateParty(browser) {
  await withPage(browser, async page => {
    await page.evaluate(() => {
      globalThis.challengeFixture.battle('shaolin', { wave: '第一波 10／2,435', player: { x: -400, y: 40 },
        entities: [{ type: 'enemy', x: 620, y: 40 }] });
    });
    await page.waitForFunction(() => globalThis.challengeFixture.state().held.includes('ArrowRight'));
    await page.keyboard.down('ArrowRight');
    const handoff = await page.evaluate(() => globalThis.handoff);
    assert.deepEqual(handoff.held, ['ArrowRight'], '切換時助手先前送出的右鍵仍在按住');
    await page.evaluate(() => {
      globalThis.challengeFixture.update({ speed: 0 });
      document.querySelector('.ix-comm').remove();
      globalThis.raidFixture.cards();
    });
    await page.locator('#events').filter({ hasText: '自動 迴旋斬' }).waitFor({ timeout: 3500 });
    await page.keyboard.up('ArrowRight');
    const expected = '手動 keydown ArrowRight\n自動 迴旋斬\n手動 keyup ArrowRight\n';
    await page.waitForTimeout(950);
    assert.equal((await log(page)).slice(handoff.offset), expected);
  }, { setup: () => {
    window.addEventListener('keydown', event => {
      if (!event.isTrusted || event.code !== 'ArrowRight' || globalThis.handoff) return;
      const hud = document.querySelector('#hud .ih');
      if (!hud) return;
      globalThis.handoff = {
        held: globalThis.challengeFixture.state().held,
        offset: document.getElementById('events').textContent.length,
      };
      hud.insertAdjacentHTML('beforeend', '<div class="ix-comm" hidden>組隊通訊</div>');
    }, true);
  } });
  console.log('同一 HUD 晚出現組隊訊號，助手不放開玩家正按住的同鍵，訊號移除後仍選卡');
}

async function verifyMarkers(browser) {
  await withPage(browser, async page => {
    const results = await page.evaluate(() => [1, 1.25, 2.25].map(scale => {
      const canvas = document.createElement('canvas');
      canvas.width = 145;
      canvas.height = 119;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const counts = { scale, player: 0, common: 0, elite: 0, boss: 0, unsafe: 0 };
      const point = (x, y, radius, color, outline) => {
        ctx.beginPath();
        ctx.arc(x, y, radius * scale, 0, 2 * Math.PI);
        if (color) {
          ctx.fillStyle = color;
          ctx.fill();
        }
        if (outline) {
          ctx.lineWidth = 1.2 * scale;
          ctx.strokeStyle = outline;
          ctx.stroke();
        }
      };
      for (let index = 0; index < 64; index += 1) {
        const dx = (index % 8 + 0.5) / 8;
        const dy = (Math.floor(index / 8) + 0.5) / 8;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(255,255,255,.10)';
        ctx.fillRect(0, 0, 145, 119);
        point(25 + dx, 29 + dy, 3, 'white', 'rgba(0,0,0,.75)');
        point(51 + dx, 54 + dy, 1.5, '#ff4a4a');
        point(78 + dx, 58 + dy, 2.6, '#ff9a2e');
        point(108 + dx, 75 + dy, 3.2, '#ff3b3b', 'rgba(0,0,0,.75)');
        point(56 + dx, 93 + dy, 6, null, '#ff3b3b');
        point(112 + dx, 27 + dy, 3.2, '#5ff0d8', 'rgba(0,0,0,.75)');
        ctx.fillStyle = '#ff4a4a';
        ctx.fillRect(121, 91, 1, 1);
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const marks = TuohuangRules.analyzeMinimap(image, null, scale, false, undefined, {}, true, true, false, true);
        if (marks.player && marks.player.x * image.width < 35) counts.player += 1;
        for (const mark of marks.enemies) {
          const x = mark.x * image.width;
          const y = mark.y * image.height;
          if (!mark.boss && Math.abs(x - 52) <= 4 && Math.abs(y - 55) <= 4) counts.common += 1;
          else if (!mark.boss && Math.abs(x - 79) <= 4 && Math.abs(y - 59) <= 4) counts.elite += 1;
          else if (mark.boss && Math.abs(x - 109) <= 4 && Math.abs(y - 76) <= 4) counts.boss += 1;
          else counts.unsafe += 1;
        }
      }
      return counts;
    }));
    for (const counts of results) {
      assert.deepEqual(counts, { scale: counts.scale, player: 64, common: 64, elite: 64, boss: 64, unsafe: 0 });
    }
    console.log('三種畫布倍率共 192 組子像素，本人與實心敵點正確，隊友、掉落環及雜訊零誤認');
  });
}

async function verifyOrdinary(browser) {
  for (const [index, job] of jobs.entries()) {
    for (const automatic of [false, true]) {
      const map = maps[(index + Number(automatic) * 3) % maps.length].name;
      const opening = '指定起手' + job;
      const fallback = '一般優先' + job;
      const chosen = automatic ? opening : fallback;
      const other = jobs[(index + 1) % jobs.length];
      await withPage(browser, async page => {
        await page.evaluate(({ job, map, opening, fallback, automatic }) => {
          globalThis.raidFixture.battle({ intro: map, job });
          globalThis.raidFixture.cards('選一個起手技能', [
            { name: '較高品質', tier: 4 }, { name: fallback }, { name: automatic ? opening : '其他技能' },
          ]);
        }, { job, map, opening, fallback, automatic });
        if (!automatic) await ui(page).locator('#start').click();
        await page.locator('#events').filter({ hasText: `自動 ${chosen}` }).waitFor({ timeout: 3500 });
        if (!automatic) {
          await page.evaluate(opening => globalThis.raidFixture.cards('本局等級提升！Lv. 2',
            [{ name: opening, tag: '新技能', level: 'Lv. 1' }, { name: '原有技能', level: 'Lv. 2 → 3' }]), opening);
          await page.locator('#events').filter({ hasText: `自動 ${opening}` }).waitFor({ timeout: 3500 });
        }
        assert.doesNotMatch(await log(page), /自動 (?:較高品質|其他技能|原有技能|keydown)/u);
      }, { mode: 'normal', autoResume: automatic, settings: { job: other, plans: { [job]: { opening, skills: [fallback] } } } });
    }
  }
  console.log('14 職業、8 張一般圖共 28 組手動與自動接續，核對本人配法與稍後補起手');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined, args: ['--disable-background-networking'] });
  try {
    const target = process.argv[2];
    if (!target || target === 'markers') await verifyMarkers(browser);
    if (!target || target === 'shaolin') for (const party of [false, true]) await verifyShaolin(browser, party);
    if (!target || target === 'red-areas') for (const red of [false, true]) await verifyRedAreas(browser, red);
    if (!target || target === 'zakum') for (const party of [false, true]) await verifyZakum(browser, party);
    if (!target || target === 'zakum' || target === 'body') await verifyCoveredZakumBody(browser);
    if (!target || target === 'stop') await verifyStopping(browser);
    if (!target || target === 'migration') await verifyMigration(browser);
    if (!target || target === 'ordinary') await verifyOrdinary(browser);
    if (!target || target === 'contact') await verifyContactAndFreeze(browser);
    if (!target || target === 'team') await verifyTeamTerrainAndElite(browser);
    if (!target || target === 'late-party') await verifyLateParty(browser);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
