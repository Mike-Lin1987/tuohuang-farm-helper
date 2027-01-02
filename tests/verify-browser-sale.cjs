'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');
const { campMode } = require('../chrome-extension/commission.js');

const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const commissionSetting = page => panel(page).getByRole('checkbox', { name: '檢查拓荒委託' });
const events = page => page.locator('#events').textContent();
const count = (log, expression) => (log.match(expression) ?? []).length;
const ledger = (log, result = true) => [...log.matchAll(result ? /^結算販售帳本 (.+)$/gmu : /^販售帳本 (.+)$/gmu)]
  .map(([, json]) => JSON.parse(json));
const ids = items => items.map(item => item.uid);
const completed = /已完成 \d+ 場，累計賣出 \d+ 件裝備.*已返回獵人營地/u;
const waitingForReceipt = /送出本場 \d+ 件裝備。$/u;
const waitingForCamp = / · 返回獵人營地。$/u;
const waitingForShopClose = /關閉摩根商店，等待確認返回獵人營地。$/u;
const delayed = waiting => ({ waiting, stillWaitingMs: 10_000, nextMs: 3_000 });
const timeout = waiting => ({ waiting, stillWaitingMs: 55_000, nextMs: 6_000 });

async function wait(page, locator, expected, timeout = 22000) {
  try {
    await locator.filter({ hasText: expected }).waitFor({ timeout });
  } catch (error) {
    throw new Error(`未觀察到 ${expected}\n${await status(page).textContent()}\n${await events(page)}`, { cause: error });
  }
}

async function waitForSettlement(page, expected, advance) {
  if (advance) {
    await wait(page, status(page), advance.waiting);
    await page.clock.fastForward(advance.stillWaitingMs);
    assert.match(await status(page).textContent(), advance.waiting);
    await page.clock.fastForward(advance.nextMs);
  }
  await wait(page, status(page), expected);
}

async function launch(page) {
  const button = name => page.locator('#app').getByRole('button', { name, exact: true });
  await button('出發拓荒').click();
  await button('出發').click();
}

async function trial(browser, { name, ceiling = 'blue', reboot = false, rounds = 1, extra = '',
  oldPreference = false, commission = false, automatic = false, timed = false, advance, clock = false,
  map = '龍之谷', job = '暗影神偷' }, verify) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(({ oldPreference, map, job }) => {
      const key = 'tuohuang-farm-settings';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ autoResume: true,
        saleCeiling: oldPreference ? 'gold' : ['gold'], checkCommission: oldPreference, job, map }));
    }, { oldPreference, map, job });
    const page = await context.newPage();
    if (advance || clock) await page.clock.install();
    const exceptions = [];
    page.on('pageerror', error => exceptions.push(error.message));
    const startMap = reboot ? '冒險者修練場3' : map;
    await page.goto(`${fixture}?quick-rounds=1&sale-trial=${name}&start-map=${encodeURIComponent(startMap)}${extra}`);
    await panel(page).getByLabel('場次', { exact: true }).fill(String(rounds));
    if (timed) {
      await panel(page).getByLabel('執行方式').selectOption('time');
      const hours = panel(page).getByLabel('掛網時間（小時）');
      await hours.fill('0.25');
      await hours.press('Tab');
    }
    const settings = panel(page).getByText('職業、技能與關卡', { exact: true });
    await settings.click();
    const field = panel(page).getByLabel('出售品階上限');
    assert.equal(await field.inputValue(), oldPreference ? 'gold' : 'blue');
    assert.deepEqual(await field.locator('option').allTextContents(), ['藍色以下', '紫色以下', '金色以下']);
    if (reboot) await panel(page).getByLabel('刷圖模式').selectOption('reboot');
    await field.selectOption(ceiling);
    assert.equal(await panel(page).getByLabel('關卡').inputValue(), startMap);
    assert.equal(await commissionSetting(page).isChecked(), false);
    assert.match(await panel(page).locator('#farm-sale-help').textContent(), reboot ? /先鎖 R 戒.*摩根/u :
      ceiling === 'gold' ? /本場裝備.*未上鎖的金色 R 戒/u : /結算出售本場裝備/u);
    if (commission) {
      await commissionSetting(page).check();
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('tuohuang-farm-settings')).commissionMode), campMode);
      assert.match(await panel(page).locator('#farm-sale-help').textContent(), /回營交付委託後.*到摩根出售背包裝備/u);
    }
    await settings.click();
    if (automatic) await panel(page).getByRole('button', { name: '開始', exact: true }).click();
    else await launch(page);
    await verify(page);
    assert.deepEqual(exceptions, []);
  } finally {
    await context.close();
  }
}

async function directSale(browser, sample, expected, kept = [], arms = 0) {
  await trial(browser, sample, async page => {
    await waitForSettlement(page, completed, sample.advance);
    const log = await events(page);
    assert.deepEqual(ledger(log).map(entry => ids(entry.sold).sort()), [[...expected].sort()]);
    for (const uid of kept) assert.ok(ledger(log)[0].kept.some(item => item.uid === uid), uid);
    assert.equal(count(log, /^進入結算二次販售確認$/gmu), arms);
    assert.equal(count(log, /^送出結算販售$/gmu), 1);
    assert.match(log, /^開啟結算販售$[\s\S]*^結算販售帳本 [^\n]+$[\s\S]*^結束結算販售$[\s\S]*^回營地$/mu);
    if (sample.expectReady) assert.match(log, /^結算販售入口已就緒$[\s\S]*^開啟結算販售$/mu);
    assert.doesNotMatch(log, /走到摩根|檢查角色背包|失敗：/u);
  });
}

const delayedEntry = (browser, layout) => directSale(browser, {
  name: 'result-blue', extra: `&result-ui=${layout}`, expectReady: true,
}, ['裝備-7', '裝備-8']);

const zeroSample = (kind, options = {}) => ({ name: 'result-zero', map: '未來之門', job: '拳霸', ceiling: 'gold', ...options,
  extra: `&job=拳霸&start-difficulty=煉獄&result-defeat=1&auto-resume-trial=result-zero&zero-sale=${kind}${options.extra ?? ''}` });
const zeroInventory = page => page.evaluate(() => JSON.parse(sessionStorage.getItem('fixture-auto-resume:result-zero')));
const waitingForZeroClear = /零元預覽，等待確認取消勾選。$/u;

