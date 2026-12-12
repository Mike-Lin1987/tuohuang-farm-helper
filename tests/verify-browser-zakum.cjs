'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'zakum-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const events = page => page.locator('#events').textContent();
const storageKey = 'tuohuang-farm-settings';
const checkpointKey = 'tuohuang-battle-v1';

async function withRaidPage(browser, scenario, verify, { autoResume = true, movement = 'stationary-no-pickup' } = {}) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(({ key, enabled, movement }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
        mode: 'normal', movement, job: '暗影神偷', autoResume: enabled,
        plans: { 暗影神偷: { opening: '迴旋斬', skills: ['瞬步連擊', '迴旋斬'] }, 英雄: { opening: '究極突刺' } },
      }));
    }, { key: storageKey, enabled: autoResume, movement });
    await page.goto(fixture + '?case=' + scenario);
    await verify(page);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function actions(page, expected) {
  const text = expected.join('\n') + '\n';
  try {
    await page.waitForFunction(value => document.getElementById('events').textContent === value, text, { timeout: 3200 });
  } catch (cause) {
    throw new Error(`預期事件：${text}實際事件：${await events(page)}狀態：${await status(page).textContent()}`, { cause });
  }
}

async function noMoreActions(page, expected = [], duration = 900) {
  await page.waitForTimeout(duration);
  assert.equal(await events(page), expected.length ? expected.join('\n') + '\n' : '');
}

async function verifySolo(browser) {
  await withRaidPage(browser, 'raid', async page => {
    const expected = ['自動 迴旋斬'];
    await actions(page, expected);
    await page.keyboard.press('w');
    await page.keyboard.press('ArrowRight');
    expected.push('手動 keydown KeyW', '手動 keyup KeyW', '手動 keydown ArrowRight', '手動 keyup ArrowRight');
    await page.evaluate(() => globalThis.raidFixture.storedUpgrades(0));
    await noMoreActions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.storedUpgrades(2));
    expected.push('自動 選升級卡', '自動 迴旋斬');
    await actions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.cards('技能升級寶箱：選一招升級', [
      { name: '迴旋斬', tag: '綠色強化' }, { name: '瞬步連擊', tag: '紅色強化' },
    ]));
    expected.push('自動 瞬步連擊');
    await actions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.cards('戰鬥命令：選一招升級', [
      { name: '迴旋斬', tier: 0 }, { name: '瞬步連擊', tier: 0 },
    ]));
    expected.push('自動 迴旋斬');
    await actions(page, expected);
    await page.keyboard.press('F8');
    await page.evaluate(() => globalThis.raidFixture.cards('本局等級提升！Lv. 3', [{ name: '瞬步連擊', level: 'Lv. 2 → 3' }]));
    await noMoreActions(page, expected);
    await panel(page).locator('#start').click();
    expected.push('自動 瞬步連擊');
    await actions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 4', [{ name: '迴旋斬', level: 'Lv. 3 → 4' }]);
      globalThis.raidFixture.reward();
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      document.querySelector('#modal .rc-win').parentElement.remove();
      globalThis.raidFixture.setHint('');
      globalThis.raidFixture.result();
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => document.getElementById('windows').replaceChildren());
    await noMoreActions(page, expected);
  });
  console.log('單人炎魔選技能、累積卡、手動走位、F8 與結算');

  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => globalThis.raidFixture.room());
    await noMoreActions(page);
    await page.locator('.cv-go[data-act=start]').click();
    await page.evaluate(() => {
      globalThis.raidFixture.battle();
      globalThis.raidFixture.openingWithControls();
    });
    const expected = ['手動 出發', '自動 移除', '自動 落葉斬', '自動 重抽', '自動 迴旋斬'];
    await actions(page, expected);
    await noMoreActions(page, expected);
  });
  console.log('手動出發後片頭前可移除、重抽及選起手');

  await withRaidPage(browser, 'raid', async page => {
    await noMoreActions(page);
    await panel(page).locator('#start').click();
    await actions(page, ['自動 迴旋斬']);
    await panel(page).locator('#stop').click();
    await panel(page).locator('#farm-auto-resume').check();
    await page.evaluate(() => globalThis.raidFixture.cards('本局等級提升！Lv. 2', [{ name: '迴旋斬', level: 'Lv. 1 → 2' }]));
    await noMoreActions(page, ['自動 迴旋斬']);
    await page.evaluate(() => globalThis.raidFixture.camp());
    await page.waitForTimeout(450);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ hint: '第 1 關：剩 7 隻　增援還有 1 隻' });
      globalThis.raidFixture.cards();
    });
    await actions(page, ['自動 迴旋斬', '自動 迴旋斬']);
  }, { autoResume: false });
  console.log('停用自動接續時手動可用，停止鎖單場');
}

