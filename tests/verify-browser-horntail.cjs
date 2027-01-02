'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'challenge-fixture.html')).href + '?case=camp';
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).getByRole('status');
const start = page => panel(page).locator('#start');
const log = page => page.locator('#events').textContent();
const storageKey = 'tuohuang-farm-settings';
const readPreferences = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
const pointKey = 'tuohuang-horntail-point-v1:stand:maze1';
const savedPoint = { version: 1, x: -2450, y: 2840 };
const modes = ['raid-cards', 'horntail-battle'];
const mazeHint = '迷宮室 1／3　鑰匙龍還在　剩 7 隻';
const bossHint = '闇黑龍王 39%　部位 4／8　光明的加護';
const spawn = { x: -2400, y: 3260 };
const openers = [{ name: '元氣彈' }, { name: '閃．連殺' }, { name: '究極突刺' }, { name: '旋風連殺' }];

async function withPage(browser, check, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(({ key, pointKey, savedPoint, options }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
        mode: 'raid-cards', job: '英雄', autoResume: true, difficulty: '煉獄', map: '水世界',
        movement: 'patrol', stationary: false, movementByJob: { 英雄: 'stationary-no-pickup' }, saleCeiling: 'gold',
        plans: { 英雄: { opening: '究極突刺' }, 暗影神偷: { opening: '迴旋斬', removeSkills: ['落葉斬'] } }, ...options,
      }));
      if (!localStorage.getItem(pointKey)) localStorage.setItem(pointKey, JSON.stringify(savedPoint));

      window.minimapReads = 0;
      const drawing = CanvasRenderingContext2D.prototype;
      const { drawImage, getImageData } = drawing;
      const isMinimap = canvas => canvas instanceof HTMLCanvasElement && canvas.closest('#hud .ix-mini');
      drawing.drawImage = function (image, ...args) {
        if (isMinimap(image)) window.minimapReads += 1;
        return drawImage.call(this, image, ...args);
      };
      drawing.getImageData = function (...args) {
        if (isMinimap(this.canvas)) window.minimapReads += 1;
        return getImageData.apply(this, args);
      };
    }, { key: storageKey, pointKey, savedPoint, options });
    await page.goto(fixture);
    await panel(page).waitFor();
    await check(page);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error(await status(page).textContent(), (await log(page)).slice(-800), errors);
    throw error;
  } finally {
    await page.close();
  }
}

function expectedLog(expected) {
  return expected.length ? expected.join('\n') + '\n' : '';
}

async function actions(page, expected) {
  await page.waitForFunction(size => document.getElementById('events').textContent.split('\n').length > size,
    expected.length, { timeout: 3200 });
  assert.equal(await log(page), expectedLog(expected));
}

async function unchanged(page, expected = [], duration = 670) {
  await page.waitForTimeout(duration);
  assert.equal(await log(page), expectedLog(expected));
}

function offer(page, title = '選一個起手技能', cards = openers) {
  return page.evaluate(({ title, cards }) => raidFixture.cards(title, cards), { title, cards });
}

async function enter(page, { stage = '闇黑龍王・普通 ×1', job = '拳霸', solo = true, trusted = true,
  loading = false, nativeMinimap = false, hint = mazeHint, liveJob = job, party = false } = {}) {
  if (stage) {
    await page.evaluate(({ stage, job, solo }) => {
      raidFixture.room(stage, job);
      if (solo) document.querySelector('.crm').dataset.sologo = '1';
      else document.querySelector('.cv-go small').textContent = '隊員已準備';
    }, { stage, job, solo });
    if (trusted) await page.locator('button.cv-go').click();
    else await page.evaluate(() => document.querySelector('button.cv-go').click());
  }
  if (loading) {
    await page.evaluate(({ stage, job }) => {
      raidFixture.loading(stage || '闇黑龍王・普通 ×1', job, Boolean(stage));
      document.querySelector('.cv-lcards .pc:not(:has(.pc-you))').remove();
    }, { stage, job });
    await status(page).filter({ hasText: /正在讀取/u }).waitFor({ timeout: 2200 });
  }
  await page.evaluate(({ hint, liveJob, party, nativeMinimap, spawn }) => {
    if (nativeMinimap) challengeFixture.battle('horntail', {
      hint, job: liveJob, party, player: spawn, entities: [{ x: -2400, y: 2740, type: 'elite' }],
    });
    else raidFixture.battle({ hint, job: liveJob, party, minimap: false });
  }, { hint, liveJob, party, nativeMinimap, spawn });
}