async function keptZeroResult(browser, kind) {
  const refill = kind === 'refill';
  const advance = kind === 'delayed-clear' ? delayed(waitingForZeroClear) : undefined;
  await trial(browser, zeroSample(kind, { advance }), async page => {
    await waitForSettlement(page, new RegExp(`${completed.source}|結算販售已停止`, 'u'), advance);
    assert.match(await status(page).textContent(), new RegExp(`已完成 1 場，累計賣出 ${Number(refill)} 件裝備.*已返回獵人營地`, 'u'));
    const log = await events(page);
    assert.match(log, /^出發 煉獄 未來之門$[\s\S]*^結算顯示：拓荒失敗 未來之門 拳霸$/mu);
    const tiers = refill ? ['0', '1'] : ['0'];
    assert.deepEqual([...log.matchAll(/^勾選結算品階 (\d)$/gmu)].map(match => match[1]), tiers);
    const [cleared] = [...log.matchAll(/^取消勾選結算品階 (\d) (\d+) 毫秒\n結束結算販售\n回營地$/gmu)];
    assert.ok(cleared && cleared[1] === tiers.at(-1) && Number(cleared[2]) >= 750, log);
    assert.equal(count(log, /^送出結算販售$/gmu), Number(refill));
    assert.deepEqual(ledger(log).map(entry => ids(entry.sold)), refill ? [['裝備-7']] : []);
    assert.doesNotMatch(log, /進入結算二次販售確認|走到摩根|失敗：/u);
    const session = await zeroInventory(page);
    assert.equal(session.fixturePhase, 'camp');
    assert.deepEqual(session.resultSold, refill ? ['裝備-7'] : []);
    assert.deepEqual(ids(session.pockets.slice(7)),
      kind === 'mixed' ? ['裝備-7', '裝備-8', '裝備-9'] : refill ? ['裝備-8'] : ['裝備-7']);
  });
}

async function blockedZeroResult(browser, kind, { end = /結算販售已停止/u, clears = 0, arms = 0, advance, interrupt } = {}) {
  await trial(browser, zeroSample(kind, { advance, clock: Boolean(interrupt) }), async page => {
    if (interrupt) {
      await wait(page, status(page), waitingForZeroClear);
      if (interrupt === 'f8') await page.keyboard.press('F8');
      else await page.locator('.ir2.selling .sn').click();
      await page.clock.fastForward(61000);
    }
    await waitForSettlement(page, end, advance);
    const log = await events(page);
    assert.match(log, /^勾選結算品階 \d$/mu);
    assert.equal(count(log, /^取消勾選結算品階 /gmu), clears);
    assert.equal(count(log, /^進入結算二次販售確認$/gmu), arms);
    assert.doesNotMatch(log, /送出結算販售|結算販售帳本|結束結算販售|回營地|結算再打一場|走到摩根|失敗：/u);
    const session = await zeroInventory(page);
    assert.equal(session.fixturePhase, 'result');
    assert.deepEqual(session.resultSold, []);
    assert.deepEqual(ids(session.pockets.slice(7)), ids(session.resultLoot));
  });
}

async function nextAfterZeroResult(browser, deadline) {
  await trial(browser, zeroSample('plain', { rounds: 2, timed: deadline, clock: true, extra: '&result-ui=native-again' }), async page => {
    await wait(page, status(page), /結算頁休息 10 秒/u);
    assert.equal(await page.locator('.ir2.selling, .ir2-cell.pk, .ir2 [data-act="sellgo"].arm').count(), 0);
    await page.clock.runFor(8700);
    assert.doesNotMatch(await events(page), /^結算再打一場 |^回營地$/mu);
    if (deadline) await page.evaluate(() => {
      const expired = Date.now() + 16 * 60_000;
      Date.now = () => expired;
    });
    await page.clock.runFor(4500);
    await wait(page, status(page), deadline ? /掛網時間已到。已完成 1 場，累計賣出 0 件/u : /已完成 2 場，累計賣出 0 件/u);
    const log = await events(page);
    const rounds = deadline ? 1 : 2;
    assert.equal(count(log, /^出發 煉獄 未來之門$/gmu), rounds);
    assert.equal(count(log, /^取消勾選結算品階 0 /gmu), rounds);
    assert.equal(count(log, /^結束結算販售$/gmu), rounds);
    assert.equal(count(log, /^回營地$/gmu), 1);
    const resumes = [...log.matchAll(/^結算再打一場 (\d+) 毫秒$/gmu)].map(match => Number(match[1]));
    assert.equal(resumes.length, rounds - 1);
    assert.ok(resumes.every(ms => ms >= 10000), log);
    assert.doesNotMatch(log, /送出結算販售|進入結算二次販售確認|結算販售帳本|走到摩根|失敗：/u);
    const session = await zeroInventory(page);
    assert.deepEqual(ids(session.pockets.filter(item => item.saleValue === 0)), deadline ? ['裝備-7'] : ['裝備-7', '裝備-8']);
  });
}

async function safeStop(browser, name, message, { submissions = 0, sales = 0, opens, arms, advance, ...rest } = {}) {
  await trial(browser, { name, advance, ...rest }, async page => {
    await waitForSettlement(page, message, advance);
    const log = await events(page);
    assert.equal(count(log, /^送出結算販售$/gmu), submissions);
    assert.equal(ledger(log).length, sales);
    if (opens !== undefined) assert.equal(count(log, /^開啟結算販售$/gmu), opens);
    if (arms !== undefined) assert.equal(count(log, /^進入結算二次販售確認$/gmu), arms);
    assert.doesNotMatch(log, /^回營地$|^走到摩根$|^失敗：/mu);
  });
}

const untieredTrial = layout => ({ name: 'result-untiered', ceiling: 'gold', map: '水世界', extra: `&result-ui=untiered-${layout}` });

function untieredStop(browser, layout, reason, checks) {
  const { name, ...sample } = untieredTrial(layout);
  return safeStop(browser, name, reason, { ...sample, ...checks });
}

async function emptyDirect(browser, name, extra = '', advance) {
  await trial(browser, { name, extra, advance }, async page => {
    await waitForSettlement(page, completed, advance);
    const log = await events(page);
    assert.equal(count(log, /^開啟結算販售$/gmu), 0);
    assert.equal(count(log, /^回營地$/gmu), 1);
    if (extra.includes('result-return-delay-ms')) assert.equal(count(log, /^等待遊戲回營回應$/gmu), 1);
    assert.equal(await page.locator('.u2-scr-result').count(), 0);
    assert.doesNotMatch(log, /送出結算販售|走到摩根|失敗：/u);
  });
}

async function resultReturnBlocked(browser, layout, { clear, reason = /需手動返回營地/u, advance } = {}) {
  await trial(browser, { name: 'result-blue', extra: `&result-ui=${layout}`, advance }, async page => {
    await waitForSettlement(page, reason, advance);
    if (clear) await wait(page, page.locator('#events'), clear);
    assert.equal(await page.locator('.u2-scr-result').count(), 1);
    const log = await events(page);
    assert.doesNotMatch(log, /^回營地$|^開啟結算販售$|^走到摩根$|^失敗：/mu);
    assert.equal(count(log, /^遊戲未回應回營點擊$/gmu), layout === 'no-ack' ? 1 : 0);
  });
}

async function returnedFromIgnoredClick(browser) {
  const advance = timeout(waitingForCamp);
  await trial(browser, { name: 'zero-hidden', extra: '&result-ui=no-ack', advance }, async page => {
    await waitForSettlement(page, /結算後未確認返回獵人營地/u, advance);
    const log = await events(page);
    assert.equal(count(log, /^遊戲未回應回營點擊$/gmu), 1);
    assert.doesNotMatch(log, /^回營地$|^開啟結算販售$|^走到摩根$/mu);
  });
}

