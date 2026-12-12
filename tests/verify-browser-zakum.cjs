'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'zakum-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const events = page => page.locator('#events').textContent();

async function wait(page, locator, text, timeout = 45000) {
  try {
    await locator.filter({ hasText: text }).waitFor({ timeout });
  } catch (error) {
    throw new Error(`未觀察到 ${text}\n${await status(page).textContent()}\n${await events(page)}`, { cause: error });
  }
}

async function runTrial(browser, scenario, check, { mode = 'zakum', start = true, rounds = 1 } = {}) {
  const context = await browser.newContext(scenario === 'high-dpi-entry' ?
    { viewport: { width: 1400, height: 850 }, deviceScaleFactor: 1.25 } : { viewport: { width: 1100, height: 800 } });
  try {
    await context.addInitScript(farmMode => {
      const key = 'tuohuang-farm-settings';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ mode: farmMode, difficulty: '煉獄' }));
    }, mode);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${fixture}?case=${scenario}`);
    await panel(page).getByLabel('場次').fill(String(rounds));
    if (start) await panel(page).locator('#start').click();
    await check(page);
    assert.doesNotMatch(await events(page), /不允許的房間操作|誤點營地|營地按鈕|販售|遮擋期間仍走位/u);
    const ledger = await page.evaluate(() => globalThis.zakumFixtureLedger());
    assert.deepEqual(ledger.operations, { openCommission: 0, deliver: 0, openMerchant: 0, listSale: 0, confirmSale: 0 });
    assert.deepEqual(errors, []);
    console.log(`炎魔回放 ${scenario} 通過`);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined });
  try {
    const cases = [
      ['success', async page => {
        await wait(page, status(page), '已領取通關寶箱，完成 1 場單人炎魔並返回獵人營地。');
        const log = await events(page);
        for (const line of ['副本入口', '私房就緒', '選殘暴炎魔', '選難度 煉獄', '單人出發', '起手選卡 迴旋斬', '穿門 1', '穿門 2', '穿門 3',
          '白點暫時消失', '經過第三門時有對話', '第 4 關目標 1', '選箱 2', '收下', '回營 1']) assert.ok(log.includes(`${line}\n`), line);
        assert.equal((log.match(/^選箱 .+$/gmu) ?? []).length, 1);
      }],
      ['two-rounds', async page => {
        await wait(page, status(page), '已領取通關寶箱，完成 2 場單人炎魔並返回獵人營地。', 75000);
        await page.waitForFunction(() => globalThis.zakumFixtureLedger().campInventory.length === 4);
        const log = await events(page);
        for (const line of ['私房就緒', '單人出發', '起手選卡 迴旋斬', '穿門 1', '穿門 2', '穿門 3', '選箱 2', '收下']) {
          assert.equal(log.split('\n').filter(event => event === line).length, 2, line);
        }
        assert.equal((log.match(/^回營 [12]$/gmu) ?? []).length, 2);
        const ledger = await page.evaluate(() => globalThis.zakumFixtureLedger());
        for (const round of [1, 2]) {
          const ids = ['存量藍裝', ...Array.from({ length: round }, (_, i) => `寶箱綠裝-${i + 1}`)];
          assert.deepEqual(ledger.campInventory.filter(entry => entry.round === round), [
            { round, time: '回營', ids }, { round, time: '回營後', ids },
          ]);
          assert.ok(log.includes(`自己開到 寶箱綠裝-${round}\n收下\n單人結算 ${round}\n回營 ${round}\n完成計數 ${round}\n`));
        }
        assert.deepEqual(ledger.inventory, ['存量藍裝', '寶箱綠裝-1', '寶箱綠裝-2']);
        assert.deepEqual(ledger.saleEligible, ledger.inventory);
      }, { rounds: 2 }],
      ['high-dpi-entry', async page => {
        await wait(page, page.locator('#events'), '單人出發');
        assert.match(await events(page), /^副本入口\n密碼房\n私房就緒\n選殘暴炎魔\n選難度 煉獄\n單人出發/u);
        await page.keyboard.press('F8');
      }],
      ['party', async page => {
        await wait(page, status(page), '副本有其他成員');
        assert.doesNotMatch(await events(page), /單人出發|選箱|回營/u);
      }],
      ['daily', async page => {
        await wait(page, status(page), '今天的 10 場已經打完了');
        assert.doesNotMatch(await events(page), /選箱|回營/u);
      }],
      ['network', async page => {
        await wait(page, page.locator('#events'), '重試');
        await wait(page, status(page), '網路連不上，寶箱還沒開成。');
        const log = await events(page);
        assert.equal((log.match(/^重試$/gmu) ?? []).length, 1);
        assert.equal((log.match(/^選箱 .+$/gmu) ?? []).length, 1);
        assert.doesNotMatch(log, /自己開到|收下|單人結算|回營|完成計數/u);
        assert.deepEqual((await page.evaluate(() => globalThis.zakumFixtureLedger())).campInventory, []);
        assert.deepEqual((await page.evaluate(() => globalThis.zakumFixtureLedger())).inventory, ['存量藍裝']);
      }],
      ['network-recovery', async page => {
        await wait(page, status(page), '已領取通關寶箱，完成 1 場單人炎魔並返回獵人營地。');
        const log = await events(page);
        assert.equal((log.match(/^重試$/gmu) ?? []).length, 1);
        assert.equal((log.match(/^選箱 .+$/gmu) ?? []).length, 1);
        assert.match(log, /選箱 2\n重試\n自己開到 寶箱綠裝-1\n收下\n單人結算 1\n回營 1/u);
      }],
      ['defeat', async page => {
        await wait(page, status(page), '本場炎魔未通關');
        assert.doesNotMatch(await events(page), /選箱|回營/u);
      }],
      ['stop-reward', async page => {
        await wait(page, page.locator('#events'), '選箱 2');
        await page.keyboard.press('F8');
        await wait(page, status(page), '已按 F8 停止');
        await page.waitForTimeout(600);
        assert.equal((await events(page)).match(/選箱/gu).length, 1);
        assert.doesNotMatch(await events(page), /收下|回營/u);
      }],
      ['stop-battle', async page => {
        await wait(page, page.locator('#events'), '第 1 關目標 1');
        await page.keyboard.press('F8');
        await wait(page, status(page), '已按 F8 停止');
        const stoppedLog = await events(page);
        await page.waitForTimeout(700);
        assert.equal(await events(page), stoppedLog);
        assert.doesNotMatch(stoppedLog, /穿門|選箱|回營/u);
      }],
      ['reload', async page => {
        await wait(page, page.locator('#events'), '選箱 2');
        await page.reload();
        await page.locator('.rc-win .mine').waitFor();
        await panel(page).locator('#start').click();
        await wait(page, status(page), '請從獵人營地開始單人炎魔');
        assert.doesNotMatch(await events(page), /選箱|收下|回營/u);
      }],
      ['existing-party', async page => {
        await page.locator('.rc-win').waitFor();
        await page.waitForTimeout(650);
        assert.doesNotMatch(await events(page), /選箱|收下|回營/u);
      }, { mode: 'normal', start: false }],
    ];
    const only = process.env.TUOHUANG_ZAKUM_CASE?.split(',');
    for (const [name, check, options] of cases) if (!only || only.includes(name)) await runTrial(browser, name, check, options);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
