'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const events = page => page.locator('#events').textContent();
const inventoryEntries = page => events(page).then(log => (log.match(/^販售帳本 .+$/gmu) ?? [])
  .map(line => JSON.parse(line.slice('販售帳本 '.length))));
const config = page => panel(page).getByText('職業、技能與關卡', { exact: true });

async function wait(page, locator, expected, timeout = 22000) {
  try {
    await locator.filter({ hasText: expected }).waitFor({ timeout });
  } catch (error) {
    throw new Error(`未觀察到 ${expected}\n${await status(page).textContent()}\n${await events(page)}`, { cause: error });
  }
}

async function launch(page) {
  const button = name => page.locator('#app').getByRole('button', { name, exact: true });
  await button('出發拓荒').click();
  await button('出發').click();
}

async function trial(browser, { name, ceiling, reboot = false, rounds = 1, extra = '' }, verify) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(() => {
      const key = 'tuohuang-farm-settings';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ autoResume: true,
        saleCeiling: ['gold'], job: '暗影神偷', map: '龍之谷' }));
    });
    const page = await context.newPage();
    const exceptions = [];
    page.on('pageerror', error => exceptions.push(error.message));
    const map = reboot ? '冒險者修練場3' : '龍之谷';
    await page.goto(`${fixture}?quick-rounds=1&sale-trial=${name}&start-map=${encodeURIComponent(map)}${extra}`);
    await panel(page).getByLabel('場次').fill(String(rounds));
    await config(page).click();
    const field = panel(page).getByLabel('出售品階上限');
    assert.equal(await field.inputValue(), 'blue');
    assert.deepEqual(await field.locator('option').allTextContents(), ['藍色以下', '紫色以下', '金色以下']);
    if (reboot) await panel(page).getByLabel('刷圖模式').selectOption('reboot');
    if (ceiling) await field.selectOption(ceiling);
    assert.equal(await panel(page).getByLabel('刷圖模式').inputValue(), reboot ? 'reboot' : 'normal');
    assert.equal(await panel(page).getByLabel('關卡').inputValue(), map);
    await config(page).click();
    await launch(page);
    await verify(page);
    assert.deepEqual(exceptions, []);
  } finally {
    await context.close();
  }
}

async function sold(browser, options, expected, filters, arms, keep = []) {
  await trial(browser, options, async page => {
    await wait(page, status(page), /已完成 1 場，累計賣出/u);
    const entries = await inventoryEntries(page);
    assert.equal(entries.length, 1);
    assert.deepEqual(entries[0].sold.map(item => item.uid), expected.map(index => `裝備-${index}`));
    assert.deepEqual(entries[0].tiers, filters);
    for (const index of keep) assert.ok(entries[0].kept.find(item => item.uid === `裝備-${index}`));
    const log = await events(page);
    assert.equal((log.match(/進入二次販售確認/gu) ?? []).length, arms);
    assert.doesNotMatch(log, /販售範圍錯誤|誤按解鎖|試圖出售已上鎖裝備/u);
    if (options.name === 'rings') {
      const rings = entries[0].kept.filter(item => item.name === 'Reboot戰士之戒');
      assert.deepEqual(rings.map(item => [item.uid, item.locked]), [['裝備-7', true], ['裝備-8', true]]);
      assert.match(log, /開啟拓荒委託[\s\S]*檢查角色背包[\s\S]*確認上鎖[\s\S]*確認上鎖[\s\S]*走到摩根/u);
      if (options.extra?.includes('commission=deliver')) {
        assert.match(log, /交付委託格 5 委託綠裝[\s\S]*交付委託格 6 委託藍裝[\s\S]*檢查角色背包/u);
      }
    }
  });
}

async function blocked(browser, name, message, arm = false) {
  await trial(browser, { name, ceiling: 'gold' }, async page => {
    await wait(page, status(page), message);
    assert.deepEqual(await inventoryEntries(page), []);
    const log = await events(page);
    assert.equal(log.includes('進入二次販售確認'), arm);
    assert.doesNotMatch(log, /取消空清單|關閉摩根商店/u);
  });
}

