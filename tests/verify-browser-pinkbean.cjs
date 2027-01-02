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
const events = page => page.locator('#events').textContent();
const state = page => page.evaluate(() => challengeFixture.state());
const update = (page, options) => page.evaluate(options => challengeFixture.update(options), options);
const arrows = async page => [...(await events(page)).matchAll(/^自動 keydown (Arrow\w+)$/gmu)].map(match => match[1]);
const spawn = { x: 0, y: 700 };
const ritual = '祭司的儀式　第 1／3 波　剩 7 隻';
const guard = { type: 'enemy', x: 540, y: 650 };
const hint = (stage, down = 0) => `第 ${stage}／5 階段　神像 ${stage === down ? 0 : 100}%　倒 ${down}／${stage}`;
const lateHint = '第 3／5 階段　神像 71%　倒 1／3';
const huiQin = { type: 'boss', x: -540, y: -500 };
const waitingForRoute = '等待可確認的安全路線，已停步。';

async function withPage(browser, check, { mode = 'pinkbean-battle', autoResume = true, dpr = 1, raidPlanJob } = {}) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: dpr });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(({ mode, autoResume, raidPlanJob }) => {
      const key = 'tuohuang-farm-settings';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
        mode, autoResume, job: '暗影神偷', raidPlanJob,
        plans: { 英雄: { opening: '究極突刺' }, 暗影神偷: { opening: '迴旋斬' }, 箭神: { opening: '鳳凰' } },
      }));
    }, { mode, autoResume, raidPlanJob });
    await page.goto(fixture);
    await panel(page).waitFor();
    await check(page);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(await panel(page).locator('#farm-run-status').textContent(), await state(page), (await events(page)).slice(-400), errors);
    throw error;
  } finally {
    await context.close();
  }
}

function prepareRoom(page, { stage = '皮卡啾・普通 × 1', job = '英雄', solo = true, roster = false } = {}) {
  return page.evaluate(({ stage, job, solo, roster }) => {
    raidFixture.room(stage, job);
    const room = document.querySelector('.crm.crm-st[data-phase]');
    if (solo) room.dataset.sologo = '1';
    else room.querySelector('.cv-go small').textContent = '等待隊友';
    if (roster) room.querySelector('.cv-cards').insertAdjacentHTML('beforeend', '<button data-who="other">其他人</button>');
  }, { stage, job, solo, roster });
}

async function enter(page, {
  stage = '皮卡啾・普通 × 1', job = '英雄', liveJob = job, solo = true, trusted = true, party = false, roster = false,
  loader, keepRoom = false, loadingParty = false, replaceRoot = false, loadingJob = job, loadingStage = '皮卡啾・普通',
  zoom = 1, size = 'small', afterDeparture, duringLoad, progress = ritual, intro = '皮卡啾', boss = '',
  entities = [guard], skills,
} = {}) {
  if (stage !== null) {
    await prepareRoom(page, { stage, job, solo, roster });
    if (trusted) await page.locator('.cv-go').click();
    else await page.evaluate(() => document.querySelector('.cv-go').click());
    if (afterDeparture) await afterDeparture(page);
  }
  if (loader === 'inline') {
    await page.evaluate(({ loadingStage, loadingJob }) => {
      raidFixture.loading(loadingStage, loadingJob, true);
      document.querySelector('.cv-lcards .pc:not(:has(.pc-you))').remove();
    }, { loadingStage, loadingJob });
  } else if (loader === 'native') {
    await page.evaluate(({ loadingStage, loadingJob, keepRoom, loadingParty }) => {
      const windows = document.getElementById('windows');
      if (!keepRoom) windows.replaceChildren();
      windows.insertAdjacentHTML('beforeend', '<div class="crm crm-loadroot"><div class="crm-st">' +
        '<div class="cv-load in"><div class="cv-lhead"><div class="cv-banner"><b></b></div></div>' +
        '<div class="cv-lcards"><div class="pc"><span class="pc-tab"></span><span class="pc-you">你</span></div></div>' +
        '</div></div></div>');
      const load = windows.querySelector('.cv-load');
      load.querySelector('.cv-banner b').textContent = loadingStage;
      load.querySelector('.pc-tab').textContent = loadingJob;
      if (loadingParty) load.querySelector('.cv-lcards').insertAdjacentHTML('beforeend', '<div class="pc">其他人</div>');
    }, { loadingStage, loadingJob, keepRoom, loadingParty });
  }
  if (loader) await status(page).filter({ hasText: '正在讀取' }).waitFor({ timeout: 2100 });
  if (loader && duringLoad) await duringLoad(page);
  if (loader === 'native') {
    await page.evaluate(replaceRoot => {
      const node = document.querySelector(replaceRoot ? '.crm-loadroot' : '.crm-loadroot .cv-load');
      node.replaceWith(node.cloneNode(true));
    }, replaceRoot);
    await page.waitForTimeout(310);
  }
  await page.evaluate(({ liveJob, party, zoom, size, spawn, progress, intro, boss, entities, skills }) => {
    challengeFixture.battle('pinkbean', { intro, hint: progress, boss, job: liveJob,
      party, zoom, size, player: spawn, entities });
    if (!skills) return;
    const row = document.querySelector('#hud .ih-skills');
    row.replaceChildren();
    for (const name of skills) {
      const item = document.createElement('span');
      item.className = 'ih-slot';
      const img = document.createElement('img');
      Object.assign(img, { className: 'ih-ico', alt: name, width: 20, height: 20 });
      item.append(img);
      row.append(item);
    }
  }, { liveJob, party, zoom, size, spawn, progress, intro, boss, entities, skills });
}