async function verifyParty(browser) {
  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => {
      globalThis.raidFixture.loading();
      document.querySelector('.cv-load').style.opacity = '0';
    });
    await noMoreActions(page);
    await page.evaluate(() => { document.querySelector('.cv-load').style.opacity = '1'; });
    await noMoreActions(page);
    await page.evaluate(() => document.querySelector('.cv-load').remove());
    await page.waitForTimeout(340);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true });
      globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }], 'wait');
    });
    const expected = ['自動 究極突刺'];
    await actions(page, expected);
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 3', [{ name: '究極突刺', tag: '藍色強化', level: 'Lv. 2 → 3' }], 'wait');
    });
    expected.push('自動 究極突刺');
    await actions(page, expected);
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 3', [{ name: '究極突刺', tag: '藍色強化', level: 'Lv. 2 → 3' }]);
    });
    expected.push('自動 究極突刺');
    await actions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.cards('選一個道具', [{ name: '補給品' }]));
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 4', [{ name: '究極突刺', tag: '道具', level: 'Lv. 3 → 4' }]);
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 4', [{ name: '究極突刺', level: 'Lv. 3 → 4' }]);
      document.getElementById('modal').insertAdjacentHTML('beforeend', '<div class="modal-layer" role="alertdialog" style="opacity:0"><button>確認費用</button></div>');
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => document.querySelector('[role=alertdialog]').remove());
    expected.push('自動 究極突刺');
    await actions(page, expected);
    await page.locator('#tuohuang-farm-controls').locator('#farm-auto-resume').uncheck();
    await page.locator('#tuohuang-farm-controls').locator('#farm-auto-resume').check();
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 5', [{ name: '究極突刺', level: 'Lv. 4 → 5' }]);
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true });
      globalThis.raidFixture.cards();
    });
    await noMoreActions(page, expected);
  });
  console.log('組隊讀取本人職業、同名牌接續、等待隊友與遮罩保護');

  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => globalThis.raidFixture.room());
    await noMoreActions(page);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true, hint: '第 1 關：剩 7 隻' });
      globalThis.raidFixture.cards();
    });
    await noMoreActions(page);
    await page.evaluate(() => globalThis.raidFixture.setHint('第 2 關：守關王　剩 1 隻'));
    const expected = ['自動 迴旋斬'];
    await actions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 2', [{ name: '迴旋斬', level: 'Lv. 1 → 2' }], 'unconfirmed');
    });
    expected.push('自動 迴旋斬');
    await actions(page, expected);
    await noMoreActions(page, expected, 6100);
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 2', [{ name: '迴旋斬', level: 'Lv. 1 → 2' }]);
    });
    await noMoreActions(page, expected);
    await page.locator('button.ic-card').click();
    expected.push('手動 迴旋斬');
    await page.evaluate(() => {
      globalThis.raidFixture.cards('本局等級提升！Lv. 3', [{ name: '瞬步連擊', level: 'Lv. 2 → 3' }]);
    });
    expected.push('自動 瞬步連擊');
    await actions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true, spectator: true, hint: '封印圖騰 1／4' });
      globalThis.raidFixture.cards();
    });
    await panel(page).locator('#start').click();
    await noMoreActions(page, expected);
  });
  console.log('普通房間、晚到的炎魔證據、同款未確認選卡與觀戰');

  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => globalThis.raidFixture.room('殘暴炎魔・困難 × 2', '英雄'));
    await page.locator('.cv-go[data-act=start]').click();
    await page.evaluate(() => globalThis.raidFixture.loading('其他副本・困難'));
    await noMoreActions(page, ['手動 出發']);
    await page.evaluate(() => document.querySelector('.cv-load').remove());
    await page.waitForTimeout(350);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true });
      globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }]);
    });
    await noMoreActions(page, ['手動 出發']);
    await page.evaluate(() => globalThis.raidFixture.setHint('封印圖騰 1／4'));
    await actions(page, ['手動 出發', '自動 迴旋斬']);
  });
  console.log('其他副本讀取及殘留房間不沿用上一場炎魔線索與職業');

  await withRaidPage(browser, 'raid', async page => {
    const expected = ['自動 迴旋斬'];
    await actions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.reward();
      document.getElementById('windows').innerHTML = '<div class="crm crm-st" data-phase="room"><div class="cv-where"><div class="cv-banner"><b>其他副本・困難</b></div></div></div>';
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      document.getElementById('windows').replaceChildren();
      globalThis.raidFixture.cards('本局等級提升！Lv. 3', [{ name: '瞬步連擊', level: 'Lv. 2 → 3' }]);
    });
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true, intro: '水世界' });
      globalThis.raidFixture.cards();
    });
    await noMoreActions(page, expected);
  });
  console.log('領獎轉房間不繼承殘留的炎魔 HUD');
}

