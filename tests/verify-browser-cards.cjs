'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

async function verifyNewJobs(browser, fixture) {
  const cases = [
    { job: '龍魔導', otherJob: '影武者', alternate: '火輪舞', opening: '閃電球' },
    { job: '影武者', otherJob: '龍魔導', alternate: '狂刃風暴', opening: '翔空落葉斬' },
    { job: '機甲戰神', otherJob: '精靈遊俠', alternate: '加格林射擊', opening: '火箭衝擊', removal: '磁場' },
    { job: '精靈遊俠', otherJob: '機甲戰神', alternate: '昇龍刺擊', opening: '落葉旋風射擊', removal: '獨角獸射擊' },
  ];
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(() => { Math.random = () => 0; });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const panel = page.locator('#tuohuang-farm-controls');
    const showSettings = () => panel.getByText('職業、技能與關卡', { exact: true }).click();
    const selectJob = panel.locator('#farm-job');
    const selectOpening = panel.locator('#farm-opening');
    const status = panel.locator('[role=status]');
    const matchStatus = text => status.filter({ hasText: text }).waitFor({ timeout: 7000 });
    const fixtureFor = (job, stage) => `${fixture}?job=${encodeURIComponent(job)}&job-cards=${stage}`;

    await page.goto(fixtureFor(cases[0].job, 'camp'));
    await showSettings();
    assert.equal(await selectJob.locator('option').count(), 16);
    for (const { job, alternate, opening, removal } of cases) {
      assert.equal(await selectJob.locator(`option[value="${job}"]`).textContent(), job);
      await selectJob.selectOption(job);
      assert.equal(await panel.getByText('此職業需轉職卡解鎖。', { exact: true }).isVisible(), Boolean(removal));
      assert.equal(await selectOpening.inputValue(), '');
      assert.equal(await panel.locator('#farm-opening-second').inputValue(), '');
      assert.equal(await panel.locator('#farm-opening-third').inputValue(), '');
      assert.equal(await panel.locator('#farm-opening-fourth').inputValue(), '');
      assert.equal(await panel.locator('#farm-fallback').count(), 0);
      const options = await selectOpening.locator('option').evaluateAll(entries => entries.map(option => option.value));
      assert.ok(options.includes(alternate) && options.includes(opening));
      assert.ok(!options.includes('迴旋斬'));
      await selectOpening.selectOption(opening);
      if (removal) {
        const priority = panel.locator('#farm-priority-add');
        const remove = panel.locator('#farm-removal-add');
        if (!await priority.isVisible()) await panel.locator('#farm-priority-summary').click();
        if (!await remove.isVisible()) await panel.locator('#farm-removal-summary').click();
        await priority.selectOption(alternate);
        await remove.selectOption(removal);
      }
    }

    for (const { job, otherJob, alternate, opening, removal } of cases) {
      await page.goto(fixtureFor(job, 'camp'));
      await showSettings();
      await selectJob.selectOption(otherJob);
      await panel.getByRole('button', { name: '開始', exact: true }).click();
      await matchStatus(`請先在遊戲切換至「${otherJob}」。`);
      await selectJob.selectOption(job);
      assert.equal(await selectOpening.inputValue(), opening);
      if (removal) {
        assert.equal(await panel.locator('#farm-priority select').inputValue(), alternate);
        assert.equal(await panel.locator('#farm-removal select').inputValue(), removal);
      }
      const game = page.locator('#app');
      await game.getByRole('button', { name: '天賦', exact: true }).click();
      await panel.getByText('補充技能清單', { exact: true }).click();
      await panel.getByRole('button', { name: '讀取遊戲天賦', exact: true }).click();
      await matchStatus(`已讀取「${job}」2 個技能名稱。`);
      const seen = await page.evaluate(name => JSON.parse(localStorage.getItem('tuohuang-farm-settings')).seen[name], job);
      assert.deepEqual(seen, [alternate, opening]);
      await game.getByRole('button', { name: '返回', exact: true }).click();
      await showSettings();
      await panel.getByRole('button', { name: '開始', exact: true }).click();
      await page.locator('#events').filter({ hasText: `選擇 ${opening}` }).waitFor({ timeout: 9000 });

      const battlePage = await context.newPage();
      try {
        battlePage.on('pageerror', error => errors.push(error.message));
        await battlePage.addInitScript(other => {
          const key = 'tuohuang-farm-settings';
          const preferences = JSON.parse(localStorage.getItem(key));
          localStorage.setItem(key, JSON.stringify({ ...preferences, job: other, autoResume: true }));
        }, otherJob);
        await battlePage.goto(fixtureFor(job, 'battle'));
        assert.equal(await battlePage.locator('#hud .oh-status > .jb').textContent(), job);
        assert.equal(await battlePage.locator('#tuohuang-farm-controls #farm-job').inputValue(), otherJob);
        await battlePage.locator('#events').filter({ hasText: `選擇 ${opening}` }).waitFor({ timeout: 9000 });
      } finally {
        await battlePage.close();
      }
    }
    assert.deepEqual(errors, []);
    console.log('Chromium fixture 通過：職業下拉、四職業各自儲存技能、核對營地和天賦，以及依本局職業自動選卡。');
  } finally {
    await context.close();
  }
}