async function verifyMode(browser) {
  for (const mode of ['normal', 'horntail-battle', 'horntail-cards']) {
    await withPage(browser, async page => {
      const ui = panel(page);
      const picker = ui.locator('#farm-mode');
      const before = await readPreferences(page);
      await ui.locator('details.config > summary').click();
      if (mode === 'normal') await picker.selectOption('raid-cards');
      assert.equal(await picker.locator('option:checked').textContent(), '炎魔／龍王／皮卡啾自動選卡');
      assert.equal(await picker.locator('option[value^="horntail-"]').count(), 0);
      assert.equal(await ui.locator('#farm-job').inputValue(), '英雄');
      assert.equal(await ui.locator('#farm-job').isDisabled(), false);
      assert.equal(await ui.locator('#farm-sale-ceiling').isVisible(), false);
      assert.equal(await ui.locator('#farm-difficulty').isVisible(), false);
      assert.equal(await ui.locator('#farm-horntail-gate').isVisible(), false);
      assert.equal(await ui.locator('#farm-horntail-coordinates').isVisible(), false);
      assert.equal(await start(page).textContent(), '等待手動進場');
      const help = ui.locator('#farm-raid-help');
      assert.match(await help.textContent(), /自行走位/u);
      await ui.locator('#farm-job').selectOption('拳霸');
      assert.match(await help.textContent(), /暫用/u);
      assert.equal((await readPreferences(page)).plans.拳霸, undefined);
      await ui.locator('#farm-opening').selectOption('旋風連殺');
      assert.match(await help.textContent(), /沿用已儲存的拳霸配法/u);
      const plans = { ...before.plans, 拳霸: { opening: '旋風連殺', secondOpening: '', thirdOpening: '', fourthOpening: '',
        skills: [], removeSkills: [] } };
      await start(page).click();
      await ui.locator('#farm-job').selectOption('英雄');
      await status(page).filter({ hasText: /手動.*炎魔.*龍王.*皮卡啾/u }).waitFor({ timeout: 2500 });
      await unchanged(page);
      await page.reload();
      assert.equal(await picker.inputValue(), 'raid-cards');
      assert.deepEqual((await readPreferences(page)).plans, plans);
      assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), pointKey), savedPoint);
      await ui.locator('details.config > summary').click();
      await status(page).filter({ hasText: /手動.*炎魔.*龍王.*皮卡啾/u }).waitFor({ timeout: 2500 });
      await picker.selectOption('normal');
      assert.equal(await ui.locator('#farm-job').inputValue(), '英雄');
      assert.deepEqual(await readPreferences(page), { ...before, mode: 'normal', raidPlanJob: '英雄', plans });
      const idle = '營地可開始，副本中可接續本場。';
      await status(page).filter({ hasText: idle }).waitFor({ timeout: 2200 });
      if (mode === 'normal') {
        for (const [raidMode, farmMode, waiting] of [
          ['pinkbean-battle', 'normal', '進入單人普通皮卡啾房後'],
          ['raid-cards', 'reboot', '請手動進入炎魔、龍王或皮卡啾'],
        ]) {
          await picker.selectOption(raidMode);
          await status(page).filter({ hasText: waiting }).waitFor({ timeout: 2500 });
          await picker.selectOption(farmMode);
          await status(page).filter({ hasText: idle }).waitFor({ timeout: 2200 });
          assert.equal(await start(page).textContent(), '開始');
          await unchanged(page);
          assert.equal(await status(page).textContent(), idle);
        }
        const review = '請核對拓荒委託及背包';
        await page.evaluate(() => sessionStorage.setItem('tuohuang-commission-review-v062', location.pathname));
        await status(page).filter({ hasText: review }).waitFor({ timeout: 2500 });
        await picker.evaluate(select => {
          for (const value of ['raid-cards', 'normal']) {
            select.value = value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
          }
        });
        await unchanged(page);
        assert.match(await status(page).textContent(), /請核對拓荒委託及背包/u);
      }
    }, { mode });
  }
  console.log('三王共用選卡與兩種舊設定遷移，保留一般刷圖和既有儲存');
}