async function interruptedResult(browser, kind) {
  await trial(browser, { name: kind === 'reload' ? 'result-reload' : 'result-gold',
    extra: '&auto-resume-trial=reload', ceiling: kind === 'f8' ? 'gold' : 'blue' }, async page => {
    const logView = page.locator('#events');
    if (kind === 'manual') {
      await wait(page, logView, /開啟結算販售/u);
      await page.locator('.ir2.selling button[data-tq="0"]').click();
      await wait(page, status(page), /偵測到手動操作結算/u);
    } else if (kind === 'f8') {
      await page.waitForFunction(() =>
        document.querySelector('.ir2.selling .sell [data-act="sellgo"].arm')?.textContent === '再按一次確定', null, { timeout: 9000 });
      await page.keyboard.press('F8');
      await wait(page, status(page), /已按 F8 停止/u);
    } else {
      await wait(page, logView, /結算販售帳本/u);
      assert.equal(await page.locator('.ir2.selling').count(), 1);
      await page.reload();
      await wait(page, status(page), /請核對本場販售結果/u);
    }
    await page.waitForTimeout(1200);
    const log = await events(page);
    if (kind === 'f8') assert.equal(count(log, /^進入結算二次販售確認$/gmu), 1);
    assert.equal(ledger(log).length, kind === 'reload' ? 1 : 0);
    assert.equal(count(log, /^送出結算販售$/gmu), kind === 'reload' ? 1 : 0);
    assert.doesNotMatch(log, /^回營地$|^走到摩根$|^失敗：/mu);
  });
}

async function stopWaitingForResult(browser) {
  await trial(browser, { name: 'result-blue', extra: '&result-ui=covered' }, async page => {
    await wait(page, status(page), /等待結算/u);
    await page.keyboard.press('F8');
    await wait(page, status(page), /已按 F8 停止/u);
    await page.locator('.fixture-cover').evaluate(cover => cover.remove());
    await page.waitForTimeout(900);
    assert.doesNotMatch(await events(page), /^回營地$|^開啟結算販售$|^走到摩根$|^失敗：/mu);
  });
}

async function ringSale(browser, { name = 'rings', ceiling = 'blue', sold, rings, blocked, extra = '', advance }) {
  await trial(browser, { name, ceiling, reboot: true, extra, advance }, async page => {
    await waitForSettlement(page, blocked ?? completed, advance);
    const log = await events(page);
    assert.doesNotMatch(log, /開啟結算販售|送出結算販售|誤按解鎖|試圖出售已上鎖裝備|販售範圍錯誤/u);
    if (blocked) {
      assert.deepEqual(ledger(log, false), []);
      return;
    }
    const [entry] = ledger(log, false);
    assert.deepEqual(ids(entry.sold), sold);
    if (name === 'expanded') assert.ok(entry.sold.some(item => item.index === '257'));
    assert.deepEqual(entry.kept.filter(item => item.name === 'Reboot戰士之戒').map(item => [item.index, item.locked]), rings);
    assert.match(log, /回營地[\s\S]*檢查角色背包[\s\S]*確認上鎖[\s\S]*確認上鎖[\s\S]*走到摩根[\s\S]*關閉摩根商店/u);
    assert.equal(count(log, /^關閉摩根商店$/gmu), 1);
    if (extra.includes('merchant-retry')) assert.match(log, /第一次與摩根交談未開啟店面[\s\S]*摩根第 2 次收到有效交談/u);
  });
}

async function merchantTrial(browser, name, options) {
  await trial(browser, { name, ceiling: options.ceiling ?? 'gold', reboot: true, advance: options.advance }, async page => {
    await waitForSettlement(page, options.message ?? completed, options.advance);
    const log = await events(page);
    assert.doesNotMatch(log, /開啟結算販售|試圖出售已上鎖裝備|販售範圍錯誤|誤按解鎖/u);
    assert.deepEqual(ledger(log, false).map(entry => ids(entry.sold)), options.sold ? [options.sold] : []);
    assert.equal(count(log, /^進入二次販售確認$/gmu), options.arms ?? 0);
    if (options.cancel) assert.match(log, /取消空清單/u);
    if (options.closed) assert.match(log, /關閉摩根商店/u);
    if (options.message && !options.closed) assert.doesNotMatch(log, /關閉摩根商店/u);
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
      checkpoint.progress.config.saleCeiling = value;
      checkpoint.progress.config.checkCommission = true;
      localStorage.setItem(settingsKey, JSON.stringify(settings));
      sessionStorage.setItem(battleKey, JSON.stringify(checkpoint));
    }, value);
    await page.reload();
    await wait(page, status(page), /^0\/1 場 · (?:接續本場|在接續位置)/u);
    await page.getByRole('button', { name: '模擬結算', exact: true }).click();
    await wait(page, status(page), completed);
    assert.deepEqual(ledger(await events(page)).map(entry => ids(entry.sold)), [expected]);
  });
}

async function rest(browser, kind) {
  const reboot = kind === 'reboot';
  await trial(browser, { name: reboot ? 'multi' : 'result-gold', rounds: 2, reboot,
    timed: kind === 'deadline', automatic: true,
    extra: `&rest-trial=1${reboot ? '&result-ui=native-again' : ''}` }, async page => {
    await wait(page, status(page), /休息 10 秒後出發/u);
    assert.equal(count(await events(page), /^出發 /gmu), 1);
    if (kind === 'f8' || kind === 'stop') {
      if (kind === 'f8') await page.keyboard.press('F8');
      else await panel(page).getByRole('button', { name: '停止 F8', exact: true }).click();
      await wait(page, status(page), kind === 'f8' ? /已按 F8 停止/u : /已手動停止/u);
      await page.waitForTimeout(10500);
    } else if (kind === 'deadline') {
      await page.evaluate(() => {
        const expired = Date.now() + 16 * 60_000;
        Date.now = () => expired;
      });
      await wait(page, status(page), /掛網時間已到。已完成 1 場/u);
    } else if (kind === 'changed') {
      await page.locator('#app').getByRole('button', { name: '出發拓荒', exact: true }).evaluate(button => {
        button.replaceWith(button.cloneNode(true));
      });
      await wait(page, status(page), /休息期間的營地畫面已變更/u);
    } else {
      await wait(page, status(page), /已完成 2 場.*已返回獵人營地/u, 40000);
      const log = await events(page);
      const elapsed = [...log.matchAll(/^回營至開啟出發 (\d+) 毫秒$/gmu)].map(([, ms]) => Number(ms));
      assert.equal(elapsed.length, 1);
      assert.ok(elapsed[0] >= 10000, log);
      assert.equal(count(log, /^出發 /gmu), 2);
      assert.equal(ledger(log, !reboot).length, 2);
      if (reboot) assert.doesNotMatch(log, /開啟結算販售|結算再打一場/u);
      else assert.doesNotMatch(log, /走到摩根/u);
      return;
    }
    const log = await events(page);
    assert.equal(count(log, /^出發 /gmu), 1);
    assert.doesNotMatch(log, /^回營至開啟出發 /mu);
  });
}