async function restored(browser) {
  await trial(browser, { name: 'reload', ceiling: 'gold', extra: '&auto-resume-trial=reload' }, async page => {
    await wait(page, page.locator('#events'), /販售帳本/u);
    assert.equal(await page.locator('.u2-scr-bulk').count(), 1);
    await page.reload();
    await wait(page, status(page), /請核對背包與本次販售結果/u);
    await page.waitForTimeout(950);
    assert.equal((await inventoryEntries(page)).length, 1);
    assert.equal(await page.locator('.u2-scr-bulk').count(), 0);
  });
}

async function multipleRounds(browser) {
  await trial(browser, { name: 'multi', ceiling: 'purple', rounds: 2 }, async page => {
    await wait(page, status(page), /已完成 2 場，累計賣出 5 件/u, 35000);
    const entries = await inventoryEntries(page);
    assert.deepEqual(entries.map(entry => entry.sold.map(item => item.uid)),
      [['裝備-0', '裝備-1', '裝備-2'], ['裝備-7', '裝備-8']]);
    assert.deepEqual(entries.map(entry => entry.tiers), [['0', '1', '2'], ['0', '1', '2']]);
  });
}

async function village(page) {
  await page.locator('#hud').getByRole('button', { name: '出發拓荒', exact: true }).click({ trial: true, timeout: 3000 });
  assert.equal(await page.locator('.u2-scr-shop, .u2-scr-bulk').filter({ visible: true }).count(), 0);
}

async function emptyToVillage(browser, name, { rounds = 1, ceiling = 'gold', cancel = true, extra = '' } = {}) {
  await trial(browser, { name, ceiling, rounds, extra }, async page => {
    const completed = new RegExp(`已完成 ${rounds} 場，累計賣出 0 件`, 'u');
    await wait(page, status(page), new RegExp(`${completed.source}|需手動返回營地`, 'u'), 35000);
    assert.match(await status(page).textContent(), completed, await events(page));
    await village(page);
    const log = await events(page);
    assert.equal((log.match(/取消空清單/gu) ?? []).length, cancel ? rounds : 0);
    assert.equal((log.match(/完成第 \d+ 場/gu) ?? []).length, rounds);
    assert.equal((log.match(/^回營地$/gmu) ?? []).length, rounds);
    assert.equal((log.match(/開啟一鍵賣/gu) ?? []).length, cancel ? rounds : 0);
    assert.equal((log.match(/關閉摩根商店/gu) ?? []).length, name === 'empty-direct' ? 0 : rounds);
    assert.doesNotMatch(log, /點了一鍵賣標頭 X|失敗：從結算/u);
    assert.deepEqual(await inventoryEntries(page), []);
  });
}

async function resultBlocked(browser, mode, { cleared, reason } = {}) {
  await trial(browser, { name: 'zero-hidden', extra: `&result-ui=${mode}` }, async page => {
    await wait(page, status(page), /需手動返回營地/u);
    if (reason) assert.match(await status(page).textContent(), reason);
    if (cleared) {
      await wait(page, page.locator('#events'), cleared);
      await page.locator('.u2-scr-result button[data-act=back]').click({ trial: true });
      await page.waitForTimeout(500);
    }
    assert.equal(await page.locator('.u2-scr-result').count(), 1);
    assert.doesNotMatch(await events(page), /^回營地$|^開啟拓荒委託$|^走到摩根$|^失敗：/mu);
  });
}

async function resultNotAcknowledged(browser) {
  await trial(browser, { name: 'zero-hidden', extra: '&result-ui=no-ack' }, async page => {
    await wait(page, status(page), /未確認返回獵人營地或載入拓荒委託/u);
    assert.equal(await page.locator('.u2-scr-result').count(), 1);
    const log = await events(page);
    assert.equal((log.match(/^遊戲未回應回營點擊$/gmu) ?? []).length, 1);
    assert.doesNotMatch(log, /^開啟拓荒委託$|^走到摩根$|^失敗：/mu);
  });
}