async function verifyBattleGuard(browser) {
  const options = { movement: 'patrol' };
  await withRaidPage(browser, 'raid-reload', async page => {
    await actions(page, ['自動 迴旋斬']);
    await page.reload();
    await noMoreActions(page, [], 1600);
    await panel(page).locator('#start').click();
    await noMoreActions(page);
    await page.evaluate(() => {
      globalThis.raidFixture.setHint('封印圖騰 1／4');
      globalThis.raidFixture.cards();
    });
    await actions(page, ['自動 迴旋斬']);
    await page.keyboard.press('F8');
    await page.reload();
    await noMoreActions(page, [], 1600);
    await page.evaluate(() => {
      globalThis.raidFixture.setHint('封印圖騰 1／4');
      globalThis.raidFixture.cards();
    });
    await noMoreActions(page);
    await panel(page).locator('#start').click();
    await actions(page, ['自動 迴旋斬']);
  }, options);
  console.log('重載後保護炎魔、恢復可見證據後接續、F8 跨重載');

  await withRaidPage(browser, 'raid', async page => {
    const expected = ['自動 迴旋斬'];
    await actions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.battle();
      document.getElementById('tuohuang-farm-controls').dataset.version = 'fixture-previous';
      const script = document.createElement('script');
      script.src = '../chrome-extension/game.js';
      return new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = reject;
        document.body.append(script);
      });
    });
    await noMoreActions(page, expected, 1600);
    await panel(page).locator('#start').click();
    await noMoreActions(page, expected);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ intro: '水世界' });
      globalThis.raidFixture.cards();
    });
    expected.push('自動 迴旋斬');
    await actions(page, expected);
    await page.keyboard.press('F8');
  }, options);
  console.log('同頁換版保護炎魔，明確普通戰鬥可接續');

  await withRaidPage(browser, 'party-reload', async page => {
    await status(page).filter({ hasText: '回到獵人營地重新開始' }).waitFor();
    await page.reload();
    await noMoreActions(page, [], 1600);
    await panel(page).locator('#start').click();
    await noMoreActions(page);
    await page.evaluate(() => globalThis.raidFixture.camp());
    await page.waitForTimeout(350);
    await page.evaluate(() => {
      globalThis.raidFixture.battle();
      globalThis.raidFixture.cards();
    });
    await actions(page, ['自動 迴旋斬']);
    await page.keyboard.press('F8');
  }, options);
  console.log('普通組隊重載維持保護，返回營地可解除');

  await withRaidPage(browser, 'camp', async page => {
    await page.evaluate(() => globalThis.raidFixture.room('殘暴炎魔・困難 × 2', '英雄'));
    await page.locator('.cv-go[data-act=start]').click();
    await page.evaluate(() => globalThis.raidFixture.camp());
    await page.waitForTimeout(350);
    await page.evaluate(() => {
      globalThis.raidFixture.battle({ party: true });
      globalThis.raidFixture.cards('選一個起手技能', [{ name: '迴旋斬' }, { name: '究極突刺' }]);
    });
    const expected = ['手動 出發'];
    await noMoreActions(page, expected);
    await panel(page).locator('#start').click();
    await noMoreActions(page, expected);
    await page.evaluate(() => globalThis.raidFixture.setHint('封印圖騰 1／4'));
    expected.push('自動 迴旋斬');
    await actions(page, expected);
  }, options);
  console.log('出發後取消回營，下一個隊伍不沿用前場線索或職業');
}