async function verifyEntry(browser) {
  for (const mode of modes) {
    await withPage(browser, async page => {
      await enter(page, { nativeMinimap: true, loading: mode === 'raid-cards' });
      const expected = ['手動 出發'];
      await unchanged(page, expected, 1350);
      assert.deepEqual(await page.evaluate(() => challengeFixture.state().player), spawn);

      await offer(page);
      expected.push('自動 閃．連殺');
      await actions(page, expected);
      assert.equal(await start(page).textContent(), '自動選卡中');
      assert.equal((await readPreferences(page)).plans.拳霸, undefined);

      await page.keyboard.down('ArrowUp');
      await page.keyboard.press('w');
      expected.push('手動 keydown ArrowUp', '手動 keydown KeyW', '手動 keyup KeyW');
      for (const hint of ['樹門亮了：走進去到下一間', '打碎一座龍像選路', '闇黑龍王的左側頭顱 95%　物理無效',
        bossHint, '三顆頭 2／3　35 秒內打倒其他的']) {
        await page.evaluate(hint => raidFixture.setHint(hint), hint);
        await unchanged(page, expected, 260);
      }
      await page.evaluate(() => raidFixture.storedUpgrades(1));
      expected.push('自動 選升級卡', '自動 迴旋斬');
      await actions(page, expected);
      await page.keyboard.up('ArrowUp');
      expected.push('手動 keyup ArrowUp');

      await page.evaluate(() => raidFixture.storedBuff(1));
      expected.push('自動 選 BUFF 寶箱', '自動 冷卻藥丸');
      await actions(page, expected);
      await page.keyboard.press('F8');
      await offer(page, '技能升級寶箱：選一招升級', [{ name: '元氣彈', tier: 2 }]);
      await unchanged(page, expected);
      await start(page).click();
      expected.push('自動 元氣彈');
      await actions(page, expected);

      await page.evaluate(() => document.querySelector('#windows').innerHTML =
        '<div class="u2-scr-pause"><div class="ip2"><button class="go" data-r="resume" data-log="繼續拓荒">繼續拓荒</button></div></div>');
      await offer(page, '戰鬥命令：選一招升級', [{ name: '元氣彈', tier: 1 }]);
      await unchanged(page, expected);
      await page.evaluate(() => document.querySelector('#windows').replaceChildren());
      expected.push('自動 元氣彈');
      await actions(page, expected);

      await page.evaluate(() => {
        raidFixture.cards();
        raidFixture.reward();
      });
      await unchanged(page, expected);
      await page.evaluate(() => {
        document.querySelector('#modal').replaceChildren();
        raidFixture.result();
        document.querySelector('.ir2 .ttl i').textContent = '闇黑龍王洞穴';
        document.querySelector('.ir2').insertAdjacentHTML('beforeend', '<button data-act="again" data-log="再來一場">再來一場</button>');
      });
      await start(page).click();
      await unchanged(page, expected);
      assert.equal(await page.evaluate(() => window.minimapReads), 0);
    }, { mode });
  }
  console.log('新舊設定皆以真人單人出發、有效小地圖零像素讀取及送鍵，手動走位時持續處理戰鬥選卡');
}