function opening(page) {
  return page.evaluate(() => raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }]));
}

function seeEvent(page, text) {
  return page.locator('#events').filter({ hasText: text }).waitFor({ timeout: 3200 });
}

function seeStatus(page, text) {
  return status(page).filter({ hasText: text }).waitFor({ timeout: 3300 });
}

async function near(page, { x, y }, radius = 178) {
  await page.waitForFunction(({ x, y, radius }) => {
    const { player } = challengeFixture.state();
    return player && Math.hypot(player.x - x, player.y - y) <= radius;
  }, { x, y, radius }, { timeout: 6200 });
}

async function onWhiteStone(page, { x, y }) {
  await page.waitForFunction(({ x, y }) => {
    const { player } = challengeFixture.state();
    return player && Math.abs(player.x - x) <= 148 && Math.abs(player.y - y) <= 63;
  }, { x, y }, { timeout: 6200 });
  await page.waitForTimeout(200);
  const { player } = await state(page);
  assert.ok(Math.abs(player.x - x) < 190 && Math.abs(player.y - y) < 95);
}

async function quiet(page, before, wait = 420) {
  const previous = before ?? await arrows(page);
  await page.waitForTimeout(wait);
  assert.deepEqual(await arrows(page), previous);
  assert.deepEqual((await state(page)).held, []);
}

function signal(page, { boss = '', pointer } = {}) {
  return page.evaluate(({ boss, pointer }) => {
    const hud = document.querySelector('#hud .ih');
    for (const element of hud.querySelectorAll('.ih-boss, .ix-cp.ev')) element.remove();
    if (boss) {
      hud.insertAdjacentHTML('beforeend', '<div class="ih-boss"><span class="ih-boss-n"></span></div>');
      hud.querySelector('.ih-boss-n').textContent = 'BOSS・' + boss + '　Lv.175';
    }
    if (pointer) {
      hud.insertAdjacentHTML('beforeend', '<div class="ix-cp ev"><span class="ic"><b></b></span></div>');
      const element = hud.querySelector('.ix-cp.ev');
      element.title = pointer.title;
      element.querySelector('.ic b').textContent = pointer.marker;
    }
  }, { boss, pointer });
}

async function verifyNative(browser) {
  for (const { loader, keepRoom } of [{ loader: 'native' }, { loader: 'native', keepRoom: true }, { loader: 'inline' }]) {
    await withPage(browser, async page => {
      await enter(page, { loader, keepRoom, liveJob: '' });
      await opening(page);
      await seeEvent(page, '自動 究極突刺');
      await seeStatus(page, '普通皮卡啾 · 英雄');
      await near(page, guard);
      assert.ok((await arrows(page)).includes('ArrowRight'));
    });
  }
  console.log('普通皮卡啾本人出發、獨立讀取根及原房保留、讀取內層重繪、短暫缺 HUD 職業與本人起手');
}