async function resultAgain(browser, kind) {
  const name = kind === 'empty' ? 'result-lost-only' : 'result-gold';
  await trial(browser, { name, ceiling: 'gold', rounds: 2, automatic: true, timed: kind === 'deadline', clock: true,
    extra: `&result-ui=native-again&again-trial=${kind}&rest-trial=1` }, async page => {
    const again = page.locator('.ir2 > .ft > .gos > button[data-act="again"]');
    if (kind === 'missing' || kind === 'disabled') {
      await wait(page, status(page), /休息 10 秒後出發/u);
      await page.clock.runFor(14000);
      await wait(page, status(page), /已完成 2 場.*已返回獵人營地/u);
      assert.match(await events(page), /^回營至開啟出發 \d+ 毫秒$/mu);
      assert.doesNotMatch(await events(page), /結算再打一場/u);
      return;
    }
    await wait(page, status(page), /結算頁休息 10 秒/u);
    assert.ok(await again.isVisible());
    await page.clock.runFor(8800);
    assert.doesNotMatch(await events(page), /^結算再打一場 |^回營地$/mu);
    if (kind === 'f8') await page.keyboard.press('F8');
    if (kind === 'deadline') await page.evaluate(() => {
      const expires = Date.now() + 16 * 60_000;
      Date.now = () => expires;
    });
    if (kind === 'changed') await page.locator('.ir2 .snote').evaluate(receipt => { receipt.hidden = true; });
    if (kind === 'replaced') await again.evaluate(button => { button.replaceWith(button.cloneNode(true)); });
    const stopMessage = { f8: /已按 F8 停止/u, deadline: /掛網時間已到。已完成 1 場/u,
      changed: /回執已變更/u, replaced: /續場控制項已變更/u }[kind];
    if (stopMessage) {
      await page.clock.runFor(2500);
      await wait(page, status(page), stopMessage);
      const log = await events(page);
      assert.equal(count(log, /^出發 /gmu), 1);
      assert.equal(count(log, /^回營地$/gmu), kind === 'deadline' ? 1 : 0);
      assert.doesNotMatch(log, /結算再打一場/u);
      return;
    }
    if (kind === 'stop-launch') {
      await page.clock.runFor(1600);
      await wait(page, status(page), /已按再打一場/u);
      await page.keyboard.press('F8');
      await page.clock.runFor(5500);
      const log = await events(page);
      assert.equal(count(log, /^結算再打一場 /gmu), 1);
      assert.equal(count(log, /^出發 /gmu), 2);
      assert.equal(count(log, /^選擇 迴旋斬$/gmu), 1);
      assert.doesNotMatch(log, /^回營地$|^回營至開啟出發 /mu);
      return;
    }
    await page.clock.runFor(4500);
    if (kind === 'no-ack' || kind === 'no-launch' || kind === 'wrong-job') {
      if (kind !== 'wrong-job') await page.clock.fastForward(61000);
      await wait(page, status(page), kind === 'wrong-job' ? /新一場的職業已變更/u : /未確認進入新一場/u);
      const log = await events(page);
      assert.equal(count(log, /^結算再打一場 /gmu), 1);
      assert.equal(count(log, /^出發 /gmu), 1);
      assert.equal(count(log, /^送出結算販售$/gmu), 1);
      assert.doesNotMatch(log, /^回營地$|^回營至開啟出發 /mu);
      return;
    }
    const sold = name === 'result-lost-only' ? 0 : 8;
    await wait(page, status(page), new RegExp(`已完成 2 場，累計賣出 ${sold} 件裝備.*已返回獵人營地`, 'u'));
    const log = await events(page);
    assert.equal(count(log, /^結算再打一場 /gmu), 1);
    assert.equal(count(log, /^出發 /gmu), 2);
    assert.equal(count(log, /^回營地$/gmu), 1);
    assert.equal(count(log, /^選擇 迴旋斬$/gmu), 2);
    assert.equal(ledger(log).length, sold ? 2 : 0);
    if (sold) assert.ok(Number(log.match(/^結算再打一場 (\d+) 毫秒$/mu)?.[1]) >= 10000, log);
    assert.match(log, /結算再打一場 [^\n]+\n遊戲從營地自動開場\n出發 /u);
    assert.doesNotMatch(log, /回營至開啟出發|走到摩根|失敗：/u);
  });
}

async function commissionedSale(browser, { reboot = false, ceiling = 'gold', mission = 'deliver', rounds = 1 } = {}) {
  await trial(browser, { name: 'rings', reboot, ceiling, commission: true, rounds, automatic: true, clock: true,
    extra: `&result-ui=native-again&rest-trial=1&commission=${mission}` }, async page => {
    if (rounds > 1) {
      await wait(page, status(page), /休息 10 秒後出發/u, 32000);
      await page.clock.runFor(8500);
      assert.equal(count(await events(page), /^出發 /gmu), 1);
      await page.clock.runFor(13000);
    }
    await wait(page, status(page), new RegExp(`已完成 ${rounds} 場.*已返回獵人營地`, 'u'), 32000);
    const log = await events(page);
    assert.equal(count(log, /^回營地$/gmu), rounds);
    assert.equal(count(log, /^開啟拓荒委託$/gmu), rounds);
    assert.equal(count(log, /^關閉拓荒委託$/gmu), rounds);
    assert.equal(count(log, /^關閉摩根商店$/gmu), rounds);
    assert.equal(count(log, /^出發 /gmu), rounds);
    assert.match(log, /回營地[\s\S]*開啟拓荒委託[\s\S]*關閉拓荒委託[\s\S]*檢查角色背包[\s\S]*確認上鎖[\s\S]*走到摩根/u);
    if (mission === 'empty') assert.doesNotMatch(log, /交付委託格/u);
    else assert.match(log, /開啟拓荒委託[\s\S]*交付委託格[\s\S]*關閉拓荒委託/u);
    assert.doesNotMatch(log, /開啟結算販售|結算再打一場|失敗：/u);
    const [sale] = ledger(log, false);
    assert.deepEqual(ids(sale.sold), ['裝備-0', '裝備-1', '裝備-2', '裝備-3'].slice(0, { blue: 2, purple: 3, gold: 4 }[ceiling]));
    assert.deepEqual(sale.kept.filter(item => item.name === 'Reboot戰士之戒').map(item => item.locked), [true, true]);
    if (['empty-then-ready', 'empty-then-ready-late', 'full-then-ready'].includes(mission)) {
      assert.match(log, /委託快取補齊[\s\S]*交付委託格 5[\s\S]*交付委託格 6[\s\S]*販售帳本/u);
      assert.equal(count(log, /^交付委託格 /gmu), 2);
      if (mission === 'full-then-ready') assert.match(log, /委託快取顯示九格已完成[\s\S]*委託快取補齊/u);
    }
    if (mission === 'split-then-ready') {
      assert.match(log, /交付委託格 5[\s\S]*委託快取補齊[\s\S]*交付委託格 6[\s\S]*關閉拓荒委託[\s\S]*販售帳本/u);
      assert.equal(count(log, /^交付委託格 /gmu), 2);
    }
    if (mission === 'purple') assert.match(log, /^交付委託格 5 月靈戟$/mu);
    if (rounds > 1) {
      const rests = [...log.matchAll(/^回營至開啟出發 (\d+) 毫秒$/gmu)];
      assert.equal(rests.length, 1);
      assert.ok(Number(rests[0][1]) >= 10000, log);
      assert.match(log, /^交付委託格 7 次場委託綠裝$/mu);
    }
    assert.equal(await page.evaluate(() => sessionStorage.getItem('tuohuang-commission-review-v062')), null);
  });
}