async function verifyPlans(browser) {
  const cases = [
    { entry: {}, plans: { 拳霸: { opening: '旋風連殺' } }, expected: '旋風連殺' },
    { entry: { stage: null, loading: true }, expected: '元氣彈' },
    { entry: { stage: '闇黑龍王・困難 ×1.5' }, expected: '元氣彈' },
    { entry: { trusted: false }, expected: '元氣彈' },
    { entry: { solo: false }, expected: '元氣彈' },
    { entry: { liveJob: '英雄' }, expected: '究極突刺' },
    { entry: {}, mode: 'normal', expected: '元氣彈' },
  ];
  for (const { entry, plans, mode, expected } of cases) {
    await withPage(browser, async page => {
      await enter(page, entry);
      await offer(page);
      const events = [];
      if (entry.stage !== null) events.push(entry.trusted === false ? '自動 出發' : '手動 出發');
      events.push('自動 ' + expected);
      await actions(page, events);
      await unchanged(page, events, 340);
    }, { ...(plans && { plans }), ...(mode && { mode }) });
  }

  await withPage(browser, async page => {
    await enter(page, { stage: null, liveJob: '' });
    await status(page).filter({ hasText: '等待辨識本場職業' }).waitFor({ timeout: 2200 });
    await page.keyboard.press('F8');
    await offer(page);
    await page.evaluate(() => document.querySelector('#hud').insertAdjacentHTML('beforeend',
      '<div class="oh-status"><b class="jb">英雄</b></div>'));
    await unchanged(page);
    await start(page).click();
    await actions(page, ['自動 究極突刺']);
  });
  console.log('儲存配法、正確職業、可信普通單人條件，以及等待本人職業時的 F8');
}

async function verifyResume(browser) {
  await withPage(browser, async page => {
    await enter(page, { stage: null, liveJob: '暗影神偷', hint: bossHint });
    await page.evaluate(() => raidFixture.openingWithControls());
    await unchanged(page);
    await panel(page).locator('#farm-panel-toggle').click();
    await start(page).click();
    assert.equal(await page.locator('#hud .ix-mini').count(), 0);
    await actions(page, ['自動 移除', '自動 落葉斬', '自動 重抽', '自動 迴旋斬']);
  }, { autoResume: false });

  await withPage(browser, async page => {
    await enter(page);
    await page.evaluate(() => document.querySelector('#hud .ih').insertAdjacentHTML('beforeend', '<div class="ix-comm" hidden></div>'));
    await offer(page);
    await actions(page, ['手動 出發', '自動 元氣彈']);
    await page.evaluate(() => document.querySelector('.ix-comm').remove());
    await status(page).filter({ hasText: /組隊自動選卡/u }).waitFor({ timeout: 2200 });
  });
  console.log('無小地圖且附狀態尾碼可縮小接續，移除重抽仍可操作，晚到的組隊訊號停用暫用配法');
}

async function verifyRejected(browser) {
  await withPage(browser, async page => {
    for (const scene of ['unknown', 'map', 'party', 'shaolin', 'generic']) {
      await page.evaluate(scene => {
        const pictures = {
          unknown: {}, map: { intro: '水世界' }, party: { party: true },
          generic: { hint: '第 1 關：剩 7 隻' },
        };
        if (scene === 'shaolin') challengeFixture.battle('shaolin', { wave: '第二關', job: '拳霸' });
        else raidFixture.battle({ job: '拳霸', ...pictures[scene] });
      }, scene);
      await offer(page);
      await start(page).click();
      await unchanged(page, [], 730);
    }
    assert.equal(await page.evaluate(() => window.minimapReads), 0);
  });
  console.log('未知畫面、一般圖、少林寺、泛用進度及未確認關卡的隊伍均不接手');
}

async function verifyThreeRaids(browser) {
  for (const [raid, hint, intro] of [
    ['殘暴炎魔', '第 1 關：剩 7 隻', '殘暴炎魔祭壇'],
    ['殘暴炎魔', '封印圖騰 1／4'],
    ['闇黑龍王', bossHint],
    ['皮卡啾', '第 3／5 階段　神像 74%　倒 1／3　封印 2'],
    ['皮卡啾', '皮卡啾 62%　怒氣 3'],
  ]) {
    await withPage(browser, async page => {
      await page.evaluate(({ hint, intro }) => raidFixture.battle({ hint, intro, job: '箭神', party: !intro, minimap: false }),
        { hint, intro });
      await offer(page, '選一個起手技能', [{ name: '鳳凰' }, { name: '暴風神射' }]);
      await actions(page, ['自動 暴風神射']);
      await status(page).filter({ hasText: raid + ' · 箭神' }).waitFor({ timeout: 2100 });
      await page.keyboard.press('w');
      await page.evaluate(() => raidFixture.storedBuff(1));
      await actions(page, ['自動 暴風神射', '手動 keydown KeyW', '手動 keyup KeyW', '自動 選 BUFF 寶箱', '自動 冷卻藥丸']);
      assert.equal(await page.evaluate(() => window.minimapReads), 0);
    }, { plans: { 箭神: { opening: '暴風神射' } } });
  }
  console.log('三王同一模式按本場職業選卡，無小地圖及手動走位仍會選 BUFF');
}