async function verifyPhases(browser) {
  await withPage(browser, async page => {
    await enter(page, { zoom: 1.55, size: 'large' });
    await near(page, guard);
    await seeStatus(page, /已接近祭司守衛|等待可確認的安全路線/u);
    await update(page, { hint: '祭司的儀式　第 1／3 波　剩 0 隻', entities: [guard] });
    await seeStatus(page, '等待皮卡啾下一階段');
    await quiet(page);
    const priestWaves = [
      { number: 2, point: { type: 'enemy', x: 300, y: 610 }, player: { x: -45, y: 610 } },
      { number: 3, point: { type: 'elite', x: -350, y: 600 }, player: { x: 20, y: 610 } },
    ];
    for (const { number, point, player } of priestWaves) {
      await update(page, { player, entities: [point], hint: `祭司的儀式　第 ${number}／3 波　剩 2 隻` });
      await near(page, point);
    }
    await update(page, { hint: '儀式完成了…' });
    await seeStatus(page, '等待皮卡啾下一階段');
    await quiet(page);

    const statues = [
      { name: '賢者所羅門', x: -1000, y: -150, from: { x: -705, y: 95 } },
      { name: '賢者雷克斯', x: 1000, y: -150, from: { x: 685, y: 70 } },
      { name: '輝沁', x: -540, y: -500, from: { x: -272, y: -260 } },
      { name: '穆寧', x: 540, y: -500, from: { x: 290, y: -270 } },
      { name: '艾莉爾', x: 0, y: -640, from: { x: 0, y: -305 } },
    ];
    for (const [i, statue] of statues.entries()) {
      const stage = i + 1;
      await signal(page, i % 2 === 0 ? {} : { boss: statue.name });
      const inactive = statues.slice(stage).map(point => ({ ...point, type: 'boss' }));
      const active = i % 2 === 0 ? [{ ...statue, type: 'boss' }] : [];
      await update(page, { hint: hint(stage), player: statue.from, entities: [...inactive, ...active] });
      await seeStatus(page, '前往' + statue.name);
      await near(page, statue);
      await update(page, { hint: hint(stage, stage) });
      await seeStatus(page, '等待皮卡啾下一階段');
      await quiet(page, undefined, 240);
    }
    await signal(page);
    await update(page, { hint: '封印解開中…' });
    await seeStatus(page, '等待皮卡啾下一階段');
    await quiet(page);
  }, { dpr: 1.25 });
  console.log('原生高 DPI 放大小地圖：三波祭司、五階段對應神像、主血條備援及換階停步');
}

async function verifyMechanics(browser) {
  await withPage(browser, async page => {
    await enter(page, { size: 'large', zoom: 1.45 });
    await update(page, { hint: hint(5), player: { x: 90, y: 265 }, entities: [{ type: 'boss', x: 1000, y: -150 }] });
    await seeStatus(page, '前往賢者雷克斯');

    const throne = { x: 0, y: -640 };
    const stone = { x: 290, y: 590 };
    await signal(page, { boss: '賢者雷克斯' });
    await update(page, { player: { x: 115, y: 240 }, entities: [
      { type: '癒', ...throne }, ...[[-650, 250], [650, 250], [-290, 590], [290, 590]]
        .map(([x, y]) => ({ type: '台', x, y })),
    ] });
    await seeStatus(page, '前往白石台躲避毒霧');
    await onWhiteStone(page, stone);
    await quiet(page);
    await update(page, { player: { x: 0, y: -235 }, entities: [{ type: '癒', ...throne }] });
    await seeStatus(page, '前往治癒中的艾莉爾');
    await near(page, throne);

    await signal(page, { pointer: { title: '寶座上的皮卡啾', marker: '癒' } });
    await update(page, { hint: '皮卡啾 89%', player: { x: 75, y: -235 }, entities: [] });
    await seeStatus(page, waitingForRoute);
    await quiet(page);
    await signal(page, { pointer: { title: '寶座上的皮卡啾', marker: '座' } });
    await seeStatus(page, '前往寶座上的皮卡啾');
    await near(page, throne);
    await signal(page);
    await update(page, { player: { x: 0, y: -250 }, entities: [{ type: '座', ...throne }] });
    await seeStatus(page, '前往寶座上的皮卡啾');
    await near(page, throne);

    await update(page, { player: { x: 0, y: 100 }, entities: [
      { type: 'ring', x: 350, y: 130 }, { type: 'enemy', x: -130, y: 255 },
    ] });
    await seeStatus(page, waitingForRoute);
    await quiet(page);
    for (const boss of [{ x: -470, y: -125 }, { x: 530, y: 160 }]) {
      await update(page, { entities: [{ type: 'boss', ...boss }, { type: 'ring', x: -120, y: 100 }] });
      await seeStatus(page, '前往皮卡啾');
      await near(page, boss);
    }
  }, { dpr: 1.25 });
  await withPage(browser, async page => {
    await enter(page);
    await update(page, { hint: hint(5), player: { x: 290, y: 320 },
      entities: [{ type: '台', x: 290, y: 590 }] });
    await seeStatus(page, '前往白石台躲避毒霧');
    await onWhiteStone(page, { x: 290, y: 590 });
    await quiet(page);
  });
  console.log('毒霧白石台優先、治癒圓標、王座即時指標及小地圖、追本體且忽略小怪與掉落紅環');
}

async function verifyMarkerSizes(browser) {
  for (const size of ['small', 'normal']) {
    await withPage(browser, async page => {
      await enter(page, { size });
      await update(page, { hint: hint(5), player: { x: 430, y: 0 }, entities: [{ type: '癒', x: 360, y: -640 }] });
      await seeStatus(page, waitingForRoute);
      await quiet(page, []);
      await update(page, { entities: [{ type: '癒', x: 0, y: -640 }] });
      await seeStatus(page, '前往治癒中的艾莉爾');
      await near(page, { x: 0, y: -640 });
    });
  }
  console.log('DPR 1 未縮放的小及一般尺寸小地圖能辨識正確錨點的治癒指標，忽略外來同色環');
}