async function verifyModernCards(browser, fixture) {
  const cases = [
    ['opening', '選擇 迴旋斬', ['第四張牌可選', '選擇 迴旋斬']],
    ['stored', '已完成累積選卡', ['打開累積選卡', '選擇 迴旋斬', '選擇 最高品質強化']],
    ['order', '已完成累積選卡', ['打開累積選卡', '選擇 迴旋斬', '選擇 祝福加持']],
  ];
  for (const [scenario, finish, expected] of cases) {
    const page = await browser.newPage({ viewport: { width: 1100, height: 950 } });
    try {
      await page.addInitScript(() => localStorage.setItem('tuohuang-farm-settings', JSON.stringify({
        autoResume: false, plans: { 暗影神偷: { opening: '迴旋斬', skills: ['迴旋斬', '最高品質強化'] } },
      })));
      await page.goto(`${fixture}?modern-cards=${scenario}`);
      const panel = page.locator('#tuohuang-farm-controls');
      await panel.getByRole('button', { name: '接續本場', exact: true }).click();
      const events = page.locator('#events');
      try {
        await events.filter({ hasText: finish }).waitFor({ timeout: 5200 });
      } catch (cause) {
        throw new Error(`${scenario} 未完成：${await panel.locator('[role=status]').textContent()}\n${await events.textContent()}`, { cause });
      }
      const log = await events.textContent();
      assert.deepEqual(log.match(/^(?:選擇 .+|第四張牌可選|打開累積選卡)$/gmu), expected);
      assert.doesNotMatch(log, /^重抽$|^移除 /mu);
    } finally {
      await page.close();
    }
  }
}