async function commissionChoices(browser, mode, blocked, expected) {
  await trial(browser, { name: 'zero-commission', commission: true, extra: `&result-ui=new&commission=${mode}` }, async page => {
    await wait(page, status(page), blocked || completed);
    const log = await events(page);
    assert.doesNotMatch(log, /失敗：|開啟結算販售|結算再打一場/u);
    if (blocked) assert.doesNotMatch(log, /關閉拓荒委託|交付委託格|走到摩根|販售帳本/u);
    else assert.match(log, /關閉拓荒委託[\s\S]*走到摩根/u);
    if (expected) assert.match(log, expected);
  });
}

async function commissionLoading(browser, mode) {
  await trial(browser, { name: 'zero-commission', commission: true, extra: `&commission=${mode}` }, async page => {
    const succeeds = mode !== 'loading-unverified';
    await wait(page, status(page), succeeds ? completed : /後無法確認蓋章/u);
    const log = await events(page);
    const loaded = mode === 'loading-no-redraw' ? '委託載入完成並沿用九格' :
      mode === 'loading-linked-only' ? '委託只新增連線並沿用九格' : '委託同板換新九格';
    assert.match(log, new RegExp(`${loaded}[\\s\\S]*開始核對委託格`, 'u'));
    assert.equal(count(log, /^開始核對委託格 /gmu), 1);
    assert.equal(count(log, /^交付委託格 /gmu), succeeds ? 1 : 0);
    assert.equal(count(log, /送出但未蓋章/gu), mode === 'loading-unverified' ? 1 : 0);
    if (succeeds) assert.match(log, /開始核對委託格[\s\S]*交付委託格[\s\S]*走到摩根/u);
    else assert.doesNotMatch(log, /走到摩根|販售帳本/u);
    assert.doesNotMatch(log, /委託載入中未接受首點|結算販售|失敗：/u);
  });
}

async function deferredCommission(browser, mode) {
  const acknowledged = mode === 'loading-delayed-ack';
  await trial(browser, { name: 'zero-commission', commission: true, extra: `&commission=${mode}` }, async page => {
    await wait(page, status(page), acknowledged ? completed : /未出現「再點一次」確認/u);
    const log = await events(page);
    assert.equal(count(log, /^收到委託首點，畫面尚未確認$/gmu), 1);
    assert.match(log, /收到委託首點，畫面尚未確認[\s\S]*委託首點後重繪同一組九格/u);
    assert.doesNotMatch(log, /失敗：|結算販售|結算再打一場/u);
    if (acknowledged) {
      assert.match(log, /委託首點後重繪同一組九格[\s\S]*委託確認已顯示再點一次[\s\S]*交付委託格 1[\s\S]*走到摩根/u);
      assert.equal(count(log, /^交付委託格 1 /gmu), 1);
    } else {
      assert.doesNotMatch(log, /委託確認已顯示|交付委託格|走到摩根|販售帳本/u);
      assert.equal(await page.locator('.u2-scr-bingo').count(), 1);
    }
  });
}

async function interruptedCommission(browser, mode) {
  await trial(browser, { name: 'result-blue', commission: true, extra: '&commission=failed&auto-resume-trial=opening',
    automatic: true }, async page => {
    await wait(page, page.locator('#events'), /委託格 5 送出但未蓋章/u);
    if (mode === 'f8') {
      await page.keyboard.press('F8');
      await wait(page, status(page), /已按 F8 停止/u);
    } else if (mode === 'off') {
      await page.evaluate(() => {
        const key = 'tuohuang-farm-settings';
        const saved = JSON.parse(localStorage.getItem(key));
        localStorage.setItem(key, JSON.stringify({ ...saved, commissionMode: 'off' }));
      });
      await wait(page, status(page), /拓荒委託設定已停用，刷圖已停止/u);
    } else if (mode === 'hidden') {
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await wait(page, status(page), /遊戲頁面暫停，刷圖流程已停止/u);
    } else if (mode === 'navigate') {
      await page.evaluate(() => history.replaceState(null, '', '#changed-view'));
      await wait(page, status(page), /已離開原遊戲頁面，已停止委託及販售/u);
    }
    await page.reload();
    await wait(page, status(page), /請核對拓荒委託及背包/u);
    await page.waitForTimeout(900);
    const log = await events(page);
    assert.equal(count(log, /^開啟拓荒委託$/gmu), 1);
    assert.equal(count(log, /送出但未蓋章/gu), 1);
    assert.doesNotMatch(log, /交付委託格|走到摩根|販售帳本|結算再打一場/u);
    if (mode === 'f8') {
      const start = panel(page).getByRole('button', { name: '開始', exact: true });
      await start.click();
      assert.equal(await page.evaluate(() => sessionStorage.getItem('tuohuang-commission-review-v062')), null);
      await wait(page, page.locator('#events'), /出發 [^\n]+[\s\S]*出發 /u);
    }
  });
}