function flipMode(page) {
  return panel(page).locator('#farm-mode').evaluate(mode => {
    for (const value of ['raid-cards', 'pinkbean-battle']) {
      mode.value = value;
      mode.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
}

function useCardsMode(page) {
  return panel(page).locator('#farm-mode').evaluate(mode => {
    mode.value = 'raid-cards';
    mode.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

async function verifyRevokedMode(browser) {
  for (const boundary of ['afterDeparture', 'duringLoad']) {
    await withPage(browser, async page => {
      await enter(page, { loader: 'native', [boundary]: useCardsMode });
      await opening(page);
      await seeEvent(page, '自動 究極突刺');
      await seeStatus(page, '請自行走位');
      await quiet(page, []);
    });
  }
  await withPage(browser, async page => {
    await enter(page);
    await page.evaluate(() => challengeFixture.onMove(() => {
      challengeFixture.onMove(null);
      const mode = document.getElementById('tuohuang-farm-controls').shadowRoot.getElementById('farm-mode');
      for (const value of ['raid-cards', 'pinkbean-battle']) {
        mode.value = value;
        mode.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }));
    await seeStatus(page, '已停止本場自動戰鬥');
    assert.equal((await arrows(page)).length, 1);
    await quiet(page);
  });
  await withPage(browser, async page => {
    await enter(page);
    await seeStatus(page, '前往祭司守衛');
    await page.evaluate(() => {
      document.querySelector('#windows').innerHTML =
        '<div class="u2-scr-pause"><div class="ip2"><button class="go" data-r="resume">繼續拓荒</button></div></div>';
    });
    await seeStatus(page, '自動戰鬥已暫停');
    const before = await arrows(page);
    await useCardsMode(page);
    await page.evaluate(() => document.querySelector('.u2-scr-pause').remove());
    await opening(page);
    await start(page).click();
    await seeEvent(page, '自動 究極突刺');
    await seeStatus(page, '請自行走位');
    await quiet(page, before);
  });

  await withPage(browser, async page => {
    await enter(page, { afterDeparture: async first => {
      const second = await first.context().newPage();
      try {
        await second.goto(fixture);
        await flipMode(second);
        await first.bringToFront();
        await first.waitForTimeout(230);
      } finally {
        await second.close();
      }
    } });
    await opening(page);
    await seeEvent(page, '自動 究極突刺');
    await seeEvent(page, '自動 keydown Arrow');
    assert.doesNotMatch(await events(page), /自動 出發/u);
  });

  await withPage(browser, async page => {
    await enter(page);
    await seeStatus(page, '前往祭司守衛');
    await page.evaluate(() => {
      const key = 'tuohuang-farm-settings';
      const saved = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...saved, raidPlanJob: '英雄', soloRaid: '皮卡啾' }));
    });
    await page.reload();
    await enter(page, { stage: null });
    await opening(page);
    await seeEvent(page, '自動 究極突刺');
    await seeEvent(page, '自動 keydown Arrow');
    assert.doesNotMatch(await events(page), /自動 出發/u);
    await enter(page);
    await seeStatus(page, '前往祭司守衛');
  });
  console.log('純選卡模式不走位，停止後切換可手動接續；當前模式辨識完整後可接手手動場');
}

async function verifyRejected(browser) {
  const rejected = [
    { stage: '皮卡啾・煉獄', loadingStage: '皮卡啾・煉獄', loader: 'native' },
    { loader: 'native', loadingJob: '暗影神偷' }, { loader: 'native', loadingStage: '皮卡啾・困難' },
    { liveJob: '暗影神偷' },
  ];
  for (const options of rejected) {
    await withPage(browser, async page => {
      await enter(page, options);
      await opening(page);
      await seeEvent(page, options.liveJob === '暗影神偷' ? '自動 迴旋斬' : '自動 究極突刺');
      await seeStatus(page, '請自行走位');
      await quiet(page, []);
      assert.deepEqual((await state(page)).player, spawn);
    });
  }
  for (const options of [{ stage: null, loader: 'native' }, { stage: null }, { solo: false }, { roster: true },
    { trusted: false }, { party: true }, { loader: 'native', loadingParty: true }, { loader: 'native', replaceRoot: true }]) {
    await withPage(browser, async page => {
      await enter(page, options);
      await opening(page);
      await seeEvent(page, '自動 究極突刺');
      await seeEvent(page, '自動 keydown Arrow');
      assert.equal(((await events(page)).match(/自動 出發/gu) ?? []).length, options.trusted === false ? 1 : 0);
    });
  }
  await withPage(browser, async page => {
    await enter(page, { loader: 'native' });
    await opening(page);
    await seeEvent(page, '自動 究極突刺');
    await page.keyboard.press('w');
    await seeStatus(page, '請自行走位');
    await quiet(page, []);
  }, { mode: 'raid-cards' });
  console.log('房間和讀取中的明確矛盾仍只選卡，場內可自行核對時接續走位');
}

async function verifyLateParty(browser) {
  await withPage(browser, async page => {
    await enter(page, { job: '夜使者' });
    await seeEvent(page, '自動 keydown ArrowRight');
    assert.equal(await start(page).textContent(), '自動戰鬥中');
    const toggle = panel(page).locator('#farm-panel-toggle');
    const compact = panel(page).locator('#farm-compact-status');
    await toggle.click();
    assert.equal(await compact.textContent(), '戰鬥中');
    await page.evaluate(() => {
      document.querySelector('#hud .ih').insertAdjacentHTML('beforeend', '<div class="ix-team">隊伍</div>');
    });
    await compact.filter({ hasText: /^戰鬥中$/u }).waitFor({ timeout: 2300 });
    assert.equal(await start(page).textContent(), '自動戰鬥中');
    await page.evaluate(() => document.querySelector('.ix-team').remove());
    assert.equal(await compact.textContent(), '戰鬥中');
    assert.equal(await start(page).textContent(), '自動戰鬥中');
    await toggle.click();
    await page.keyboard.press('F8');
    await seeStatus(page, '已按 F8');
    assert.equal(await start(page).textContent(), '接續本場');
    await start(page).click();
    await start(page).filter({ hasText: '自動戰鬥中' }).waitFor({ timeout: 2300 });
  });
  console.log('夜使者場中出現隊員仍可走位，完整與縮小面板同步，F8 及接續照常');
}

async function verifyProtection(browser) {
  await withPage(browser, async page => {
    await enter(page);
    await seeStatus(page, '前往祭司守衛');
    await page.keyboard.press('F8');
    await seeStatus(page, '已按 F8 停止本場自動戰鬥');
    await quiet(page);
    await start(page).click();
    await seeStatus(page, '前往祭司守衛');
    await page.keyboard.press('w');
    await seeStatus(page, '已偵測到手動走位');
    await quiet(page);

    await update(page, { player: spawn });
    await start(page).click();
    await seeStatus(page, '前往祭司守衛');
    await page.locator('body').click({ position: { x: 555, y: 30 } });
    await page.keyboard.press('ArrowDown');
    await seeStatus(page, '已偵測到手動走位');
    await quiet(page);

    await update(page, { player: spawn });
    await start(page).click();
    await seeStatus(page, '前往祭司守衛');
    await page.evaluate(() => {
      document.querySelector('#hud .ih').insertAdjacentHTML('beforeend', '<div class="ix-comm" hidden></div>');
    });
    assert.equal(await start(page).textContent(), '自動戰鬥中');
    await page.evaluate(() => document.querySelector('.ix-comm').remove());
    await opening(page);
    await seeEvent(page, '自動 究極突刺');
    await page.keyboard.press('F8');
    await seeStatus(page, '已按 F8');
    const previous = await events(page);
    await page.evaluate(() => raidFixture.cards('本局等級提升！Lv. 2', [{ name: '究極突刺', level: 'Lv. 1 → 2' }]));
    await quiet(page);
    assert.equal(await events(page), previous);
    await start(page).click();
    await seeEvent(page, /自動 究極突刺\s+自動 究極突刺/u);
  });

  await withPage(browser, async page => {
    await enter(page);
    await seeStatus(page, '前往祭司守衛');
    await page.keyboard.press('F8');
    await seeStatus(page, '已按 F8 停止');
    const before = await arrows(page);
    await page.evaluate(() => { document.querySelector('#hud .oh-status .jb').textContent = '暗影神偷'; });
    await opening(page);
    await quiet(page, before);
    assert.doesNotMatch(await events(page), /自動 (?:迴旋斬|究極突刺)/u);
    await start(page).click();
    await seeEvent(page, '自動 迴旋斬');
    await seeStatus(page, '請自行走位');
    await page.evaluate(() => { document.querySelector('#hud .oh-status .jb').textContent = '英雄'; });
    await quiet(page, before);
  });

  await withPage(browser, async page => {
    await enter(page);
    await seeStatus(page, '前往祭司守衛');
    await opening(page);
    await seeEvent(page, '自動 究極突刺');
    await update(page, { player: spawn, hideTerrain: true });
    await seeStatus(page, '等待核對特殊副本的小地圖地形');
    await quiet(page);
    await update(page, { hideTerrain: false, player: null });
    await seeStatus(page, '等待辨識本人的小地圖位置');
    await quiet(page);
    await update(page, { player: spawn, hint: '' });
    await seeStatus(page, '等待可辨識的副本階段及小地圖');
    await quiet(page);
    for (const control of ['昏迷', '混亂', '誘惑']) {
      await update(page, { hint: ritual + '　' + control + ' 1' });
      await seeStatus(page, '已停步');
      await quiet(page, undefined, 210);
    }
    await update(page, { hint: ritual });
    await seeStatus(page, '前往祭司守衛');
    await page.evaluate(() => {
      document.querySelector('#windows').innerHTML =
        '<div class="u2-scr-pause"><div class="ip2"><button class="go" data-r="resume">繼續拓荒</button></div></div>';
    });
    await seeStatus(page, '自動戰鬥已暫停');
    await quiet(page);
    await page.evaluate(() => document.querySelector('.u2-scr-pause').remove());
    await update(page, { player: spawn });
    await seeStatus(page, '前往祭司守衛');
    await page.evaluate(() => document.querySelector('#hud .ih').insertAdjacentHTML('beforeend',
      '<div class="ih-st"><div class="gr"><b class="num">[0/250]</b></div></div>'));
    await quiet(page);
    await page.evaluate(() => {
      document.querySelector('#hud .ih').insertAdjacentHTML('beforeend', '<button class="ix-spec">觀戰中</button>');
      raidFixture.reward();
    });
    await seeStatus(page, '觀戰中');
    await quiet(page);
    await page.evaluate(() => raidFixture.result());
    const after = await events(page);
    await quiet(page);
    assert.equal(await events(page), after);
    assert.doesNotMatch(after, /自動 (?:開啟寶箱|收下|回到獵人營地|出發)/u);
  });
  console.log('F8、手動走位、接續、通訊、選卡、地形／白點／階段遺失、控制、暫停、死亡、觀戰及結算');
}

function offerPhoenix(page) {
  return page.evaluate(() => raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '鳳凰' }]));
}

async function verifyCampGap(browser) {
  await withPage(browser, async page => {
    await enter(page, { job: '箭神', liveJob: '', intro: '', progress: lateHint, boss: '輝沁', entities: [huiQin],
      skills: ['暴風神射', '四連箭'], afterDeparture: async () => {
        await page.evaluate(() => raidFixture.camp());
        await page.waitForTimeout(650);
      } });
    await offerPhoenix(page);
    await seeEvent(page, '自動 鳳凰');
    await seeStatus(page, '前往輝沁');
    await page.waitForFunction(() => document.getElementById('events').textContent.includes('自動 keydown Arrow'));
  });
  console.log('可信單人普通出發經 650ms 營地過場仍能沿用本人職業選卡並接近輝沁');
}

async function verifyInBattleConfirmation(browser) {
  await withPage(browser, async page => {
    await enter(page, { stage: null, liveJob: '', intro: '', progress: '封印解開中…', boss: '輝沁',
      entities: [huiQin], skills: ['暴風神射', '四連箭'] });
    await offerPhoenix(page);
    await seeEvent(page, '自動 鳳凰');
    await seeStatus(page, '請自行走位');
    await quiet(page, []);
    await confirmSolo(page).waitFor({ state: 'hidden' });
    await update(page, { hint: lateHint });
    await seeStatus(page, '普通皮卡啾 · 箭神');
    assert.equal(await start(page).textContent(), '自動戰鬥中');
    await confirmSolo(page).waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.getElementById('events').textContent.includes('自動 keydown Arrow'));
    await page.keyboard.press('F8');
    await seeStatus(page, '已按 F8');
    await quiet(page);
    const before = await arrows(page);
    await start(page).click();
    await page.waitForFunction(count => (document.getElementById('events').textContent.match(/自動 keydown Arrow/gu) ?? []).length > count, before.length);
    await page.keyboard.press('F8');
    await quiet(page);
    const stopped = await arrows(page);
    await page.evaluate(() => raidFixture.camp());
    await page.waitForTimeout(300);
    await enter(page, { stage: null });
    await opening(page);
    await quiet(page, stopped);
    assert.doesNotMatch(await events(page), /自動 究極突刺/u);
  });
  console.log('皮卡啾等關卡到位才開始走位，F8 後手動接續，停止紀錄不因營地過場消失');
}

