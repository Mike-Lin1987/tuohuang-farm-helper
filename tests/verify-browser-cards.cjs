'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    headless: process.env.TUOHUANG_HEADFUL !== '1' });
  try {
    const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
    await context.addInitScript(() => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job: '英雄', autoResume: false,
        plans: { 英雄: { opening: '未抽到的起手', skills: [...Array.from({ length: 128 }, (_, i) => `自訂技能${i}`), '反射之盾'] } } }));
      Math.random = () => 0.999;
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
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
            plans: { 英雄: { opening, secondOpening: '振奮', skills: ['反射之盾'], premiumSkills: ['反射之盾'] } } }));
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
            plans: { 英雄: { opening: '聲勢', skills: ['反射之盾'], premiumSkills: ['反射之盾'] } } }));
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
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