async function resumedCommission(browser, mode) {
  const on = mode === 'persisted' || mode === 'manual-off';
  await trial(browser, { name: 'checkpoint', commission: on, extra: '&auto-resume-trial=sale-checkpoint&commission=deliver' }, async page => {
    await wait(page, page.locator('#events'), /選擇 迴旋斬/u);
    if (mode === 'manual-off') {
      await page.keyboard.press('F8');
      await wait(page, status(page), /已按 F8 停止/u);
      await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
      await commissionSetting(page).uncheck();
    } else if (mode !== 'persisted') {
      await page.evaluate(({ mode, campMode }) => {
        const preferenceKey = 'tuohuang-farm-settings';
        const progressKey = 'tuohuang-battle-v1';
        const preferences = JSON.parse(localStorage.getItem(preferenceKey));
        const checkpoint = JSON.parse(sessionStorage.getItem(progressKey));
        preferences.commissionMode = campMode;
        preferences.checkCommission = true;
        checkpoint.progress.config.checkCommission = true;
        if (mode === 'legacy') delete checkpoint.progress.config.commissionMode;
        localStorage.setItem(preferenceKey, JSON.stringify(preferences));
        sessionStorage.setItem(progressKey, JSON.stringify(checkpoint));
      }, { mode, campMode });
    }
    await page.reload();
    if (mode === 'manual-off') await panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
    await wait(page, status(page), /0\/1 場/u);
    await page.getByRole('button', { name: '模擬結算', exact: true }).click();
    await wait(page, status(page), completed);
    const log = await events(page);
    if (mode === 'persisted') {
      assert.equal(count(log, /^交付委託格 /gmu), 2);
      assert.doesNotMatch(log, /^開啟結算販售$/mu);
    } else {
      assert.doesNotMatch(log, /^開啟拓荒委託$|^交付委託格 |^走到摩根$/mu);
      assert.match(log, /^開啟結算販售$/mu);
    }
  });
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined });
  const cases = {
    'result-zero': () => keptZeroResult(browser, 'plain'),
    'result-zero-mixed': () => keptZeroResult(browser, 'mixed'),
    'result-zero-refill': () => keptZeroResult(browser, 'refill'),
    'result-zero-delayed-clear': () => keptZeroResult(browser, 'delayed-clear'),
    'result-zero-no-clear': () => blockedZeroResult(browser, 'no-clear-ack', {
      end: /等待取消勾選確認逾時/u, clears: 1, advance: timeout(waitingForZeroClear),
    }),
    'result-zero-clear-changed': () => blockedZeroResult(browser, 'change-during-clear', { clears: 1 }),
    'result-zero-clear-contradiction': () => blockedZeroResult(browser, 'clear-contradiction', { clears: 1 }),
    'result-zero-f8': () => blockedZeroResult(browser, 'no-clear-ack', { end: /已按 F8 停止/u, clears: 1, interrupt: 'f8' }),
    'result-zero-manual': () => blockedZeroResult(browser, 'no-clear-ack', {
      end: /已偵測到手動操作結算/u, clears: 1, interrupt: 'manual',
    }),
    'result-zero-price-changed': async () => {
      await blockedZeroResult(browser, 'zero-then-positive');
      await blockedZeroResult(browser, 'positive-then-zero');
      await blockedZeroResult(browser, 'armed-zero', { arms: 1 });
    },
    'result-zero-invalid-price': async () => {
      for (const kind of ['leading-zero', 'formatted-zero', 'invalid-price', 'missing-price', 'duplicate-price', 'extra-characters']) {
        await blockedZeroResult(browser, kind);
      }
    },
    'result-zero-covered': () => blockedZeroResult(browser, 'covered'),
    'result-zero-again': () => nextAfterZeroResult(browser, false),
    'result-zero-deadline': () => nextAfterZeroResult(browser, true),
    'result-blue': () => directSale(browser, { name: 'result-blue' }, ['裝備-7', '裝備-8'],
      ['裝備-0', '裝備-1', '裝備-2', '裝備-3', '裝備-4', '裝備-5', '裝備-6', '裝備-9', '裝備-10']),
    'result-purple': () => directSale(browser, { name: 'result-purple', ceiling: 'purple' }, ['裝備-7', '裝備-8', '裝備-9'],
      ['裝備-10', '裝備-11', '裝備-12'], 1),
    'result-gold': () => directSale(browser, { name: 'result-gold', ceiling: 'gold', oldPreference: true, extra: '&old-pref=1' },
      ['裝備-7', '裝備-8', '裝備-9', '裝備-10'], ['裝備-3', '裝備-11', '裝備-12'], 1),
    'result-large': () => directSale(browser, { name: 'result-large' }, Array.from({ length: 142 }, (_, i) => `裝備-${i + 7}`),
      ['裝備-149', '裝備-150', '裝備-151', '裝備-152']),
    'result-untiered': () => trial(browser, { name: 'result-untiered', ceiling: 'gold', map: '水世界', rounds: 2,
      automatic: true, extra: '&rest-trial=1' }, async page => {
      await wait(page, status(page), /休息 10 秒後出發/u, 12000);
      assert.equal(count(await events(page), /^出發 /gmu), 1);
      await wait(page, status(page), /已完成 2 場，累計賣出 276 件裝備.*已返回獵人營地/u, 40000);
      const log = await events(page);
      const sales = ledger(log);
      assert.equal(sales.length, 2);
      for (const { sold } of sales) {
        assert.equal(sold.length, 138);
        assert.deepEqual(['0', '1', '2', '3', '4'].map(tier => sold.filter(item => item.tier === tier).length), [50, 42, 33, 13, 0]);
        assert.ok(sold.every(item => !item.untiered));
      }
      assert.deepEqual(sales.map(({ kept }) => kept.filter(item => item.untiered).length), [10, 20]);
      const waits = [...log.matchAll(/^回營至開啟出發 (\d+) 毫秒$/gmu)].map(([, ms]) => Number(ms));
      assert.equal(waits.length, 1);
      assert.ok(waits[0] >= 10000, log);
      assert.equal(count(log, /^出發 /gmu), 2);
      assert.equal(count(log, /^進入結算二次販售確認$/gmu), 2);
      assert.equal(count(log, /^送出結算販售$/gmu), 2);
      assert.equal(count(log, /^回營地$/gmu), 2);
      assert.doesNotMatch(log, /走到摩根|失敗：/u);
    }),
    'result-untiered-delayed': () => directSale(browser, untieredTrial('delayed'), ['裝備-7', '裝備-8'], ['裝備-9', '裝備-10'], 1),
    'result-untiered-unsafe': async () => {
      await untieredStop(browser, 'available', /無品階物品未標為不可售/u, { opens: 1, arms: 0 });
      for (const layout of ['selected', 'sold']) {
        await untieredStop(browser, layout, /無品階物品已選取或已售出/u, { opens: 1, arms: 0 });
      }
    },
    'result-untiered-changed': async () => {
      await untieredStop(browser, 'image-replaced', /結算裝備或控制項已變更/u, { opens: 1, arms: 1 });
      await untieredStop(browser, 'unavailable-changed', /無品階物品未標為不可售/u, { opens: 1, arms: 1 });
    },
    'result-untiered-invalid': async () => {
      const checks = { opens: 0, advance: timeout(/等待核對結算右側的裝備。$/u) };
      for (const layout of ['empty-cell', 'missing-src', 'missing-tier', 'missing-tier-flag', 'unknown-tier', 'missing-index', 'count-mismatch']) {
        await untieredStop(browser, layout, /需手動返回營地。等待結算確認逾時（無法核對結算右側的裝備）。$/u, checks);
      }
    },
    'result-untiered-no-entry': () => untieredStop(browser, 'no-entry', /等待結算確認逾時（結算販售入口未載入）。$/u, {
      opens: 0, advance: timeout(/等待結算販售入口載入。$/u),
    }),
    'result-refill': () => trial(browser, { name: 'result-refill' }, async page => {
      await wait(page, status(page), /已完成 1 場，累計賣出 3 件/u);
      const log = await events(page);
      assert.deepEqual(ledger(log).map(entry => ids(entry.sold)), [['裝備-7', '裝備-8'], ['裝備-9']]);
      assert.equal(count(log, /^送出結算販售$/gmu), 2);
      assert.doesNotMatch(log, /走到摩根|失敗：/u);
    }),
    'result-empty': () => emptyDirect(browser, 'zero-hidden'),
    'result-none': () => emptyDirect(browser, 'result-none', '', timeout(/等待結算販售入口載入。$/u)),
    'result-lost-only': () => emptyDirect(browser, 'result-lost-only'),
    'result-late-toggle': () => delayedEntry(browser, 'late-toggle'),
    'result-late-controls': () => delayedEntry(browser, 'late-controls'),
    'result-slow-controls': () => directSale(browser, {
      name: 'result-blue', extra: '&result-ui=late-controls&result-controls-delay-ms=12000',
      expectReady: true, advance: delayed(/等待結算販售入口載入。$/u),
    }, ['裝備-7', '裝備-8']),
    'result-toggle-disabled': () => delayedEntry(browser, 'toggle-disabled'),
    'result-toggle-covered': () => delayedEntry(browser, 'toggle-covered'),
    'result-partial-controls': async () => {
      const options = { reason: /等待結算確認逾時/u,
        advance: timeout(/等待(?:核對結算右側的裝備|結算販售入口載入)。$/u) };
      await resultReturnBlocked(browser, 'partial-controls', options);
      await resultReturnBlocked(browser, 'missing-toggle', options);
    },
    'result-incomplete-controls': () => resultReturnBlocked(browser, 'incomplete-controls', {
      reason: /等待結算確認逾時/u, advance: timeout(/等待核對結算右側的裝備。$/u),
    }),
    'result-empty-by-ceiling': () => trial(browser, { name: 'result-high-only' }, async page => {
      await wait(page, status(page), completed);
      const log = await events(page);
      assert.match(log, /開啟結算販售[\s\S]*結束結算販售[\s\S]*回營地/u);
      assert.doesNotMatch(log, /送出結算販售|走到摩根|失敗：/u);
    }),
    'result-delay': () => directSale(browser, { name: 'result-delay' }, ['裝備-7', '裝備-8']),
    'result-slow-receipt': () => directSale(browser, {
      name: 'result-delay', extra: '&result-receipt-delay-ms=12000', advance: delayed(waitingForReceipt),
    }, ['裝備-7', '裝備-8']),
    'result-swap': () => safeStop(browser, 'result-swap', /結算裝備或控制項已變更/u, { ceiling: 'gold' }),
    'result-amount': () => safeStop(browser, 'result-amount', /二次確認的金額已變更/u, { ceiling: 'gold' }),
    'result-partial': () => safeStop(browser, 'result-partial', /未能核對完整成交/u, {
      submissions: 1, sales: 1, advance: timeout(waitingForReceipt),
    }),
    'result-stale': () => safeStop(browser, 'result-stale', /未能核對完整成交/u, {
      submissions: 1, sales: 1, advance: timeout(waitingForReceipt),
    }),
    'result-warehouse-only': () => safeStop(browser, 'result-warehouse-only', /未能核對完整成交/u, {
      submissions: 1, advance: timeout(waitingForReceipt),
    }),
    'result-f8': () => interruptedResult(browser, 'f8'),
    'result-manual': () => interruptedResult(browser, 'manual'),
    'result-reload': () => interruptedResult(browser, 'reload'),
    'return-legacy': () => emptyDirect(browser, 'zero-hidden', '&result-ui=legacy'),
    'return-new': () => emptyDirect(browser, 'zero-hidden', '&result-ui=new'),
    'return-fade': () => emptyDirect(browser, 'zero-hidden', '&result-ui=fade'),
    'return-disabled-temporary': () => emptyDirect(browser, 'zero-hidden', '&result-ui=disabled-temporary'),
    'return-covered-temporary': () => emptyDirect(browser, 'zero-hidden', '&result-ui=covered-temporary'),
    'return-slow': () => emptyDirect(browser, 'zero-hidden', '&result-return-delay-ms=12000', delayed(waitingForCamp)),
    'return-stop-waiting': () => stopWaitingForResult(browser),
    'return-no-ack': () => returnedFromIgnoredClick(browser),
    'return-confirm': () => resultReturnBlocked(browser, 'confirm'),
    'return-confirm-temporary': () => resultReturnBlocked(browser, 'confirm-temporary', {
      clear: /結算額外確認已移除/u, reason: /另有遊戲對話開啟/u,
    }),
    'return-selling': () => resultReturnBlocked(browser, 'sell-open'),
    'return-selling-temporary': () => resultReturnBlocked(browser, 'sell-temporary', {
      clear: /結算販售提示已移除/u, reason: /結算販售介面仍開啟/u,
    }),
    'return-party': () => resultReturnBlocked(browser, 'party'),
    'return-map': () => resultReturnBlocked(browser, 'wrong-map'),
    'return-duplicate': () => resultReturnBlocked(browser, 'duplicate'),
    'return-covered': () => resultReturnBlocked(browser, 'covered', {
      reason: /等待結算確認逾時/u, advance: timeout(/等待結算確認（回營按鈕未就緒或被遮擋）。$/u),
    }),
    'return-no-back-action': () => resultReturnBlocked(browser, 'no-back-action'),
    reboot: () => ringSale(browser, { sold: ['裝備-0', '裝備-1'], rings: [['200', true], ['225', true]] }),
    'reboot-slow-close': () => ringSale(browser, {
      sold: ['裝備-0', '裝備-1'], rings: [['200', true], ['225', true]],
      extra: '&merchant-return-delay-ms=12000', advance: delayed(waitingForShopClose),
    }),
    'reboot-gold': () => ringSale(browser, { ceiling: 'gold', sold: ['裝備-0', '裝備-1', '裝備-2', '裝備-3'], rings: [['200', true], ['225', true]] }),
    'reboot-retry': () => ringSale(browser, { sold: ['裝備-0', '裝備-1'], rings: [['200', true], ['225', true]], extra: '&merchant-retry=1' }),
    expanded: () => ringSale(browser, { name: 'expanded', ceiling: 'gold', sold: ['裝備-0', '裝備-1', '裝備-2', '裝備-3'], rings: [['256', true], ['299', true]] }),
    'expanded-invalid': () => ringSale(browser, { name: 'expanded-invalid', blocked: /無法核對完整背包/u }),
    reorder: () => ringSale(browser, { name: 'reordered', blocked: /無法核對 Reboot 戒指上鎖後的完整背包/u }),
    fake: () => ringSale(browser, { name: 'false-lock', blocked: /無法核對 Reboot 戒指上鎖後的完整背包/u }),
    uid: () => merchantTrial(browser, 'swap-uid', { message: /二次確認前的裝備或篩選已變更/u, arms: 1 }),
    kept: () => merchantTrial(browser, 'kept-out', { message: /手動保留裝備/u }),
    foreign: () => merchantTrial(browser, 'foreign-arm', { message: /已有外來二次確認/u }),
    one: () => merchantTrial(browser, 'all-blue', { sold: ['裝備-0', '裝備-1'] }),
    out: () => merchantTrial(browser, 'out', { sold: ['裝備-0', '裝備-1', '裝備-2'], arms: 1 }),
    empty: () => merchantTrial(browser, 'empty', { cancel: true, closed: true }),
    'zero-hidden': () => merchantTrial(browser, 'zero-hidden', { closed: true }),
    'zero-disabled': () => merchantTrial(browser, 'zero-disabled', { closed: true }),
    'empty-direct': () => merchantTrial(browser, 'empty-direct', { cancel: true }),
    'empty-loading': () => merchantTrial(browser, 'empty-loading', { message: /一鍵賣實售件數與預覽不符/u }),
    'empty-retained': () => merchantTrial(browser, 'empty-retained', { message: /一鍵賣實售件數與預覽不符/u }),
    'empty-covered': () => merchantTrial(browser, 'empty-covered', { message: /販售面板缺少可辨識且可操作的按鈕/u }),
    'empty-village-covered': () => merchantTrial(browser, 'empty-village-covered', {
      message: /無法確認已返回獵人營地/u, cancel: true, closed: true, advance: timeout(waitingForShopClose),
    }),
    unconfirmed: () => merchantTrial(browser, 'unconfirmed', { message: /無法確認背包格數/u, sold: ['裝備-0', '裝備-1', '裝備-2', '裝備-3'], arms: 1 }),
    'restore-gold': () => restoredCeiling(browser, 'gold', ['裝備-7', '裝備-8', '裝備-9', '裝備-10']),
    'restore-invalid': () => restoredCeiling(browser, ['gold'], ['裝備-7', '裝備-8']),
    'restore-old': () => restoredCeiling(browser, undefined, ['裝備-7', '裝備-8']),
    'rest-direct': () => rest(browser, 'direct'),
    'rest-reboot': () => rest(browser, 'reboot'),
    'rest-f8': () => rest(browser, 'f8'),
    'rest-stop': () => rest(browser, 'stop'),
    'rest-deadline': () => rest(browser, 'deadline'),
    'rest-changed': () => rest(browser, 'changed'),
    'again-direct': () => resultAgain(browser, 'direct'),
    'again-early-opening': () => resultAgain(browser, 'early-opening'),
    'again-empty': () => resultAgain(browser, 'empty'),
    'again-missing': () => resultAgain(browser, 'missing'),
    'again-disabled': () => resultAgain(browser, 'disabled'),
    'again-f8': () => resultAgain(browser, 'f8'),
    'again-deadline': () => resultAgain(browser, 'deadline'),
    'again-changed': () => resultAgain(browser, 'changed'),
    'again-replaced': () => resultAgain(browser, 'replaced'),
    'again-no-ack': () => resultAgain(browser, 'no-ack'),
    'again-no-launch': () => resultAgain(browser, 'no-launch'),
    'again-stop-launch': () => resultAgain(browser, 'stop-launch'),
    'again-wrong-job': () => resultAgain(browser, 'wrong-job'),
    'commission-normal': () => commissionedSale(browser, { rounds: 2 }),
    'commission-reboot': () => commissionedSale(browser, { reboot: true, ceiling: 'blue' }),
    'commission-purple': () => commissionedSale(browser, { ceiling: 'purple', mission: 'purple' }),
    'commission-empty': () => commissionedSale(browser, { mission: 'empty' }),
    'commission-empty-cache': () => commissionedSale(browser, { mission: 'empty-then-ready' }),
    'commission-empty-cache-late': () => commissionedSale(browser, { mission: 'empty-then-ready-late' }),
    'commission-full-cache': () => commissionedSale(browser, { mission: 'full-then-ready' }),
    'commission-split': () => commissionedSale(browser, { mission: 'split-then-ready' }),
    'commission-wait-hint': () => commissionChoices(browser, 'wait-error', /拓荒委託仍顯示讀取或錯誤提示，已停止販售/u),
    'commission-variants': () => commissionChoices(browser, 'variants-switch-in-place', null,
      /委託明確選擇 裝備-1 品階 0[\s\S]*委託已更新選中標記並沿用原候選按鈕[\s\S]*委託實際扣除 裝備-1 品階 0/u),
    'commission-same-tier': () => commissionChoices(browser, 'variants-same-tier', null, /委託實際扣除 裝備-2 品階 0/u),
    'commission-affix': () => commissionChoices(browser, 'variants-affix', /最低品階裝備有詞條/u),
    'commission-extra': () => commissionChoices(browser, 'single-affix', /額外上交確認/u, /開啟委託額外確認/u),
    'commission-missing': () => commissionChoices(browser, 'missing-entry', /拓荒委託入口未載入或無法操作/u),
    'commission-incomplete': () => commissionChoices(browser, 'incomplete', /委託格或裝備候選格式無法辨識/u),
    'commission-covered': () => commissionChoices(browser, 'covered', /另有遊戲視窗開啟，已停止販售/u),
    'commission-changed': () => commissionChoices(browser, 'changed', /委託格或裝備候選已變更/u),
    'commission-load': () => commissionLoading(browser, 'loading-ready'),
    'commission-load-with-links': () => commissionLoading(browser, 'loading-linked'),
    'commission-load-links-only': () => commissionLoading(browser, 'loading-linked-only'),
    'commission-load-no-redraw': () => commissionLoading(browser, 'loading-no-redraw'),
    'commission-load-transient': () => deferredCommission(browser, 'loading-transient-selection'),
    'commission-delayed-ack': () => deferredCommission(browser, 'loading-delayed-ack'),
    'commission-redraw-no-ack': () => deferredCommission(browser, 'loading-no-ack'),
    'commission-no-receipt': () => commissionLoading(browser, 'loading-unverified'),
    'commission-f8': () => interruptedCommission(browser, 'f8'),
    'commission-hidden': () => interruptedCommission(browser, 'hidden'),
    'commission-reload': () => interruptedCommission(browser, 'reload'),
    'commission-disable': () => interruptedCommission(browser, 'off'),
    'commission-navigate': () => interruptedCommission(browser, 'navigate'),
    'commission-resume': () => resumedCommission(browser, 'persisted'),
    'commission-resume-legacy': () => resumedCommission(browser, 'legacy'),
    'commission-resume-off': () => resumedCommission(browser, 'off'),
    'commission-resume-manual-off': () => resumedCommission(browser, 'manual-off'),
    'commission-party': () => trial(browser, { name: 'result-blue', commission: true, extra: '&result-ui=party&commission=deliver' }, async page => {
      await wait(page, status(page), /戰鬥已結束，請手動處理獎勵與結算/u);
      assert.doesNotMatch(await events(page), /回營地|開啟拓荒委託|販售帳本|走到摩根|結算再打一場/u);
    }),
  };
  try {
    const only = process.env.TUOHUANG_SALE_CASE?.split(',');
    if (only) for (const name of only) assert.ok(Object.hasOwn(cases, name), `未知回放案例 ${name}`);
    for (const [name, verifyCase] of Object.entries(cases)) {
      if (only && !only.includes(name)) continue;
      await verifyCase();
      console.log(`Chromium 販售與續場回放通過 ${name}`);
    }
  } finally {
    await browser.close();
  }
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