async function verifyManualPlan(browser) {
  await withPage(browser, async page => {
    await enter(page, { stage: null, liveJob: '', skills: [] });
    await offerPhoenix(page);
    await quiet(page, []);
    assert.doesNotMatch(await events(page), /自動 鳳凰/u);
    await start(page).click();
    await seeEvent(page, '自動 鳳凰');
    await seeStatus(page, '箭神');
    await quiet(page, []);
  }, { autoResume: false, raidPlanJob: '箭神' });
  await withPage(browser, async page => {
    await enter(page, { stage: null, liveJob: '', skills: [] });
    await offerPhoenix(page);
    await confirmSolo(page).waitFor();
    assert.match(await panel(page).locator('#farm-pinkbean-confirm-help').textContent(), /採用面板「箭神」/u);
    await confirmSolo(page).click();
    await seeEvent(page, '自動 鳳凰');
    await seeStatus(page, '前往祭司守衛');
  }, { autoResume: false, raidPlanJob: '箭神' });
  console.log('開場缺少本人職業及技能時，手動接續採用面板配法只選卡');
}

async function verifyRoomStart(browser) {
  await withPage(browser, async page => {
    await prepareRoom(page, { job: '箭神' });
    await seeStatus(page, '將代按遊戲「出發」');
    assert.equal(await start(page).textContent(), '開始');
    await start(page).evaluate(button => button.click());
    assert.equal(await events(page), '');
    await start(page).click();
    await seeEvent(page, '自動 出發');
    await start(page).click();
    assert.equal(await events(page), '自動 出發\n');
    await page.evaluate(() => raidFixture.camp());
    await page.waitForTimeout(650);
    await enter(page, { stage: null, liveJob: '', skills: [], intro: '', progress: lateHint, boss: '輝沁', entities: [huiQin] });
    await offerPhoenix(page);
    await seeEvent(page, '自動 鳳凰');
    await seeStatus(page, '前往輝沁');
  }, { autoResume: false });
  console.log('唯一單人普通房可由本人按助手開始代按一次出發，自動接續關閉仍接手本場');
}