async function stopWaitingForResult(browser) {
  await trial(browser, { name: 'zero-hidden', extra: '&result-ui=covered' }, async page => {
    await wait(page, status(page), /等待結算/u);
    await page.keyboard.press('F8');
    await wait(page, status(page), /已按 F8 停止/u);
    await page.locator('.fixture-cover').evaluate(cover => cover.remove());
    await page.locator('.u2-scr-result button[data-act=back]').click({ trial: true });
    await page.waitForTimeout(500);
    assert.equal(await page.locator('.u2-scr-result').count(), 1);
    assert.doesNotMatch(await events(page), /^回營地$|^開啟拓荒委託$|^走到摩根$|^失敗：/mu);
  });
}

async function expanded(browser, name) {
  await trial(browser, { name, ceiling: 'gold', extra: '&result-ui=new' }, async page => {
    if (name === 'expanded-invalid') {
      await wait(page, status(page), /無法核對完整背包/u);
      assert.doesNotMatch(await events(page), /送出上鎖|走到摩根|販售帳本/u);
      return;
    }
    await wait(page, status(page), /已完成 1 場，累計賣出 4 件/u);
    const [ledger] = await inventoryEntries(page);
    assert.deepEqual(ledger.tiers, ['0', '1', '2', '3']);
    assert.ok(ledger.sold.some(item => item.index === '257'));
    const rings = ledger.kept.filter(item => item.name === 'Reboot戰士之戒');
    assert.deepEqual(rings.map(item => [item.index, item.locked]), [['256', true], ['299', true]]);
    const log = await events(page);
    assert.match(log, /回營地[\s\S]*開啟拓荒委託[\s\S]*確認上鎖[\s\S]*確認上鎖[\s\S]*走到摩根/u);
    assert.doesNotMatch(log, /失敗：|誤按解鎖/u);
  });
}

async function commissionChoices(browser, mode, stopMessage) {
  await trial(browser, { name: 'zero-commission', extra: `&result-ui=new&commission=${mode}` }, async page => {
    if (stopMessage) {
      await wait(page, status(page), stopMessage);
      const log = await events(page);
      assert.doesNotMatch(log, /失敗：|交付委託格|走到摩根|販售帳本/u);
      if (mode === 'single-affix') {
        assert.match(log, /開啟委託額外確認/u);
        assert.equal(await page.locator('#modal [role="alertdialog"]').count(), 1);
      }
      return;
    }
    await wait(page, status(page), /已完成 1 場，累計賣出 0 件/u);
    const log = await events(page);
    assert.match(log, /回營地[\s\S]*開啟拓荒委託[\s\S]*開始核對委託格 5 紫鋼劍/u);
    assert.match(log, /交付委託格 6 委託藍裝[\s\S]*關閉拓荒委託[\s\S]*走到摩根/u);
    if (mode === 'variants') {
      assert.match(log, /委託明確選擇 裝備-1 品階 0[\s\S]*委託實際扣除 裝備-1 品階 0[\s\S]*交付委託格 5 紫鋼劍/u);
    } else {
      assert.doesNotMatch(log, /委託實際扣除|交付委託格 5/u);
    }
    assert.doesNotMatch(log, /失敗：/u);
  });
}

async function restoredCeiling(browser, value, expected) {
  await trial(browser, { name: 'checkpoint', ceiling: 'gold', extra: '&auto-resume-trial=sale-checkpoint' }, async page => {
    await wait(page, page.locator('#events'), /選擇 迴旋斬/u);
    await page.evaluate(value => {
      const settingsKey = 'tuohuang-farm-settings';
      const battleKey = 'tuohuang-battle-v1';
      const settings = JSON.parse(localStorage.getItem(settingsKey));
      const checkpoint = JSON.parse(sessionStorage.getItem(battleKey));
      settings.saleCeiling = 'blue';
      localStorage.setItem(settingsKey, JSON.stringify(settings));
      checkpoint.progress.config.saleCeiling = value;
      sessionStorage.setItem(battleKey, JSON.stringify(checkpoint));
    }, value);
    await page.reload();
    await wait(page, status(page), /0\/1 場 · /u);
    await page.getByRole('button', { name: '模擬結算', exact: true }).click();
    await wait(page, status(page), /已完成 1 場，累計賣出/u);
    const entries = await inventoryEntries(page);
    assert.deepEqual(entries.map(entry => entry.sold.map(item => item.uid)), [expected]);
  });
}