async function verifyPriorityCards(browser, fixture) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 950 } });
  try {
    await page.addInitScript(() => localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job: '英雄', autoResume: false,
      plans: { 英雄: { opening: '首位缺席', thirdOpening: '第三技能', fourthOpening: '第四技能', skills: ['一般首選', '紅牌', '橙牌'] } },
    })));
    await page.goto(`${fixture}?level-cards=six-step&job=英雄`);
    const panel = page.locator('#tuohuang-farm-controls');
    const events = page.locator('#events');
    await panel.getByRole('button', { name: '接續本場', exact: true }).click();
    try {
      await events.filter({ hasText: '完成六段排序回放' }).waitFor({ timeout: 12000 });
    } catch (cause) {
      throw new Error(`六段排序沒有完成\n${await panel.locator('[role=status]').textContent()}\n${await events.textContent()}`, { cause });
    }
    assert.deepEqual((await events.textContent()).match(/^(?:選擇 .+|冷卻前後值已顯示|重抽|移除 .+)$/gmu), [
      '選擇 第三技能', '選擇 第四技能', '選擇 紅牌', '選擇 橙牌', '選擇 新啟用被動',
      '選擇 紫牌', '冷卻前後值已顯示', '選擇 縮短冷卻', '選擇 一般首選',
    ]);
    console.log('Chromium fixture 通過：已知起手、紅橙、啟用、紫、冷卻及清單依序執行，不重抽；辨識實際冷卻前後值與新增欄。');
  } finally {
    await page.close();
  }
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    headless: process.env.TUOHUANG_HEADFUL !== '1' });
  try {
    const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
    await verifyModernCards(browser, fixture);
    await verifyPriorityCards(browser, fixture);
    const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
    await context.addInitScript(() => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job: '英雄', autoResume: false,
        plans: { 英雄: { opening: '未抽到的起手', skills: [...Array.from({ length: 128 }, (_, i) => `自訂技能${i}`), '反射之盾'] } } }));
      Math.random = () => 0.999;
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${fixture}?level-cards=1&job=英雄`);
    const panel = page.locator('#tuohuang-farm-controls');
    await panel.getByRole('button', { name: '接續本場', exact: true }).click();
    const events = page.locator('#events');
    try {
      await page.waitForFunction(() => document.querySelector('#events').textContent.includes('完成連續兩手一般升級'),
        null, { timeout: 9000 });
    } catch (error) {
      const status = await panel.locator('[role=status]').textContent();
      throw new Error(`一般升級沒有完成\n${status}\n${await events.textContent()}`, { cause: error });
    }
    const result = await events.textContent();
    assert.deepEqual(result.split('\n').filter(line => line.startsWith('選擇 ')), ['選擇 反射之盾', '選擇 戰技乙']);
    assert.doesNotMatch(result, /尚未完整|尚未顯示|使用重抽|使用移除/u);
    assert.deepEqual(errors, []);
    for (const [scenario, firstOpening] of [['opening', '聲勢'], ['activation', '戰意喪失']]) {
      const openingContext = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
      try {
        await openingContext.addInitScript(opening => {
          localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job: '英雄', autoResume: false,
            plans: { 英雄: { opening, secondOpening: '振奮', skills: ['反射之盾'] } } }));
        }, firstOpening);
        const openingPage = await openingContext.newPage();
        const openingErrors = [];
        openingPage.on('pageerror', error => openingErrors.push(error.message));
        await openingPage.goto(`${fixture}?level-cards=${scenario}&job=英雄`);
        await openingPage.locator('#tuohuang-farm-controls').getByRole('button', { name: '接續本場', exact: true }).click();
        await openingPage.locator('#events').filter({ hasText: '完成三手一般升級' }).waitFor({ timeout: 12000 });
        const openingLog = await openingPage.locator('#events').textContent();
        assert.deepEqual(openingLog.match(/^選擇 .+$/gmu), [`選擇 ${firstOpening}`, '選擇 振奮', '選擇 反射之盾'], scenario);
        assert.doesNotMatch(openingLog, /尚未完整|尚未顯示|使用重抽|使用移除/u);
        assert.deepEqual(openingErrors, []);
      } finally {
        await openingContext.close();
      }
    }
    console.log('Chromium fixture 通過：長清單與可點 Lv 隨機；一般升級先補啟用 Lv. 10 和晚顯示標籤的 Lv. 12 起手，再依清單選牌。');
    const pendingCases = [
      ['pending-talent', ['重抽', '重抽已恢復', '重抽', '選擇 鬥氣爆發', '選擇 反射之盾']],
      ['pending-talent-exhausted', ['取消移除', '重抽', '重抽', '選擇 戰意喪失', '選擇 反射之盾']],
      ['pending-talent-blocked', ['顯示重抽剩 0', '選擇 戰意喪失', '選擇 反射之盾']],
      ['pending-talent-unknown', ['顯示重抽剩 0', '選擇 反射之盾', '選擇 反射之盾']],
      ['pending-talent-manual', ['持續等待重抽', '選擇 戰意喪失', '選擇 反射之盾']],
      ['pending-talent-no-reroll', ['選擇 戰意喪失', '選擇 反射之盾']],
    ];
    for (const [scenario, expected] of pendingCases) {
      const talentContext = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
      try {
        await talentContext.addInitScript(() => {
          localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job: '英雄', autoResume: false,
            plans: { 英雄: { opening: '聲勢' } } }));
          Math.random = () => 0;
        });
        const talentPage = await talentContext.newPage();
        const talentErrors = [];
        talentPage.on('pageerror', error => talentErrors.push(error.message));
        await talentPage.goto(`${fixture}?level-cards=${scenario}&job=英雄`);
        const talentPanel = talentPage.locator('#tuohuang-farm-controls');
        await talentPanel.getByRole('button', { name: '接續本場', exact: true }).click();
        const talentEvents = talentPage.locator('#events');
        try {
          if (scenario === 'pending-talent-manual') {
            await talentEvents.filter({ hasText: '持續等待重抽' }).waitFor({ timeout: 8000 });
            assert.match(await talentPanel.locator('[role=status]').textContent(), /也可手動選卡/u);
            await talentPage.locator('#modal .ic-card').filter({ hasText: '戰意喪失' }).click();
          }
          await talentEvents.filter({ hasText: '完成待抽天賦回放' }).waitFor({ timeout: 10000 });
        } catch (error) {
          const status = await talentPanel.locator('[role=status]').textContent();
          throw new Error(`${scenario} 沒有完成\n${status}\n${await talentEvents.textContent()}\n${talentErrors.join('\n')}`, { cause: error });
        }
        const talentLog = await talentEvents.textContent();
        assert.deepEqual(talentLog.match(/^(?:重抽|重抽已恢復|顯示重抽剩 0|持續等待重抽|取消移除|選擇 .+)$/gmu), expected, scenario);
        assert.doesNotMatch(talentLog, /^移除 |尚未完整|尚未顯示/mu);
        assert.equal(await talentPage.locator('#hud .ih-tip .hd b').textContent(), '聲勢', scenario);
        assert.deepEqual(talentErrors, []);
      } finally {
        await talentContext.close();
      }
    }
    console.log('Chromium fixture 通過：連續追抽、重抽久未恢復或次數未知時等待、為零或沒有按鈕時備援、手選後接續、取消移除及提示還原。');
    await verifyNewJobs(browser, fixture);
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