async function verifyRoomStartBoundaries(browser) {
  const rooms = [
    { stage: '皮卡啾・困難 × 1.5' }, { stage: '皮卡啾・普通 × 2' }, { solo: false }, { wait: true },
    { stage: '闇黑龍王・普通 × 1' }, { job: '' }, { mode: 'raid-cards' }, { overlay: true }, { duplicate: true },
  ];
  for (const options of rooms) {
    await withPage(browser, async page => {
      await prepareRoom(page, options);
      if (options.wait) await page.locator('.cv-go').evaluate(button => button.classList.add('wait'));
      if (options.overlay) await page.evaluate(() => raidFixture.reward());
      if (options.duplicate) await page.evaluate(() => {
        const button = document.querySelector('.cv-go');
        button.after(button.cloneNode(true));
      });
      await page.waitForTimeout(300);
      assert.equal(await start(page).textContent(), '等待手動進場');
      await start(page).click();
      assert.equal(await events(page), '');
    }, { mode: options.mode });
  }
  await withPage(browser, async page => {
    await prepareRoom(page);
    await seeStatus(page, '將代按遊戲「出發」');
    await page.evaluate(() => {
      const host = document.getElementById('tuohuang-farm-controls');
      host.shadowRoot.getElementById('start').addEventListener('pointerdown', () => {
        document.querySelector('.cv-go > small').textContent = '等待隊友';
      }, { once: true });
    });
    await start(page).click();
    assert.equal(await events(page), '');
  });
  await withPage(browser, async page => {
    await prepareRoom(page);
    await seeStatus(page, '將代按遊戲「出發」');
    await start(page).click();
    await page.evaluate(() => raidFixture.camp());
    await seeStatus(page, '正在讀取');
    await page.keyboard.press('F8');
    await enter(page, { stage: null });
    await opening(page);
    await quiet(page, []);
    assert.equal(await events(page), '自動 出發\n');
    await start(page).click();
    await seeEvent(page, '自動 究極突刺');
    await seeEvent(page, '自動 keydown Arrow');
  });
  console.log('錯房、非普通、倍率、等待按鈕、本人不明、遮擋、重複控制及純選卡模式不代按；讀取時也可用 F8 停止');
}