async function verifyManualBoundary(browser, scenario, { mode = 'normal', progress } = {}) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const prefs = { mode, job: '暗影神偷', map: '水世界', difficulty: '困難', saleCeiling: 'blue',
    plans: { 暗影神偷: { opening: '輪斬流派' } }, autoResume: !progress };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(({ key, settings }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(settings));
    }, { key: storageKey, settings: prefs });
    await page.goto(fixture + '?case=' + scenario);
    if (progress) {
      await page.evaluate(({ key, prefKey, stored }) => {
        localStorage.setItem(prefKey, JSON.stringify({ ...JSON.parse(localStorage.getItem(prefKey)), autoResume: true }));
        sessionStorage.setItem(key, JSON.stringify({
          tab: 'fixture', path: location.pathname, blocked: false, progress: stored,
        }));
      }, { key: checkpointKey, prefKey: storageKey, stored: progress });
      await page.reload();
    }
    try {
      await status(page).filter({ hasText: '回到獵人營地重新開始' }).waitFor({ timeout: 2200 });
    } catch (cause) {
      throw new Error(`${scenario} 未阻擋接手：${await status(page).textContent()}\n${await events(page)}`, { cause });
    }
    await panel(page).locator('#start').click();
    assert.match(await status(page).textContent(), /回到獵人營地重新開始/u);
    assert.equal(await events(page), '');
    assert.deepEqual(await panel(page).locator('#farm-mode option').evaluateAll(options => options.map(option => option.value)), ['normal', 'reboot']);
    assert.ok(!(await panel(page).locator('#farm-map').textContent()).includes('炎魔'));
    assert.equal(await panel(page).locator('#farm-map').inputValue(), prefs.map);
    assert.equal(await panel(page).locator('#farm-opening').inputValue(), prefs.plans.暗影神偷.opening);
    if (mode === 'zakum') {
      await page.reload();
      await status(page).filter({ hasText: '回到獵人營地重新開始' }).waitFor({ timeout: 2200 });
      assert.equal(await events(page), '');
      await page.evaluate(() => globalThis.returnToFixtureCamp());
      await panel(page).locator('#start').click();
      await page.locator('#events').filter({ hasText: '出發拓荒' }).waitFor({ timeout: 2200 });
      assert.equal(await events(page), '出發拓荒\n');
    }
    assert.deepEqual(errors, []);
    console.log(`停止自動接手 ${scenario}／${mode}`);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined, args: ['--disable-background-networking'] });
  try {
    if (process.argv[2] === 'solo') return await verifySolo(browser);
    if (process.argv[2] === 'party') return await verifyParty(browser);
    if (process.argv[2] === 'guard') return await verifyBattleGuard(browser);
    await verifySolo(browser);
    await verifyParty(browser);
    await verifyBattleGuard(browser);
    const progress = { config: { job: '暗影神偷', map: { name: '水世界' } },
      battleMap: '水世界', limit: 1, done: 0, sold: 0, ringsLocked: 0 };
    await verifyManualBoundary(browser, 'checkpoint', { progress: {
      ...progress, config: { ...progress.config, zakum: true, map: { name: '殘暴炎魔' } }, battleMap: '殘暴炎魔',
    } });
    await verifyManualBoundary(browser, 'checkpoint', { progress: { ...progress, battleMap: '未知地圖' } });
    await verifyManualBoundary(browser, 'raid', { progress: { ...progress, battleMap: '未知地圖' } });
    await verifyManualBoundary(browser, 'battle', { mode: 'zakum' });
    for (const scenario of ['party', 'reward', 'result', 'room']) await verifyManualBoundary(browser, scenario);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