async function verifyBattleSkillEvidence(browser) {
  const choices = [{ name: '鳳凰' }, { name: '究極突刺' }];
  const plans = { 英雄: { opening: '究極突刺' }, 箭神: { opening: '鳳凰' } };
  for (const [hint, source] of [['封印圖騰 1／4', 'icons'], [bossHint, 'damage'], ['皮卡啾 62%　怒氣 3', 'both']]) {
    await withPage(browser, async page => {
      await page.evaluate(({ hint, source }) => {
        raidFixture.battle({ hint, minimap: false });
        const hud = document.querySelector('#hud .ih');
        if (source !== 'damage') hud.querySelector('.ih-skills').innerHTML =
          '<div class="ih-slot"><img class="ih-ico" alt="暴風神射" width="20" height="20"></div>';
        if (source !== 'icons') hud.insertAdjacentHTML('beforeend', '<div class="ix-dmg">' +
          '<div class="ls"><div class="r"><span>四連箭</span><span>7,000</span></div></div>' +
          '<div class="ls tms"><div class="r"><span>究極突刺</span><span>9,000</span></div></div></div>');
      }, { hint, source });
      await offer(page, '選一個起手技能', choices);
      await actions(page, ['自動 鳳凰']);
      assert.equal(await page.evaluate(() => window.minimapReads), 0);
    }, { plans, raidPlanJob: '英雄' });
  }
  await withPage(browser, async page => {
    await enter(page, { stage: null, liveJob: '', hint: bossHint });
    await page.evaluate(() => {
      const hud = document.querySelector('#hud .ih');
      hud.querySelector('.ih-skills').innerHTML =
        '<div class="ih-slot passive"><img class="ih-ico" alt="暴風神射" width="20" height="20"></div>' +
        '<div class="ih-slot" hidden><img class="ih-ico" alt="四連箭" width="20" height="20"></div>';
      hud.insertAdjacentHTML('beforeend', '<div class="ix-dmg"><div class="ls tms"><div class="r"><span>暴風神射</span></div></div></div>');
      document.getElementById('hud').insertAdjacentHTML('beforeend', '<span>四連箭</span>');
    });
    await offer(page, '選一個起手技能', choices);
    await status(page).filter({ hasText: '等待辨識本場職業' }).waitFor();
    await unchanged(page);
    await page.evaluate(() => {
      document.querySelector('.ih-skills').insertAdjacentHTML('beforeend',
        '<div class="ih-slot"><img class="ih-ico" alt="四連箭" width="20" height="20"></div>' +
        '<div class="ih-slot"><img class="ih-ico" alt="虎咆哮" width="20" height="20"></div>');
    });
    await start(page).click();
    await unchanged(page);
    await page.evaluate(() => document.querySelector('#hud').insertAdjacentHTML('beforeend',
      '<div class="oh-status"><b class="jb">英雄</b></div>'));
    await actions(page, ['自動 究極突刺']);
  }, { plans, raidPlanJob: '箭神' });
  console.log('三王只採本人可見主動技能與本人傷害，略過隊友、候選、被動及隱藏來源；明文職業優先');
}

const scenarios = { mode: verifyMode, entry: verifyEntry, plans: verifyPlans, resume: verifyResume,
  rejected: verifyRejected, shared: verifyThreeRaids, 'skill-evidence': verifyBattleSkillEvidence };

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