async function verifyExpiredDeparture(browser) {
  const interrupted = [
    { interrupt: async page => page.waitForTimeout(12_150) },
    { wrongRoom: true, interrupt: async page => {
      await prepareRoom(page, { stage: '闇黑龍王・普通 × 1' });
      await page.waitForTimeout(300);
      await page.evaluate(() => raidFixture.camp());
    } },
    { interrupt: async page => page.keyboard.press('Escape') },
  ];
  for (const { interrupt, wrongRoom } of interrupted) {
    await withPage(browser, async page => {
      await enter(page, { job: '箭神', liveJob: '', skills: ['暴風神射'], afterDeparture: async () => {
        await page.evaluate(() => raidFixture.camp());
        await seeStatus(page, '正在讀取');
        await interrupt(page);
      } });
      await offerPhoenix(page);
      await seeEvent(page, '自動 鳳凰');
      if (wrongRoom) {
        await seeStatus(page, '本場副本資訊矛盾');
        await quiet(page, []);
      } else await seeEvent(page, '自動 keydown Arrow');
      assert.doesNotMatch(await events(page), /自動 出發/u);
    });
  }
  console.log('當出發紀錄逾時或過場取消，場內仍可獨立核對本人；已知換成別王仍停步');
}

async function verifyConfirmationBlocks(browser) {
  const entries = [{ stage: '皮卡啾・困難' }, { stage: '皮卡啾・普通 × 2' }, { roster: true, walks: true },
    { loader: 'native', loadingParty: true, walks: true }, { liveJob: '暗影神偷' }, { loader: 'native', loadingJob: '暗影神偷' },
    { loader: 'native', loadingStage: '闇黑龍王・普通' }, { stage: '皮卡啾・困難', campGap: true }];
  for (const options of entries) {
    await withPage(browser, async page => {
      await enter(page, { ...options, afterDeparture: options.campGap ? async () => {
        await page.evaluate(() => raidFixture.camp());
        await page.waitForTimeout(650);
      } : undefined });
      if (options.walks) {
        await seeEvent(page, '自動 keydown Arrow');
        await confirmSolo(page).waitFor({ state: 'hidden' });
        return;
      }
      await seeStatus(page, '請自行走位');
      await confirmSolo(page).waitFor({ state: 'hidden' });
      await flipMode(page);
      await confirmSolo(page).waitFor({ state: 'hidden' });
      await quiet(page, []);
    });
  }
  await withPage(browser, async page => {
    await enter(page, { stage: null, liveJob: '', skills: [] });
    await confirmSolo(page).waitFor();
    await page.evaluate(() => {
      document.querySelector('#hud .ih').insertAdjacentHTML('beforeend', '<div class="ix-team">隊友</div>');
    });
    await confirmSolo(page).waitFor();
    await confirmSolo(page).click();
    await seeEvent(page, '自動 keydown Arrow');
    await page.evaluate(() => document.querySelector('.ix-team').remove());
    await page.keyboard.press('F8');
    await quiet(page);
  });
  await withPage(browser, async page => {
    await enter(page, { stage: null });
    await page.evaluate(() => challengeFixture.onMove(() => {
      challengeFixture.onMove(null);
      const hud = document.querySelector('#hud .ih');
      hud.insertAdjacentHTML('beforeend', '<div class="ix-spec">觀戰中</div>');
    }));
    await seeEvent(page, /自動 keydown Arrow/u);
    await seeStatus(page, '觀戰中');
    assert.equal((await arrows(page)).length, 1);
    await confirmSolo(page).waitFor({ state: 'hidden' });
    await quiet(page);
  });
  for (const blocker of ['pause', 'death']) {
    await withPage(browser, async page => {
      await enter(page, { stage: null, liveJob: '', skills: [] });
      await confirmSolo(page).waitFor();
      await confirmSolo(page).evaluate((button, blocker) => {
        button.addEventListener('pointerdown', () => {
          if (blocker === 'pause') document.querySelector('#windows').innerHTML =
            '<div class="u2-scr-pause"><div class="ip2"><button class="go" data-r="resume">繼續拓荒</button></div></div>';
          else document.querySelector('#hud .ih').insertAdjacentHTML('beforeend',
            '<div class="ih-st"><div class="gr"><b class="num">[0/250]</b></div></div>');
        }, { once: true });
      }, blocker);
      await confirmSolo(page).click();
      await confirmSolo(page).waitFor({ state: 'hidden' });
      await quiet(page, []);
    });
  }
  console.log('已知難度及身份矛盾跨模式仍阻止走位，隊員不影響本人核對，觀戰及操控遮罩會放鍵');
}

const scenarios = { native: verifyNative, phases: verifyPhases, mechanics: verifyMechanics, 'marker-sizes': verifyMarkerSizes,
  rejected: verifyRejected, protection: verifyProtection, 'revoked-mode': verifyRevokedMode, 'late-party': verifyLateParty,
  'camp-gap': verifyCampGap, confirmation: verifyInBattleConfirmation, 'manual-plan': verifyManualPlan,
  'room-start': verifyRoomStart, 'room-boundaries': verifyRoomStartBoundaries, 'departure-expired': verifyExpiredDeparture,
  'confirmation-blocks': verifyConfirmationBlocks };

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    args: ['--disable-background-networking'] });
  try {
    const selected = process.argv.slice(2);
    for (const name of selected.length ? selected : Object.keys(scenarios)) {
      assert.ok(scenarios[name], '未知測試情境 ' + name);
      await scenarios[name](browser);
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