async function stopAndChange(browser) {
  await trial(browser, { name: 'f8', ceiling: 'gold' }, async page => {
    await wait(page, page.locator('#events'), /進入二次販售確認/u);
    await page.keyboard.press('F8');
    await wait(page, status(page), /已按 F8 停止/u);
    await config(page).click();
    await panel(page).getByLabel('出售品階上限').selectOption('blue');
    await config(page).click();
    assert.deepEqual(await inventoryEntries(page), []);
    await page.locator('.u2-scr-bulk').getByRole('button', { name: '取消', exact: true }).click();
    await page.locator('.u2-scr-shop').getByRole('button', { name: '關閉', exact: true }).click();
    await launch(page);
    await wait(page, status(page), /本場出售上限為藍色以下/u);
    const entries = await inventoryEntries(page);
    assert.deepEqual(entries.map(entry => entry.sold.map(item => item.uid)), [['裝備-0', '裝備-1']]);
    assert.equal((await events(page)).match(/進入二次販售確認/gu)?.length, 1);
  });
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined });
  const cases = {
    blue: () => sold(browser, { name: 'blue' }, [0, 1], ['0', '1'], 0, [2, 3, 4, 5, 6]),
    purple: () => sold(browser, { name: 'purple', ceiling: 'purple' }, [0, 1, 2], ['0', '1', '2'], 1, [3, 4, 5, 6]),
    gold: () => sold(browser, { name: 'rings', ceiling: 'gold' }, [0, 1, 2, 3], ['0', '1', '2', '3'], 1, [4, 5, 6, 7, 8]),
    reboot: () => sold(browser, { name: 'rings', ceiling: 'blue', reboot: true }, [0, 1], ['0', '1'], 0, [2, 3, 4, 5, 6, 7, 8]),
    commission: () => sold(browser, { name: 'rings', ceiling: 'gold', extra: '&commission=deliver' },
      [0, 1, 2, 3], ['0', '1', '2', '3'], 1, [4, 5, 6, 7, 8]),
    one: () => sold(browser, { name: 'all-blue', ceiling: 'gold' }, [0, 1], ['0', '1', '2', '3'], 0),
    out: () => sold(browser, { name: 'out', ceiling: 'gold' }, [0, 1, 2], ['0', '1', '2', '3'], 1, [3]),
    uid: () => blocked(browser, 'swap-uid', /二次確認前的裝備或篩選已變更/u, true),
    kept: () => blocked(browser, 'kept-out', /手動保留裝備/u),
    foreign: () => blocked(browser, 'foreign-arm', /已有外來二次確認/u),
    reorder: () => blocked(browser, 'reordered', /無法核對 Reboot 戒指上鎖後的完整背包/u),
    fake: () => blocked(browser, 'false-lock', /無法核對 Reboot 戒指上鎖後的完整背包/u),
    f8: () => stopAndChange(browser),
    reload: () => restored(browser),
    multi: () => multipleRounds(browser),
    empty: () => emptyToVillage(browser, 'empty'),
    'zero-hidden': () => emptyToVillage(browser, 'zero-hidden', { cancel: false }),
    'zero-disabled': () => emptyToVillage(browser, 'zero-disabled', { cancel: false, ceiling: 'blue' }),
    'empty-direct': () => emptyToVillage(browser, 'empty-direct'),
    'empty-multi': () => emptyToVillage(browser, 'empty-multi', { rounds: 2 }),
    'return-new': () => emptyToVillage(browser, 'zero-hidden', { rounds: 2, cancel: false, extra: '&result-ui=new' }),
    'return-fade': () => emptyToVillage(browser, 'zero-hidden', { rounds: 2, cancel: false, extra: '&result-ui=fade' }),
    'return-disabled-temporary': () => emptyToVillage(browser, 'zero-hidden', { cancel: false, extra: '&result-ui=disabled-temporary' }),
    'return-covered-temporary': () => emptyToVillage(browser, 'zero-hidden', { cancel: false, extra: '&result-ui=covered-temporary' }),
    'return-stop-waiting': () => stopWaitingForResult(browser),
    'return-no-ack': () => resultNotAcknowledged(browser),
    'return-confirm': () => resultBlocked(browser, 'confirm'),
    'return-confirm-temporary': () => resultBlocked(browser, 'confirm-temporary', {
      cleared: /結算額外確認已移除/u, reason: /另有遊戲對話開啟/u,
    }),
    'return-selling': () => resultBlocked(browser, 'sell-open'),
    'return-selling-temporary': () => resultBlocked(browser, 'sell-temporary', {
      cleared: /結算販售提示已移除/u, reason: /結算販售介面仍開啟/u,
    }),
    'return-party': () => resultBlocked(browser, 'party'),
    'return-map': () => resultBlocked(browser, 'wrong-map'),
    'return-duplicate': () => resultBlocked(browser, 'duplicate'),
    'return-covered': () => resultBlocked(browser, 'covered', { reason: /等待結算確認逾時/u }),
    'return-no-back-action': () => resultBlocked(browser, 'no-back-action'),
    expanded: () => expanded(browser, 'expanded'),
    'expanded-invalid': () => expanded(browser, 'expanded-invalid'),
    'commission-variants': () => commissionChoices(browser, 'variants'),
    'commission-gold': () => commissionChoices(browser, 'variants-gold'),
    'commission-change': () => commissionChoices(browser, 'variants-change', /委託格或裝備候選已變更/u),
    'commission-affixed': () => commissionChoices(browser, 'variants-affix', /最低品階裝備有詞條/u),
    'commission-extra': () => commissionChoices(browser, 'single-affix', /額外上交確認/u),
    'empty-loading': () => blocked(browser, 'empty-loading', /一鍵賣實售件數與預覽不符/u),
    'empty-retained': () => blocked(browser, 'empty-retained', /一鍵賣實售件數與預覽不符/u),
    'empty-covered': () => blocked(browser, 'empty-covered', /販售面板缺少可辨識且可操作的按鈕/u),
    'empty-village-covered': () => trial(browser, { name: 'empty-village-covered', ceiling: 'gold' }, async page => {
      await wait(page, status(page), /無法確認已返回獵人營地/u);
      assert.match(await events(page), /取消空清單[\s\S]*關閉摩根商店/u);
      assert.deepEqual(await inventoryEntries(page), []);
      assert.equal(await page.locator('#app .fixture-cover').count(), 1);
    }),
    unconfirmed: () => trial(browser, { name: 'unconfirmed', ceiling: 'gold' }, async page => {
      await wait(page, status(page), /無法確認背包格數/u);
      assert.equal((await inventoryEntries(page)).length, 1);
      assert.doesNotMatch(await events(page), /關閉摩根商店/u);
    }),
    'restore-gold': () => restoredCeiling(browser, 'gold', ['裝備-0', '裝備-1', '裝備-2', '裝備-3']),
    'restore-invalid': () => restoredCeiling(browser, ['gold'], ['裝備-0', '裝備-1']),
    'restore-old': () => restoredCeiling(browser, undefined, ['裝備-0', '裝備-1']),
  };
  try {
    const only = process.env.TUOHUANG_SALE_CASE?.split(',');
    for (const [name, verifyCase] of Object.entries(cases)) {
      if (only && !only.includes(name)) continue;
      await verifyCase();
      console.log(`Chromium 摩根販售 fixture 通過 ${name}`);
    }
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
