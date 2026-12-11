'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(path.join(__dirname, 'browser-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const events = page => page.locator('#events');
const gameButton = (page, name) => page.locator('#app').getByRole('button', { name, exact: true });
const control = (page, name) => page.getByRole('button', { name, exact: true });
async function wait(page, selector, pattern) {
  try {
    await page.waitForFunction(
      ({ selector, pattern }) => new RegExp(pattern, 'u').test(
        (document.getElementById('tuohuang-farm-controls')?.shadowRoot?.querySelector(selector) ??
          document.querySelector(selector))?.textContent ?? ''),
      { selector, pattern: pattern.source }, { timeout: 15000 });
  } catch (error) {
    console.error(await page.evaluate(() => ({
      hidden: document.hidden, focused: document.hasFocus(),
      layers: [...document.querySelectorAll('#modal > *,#windows > *')].map(layer => layer.className),
      samples: [...document.querySelectorAll('.ix-mini canvas,#gl,.ic-card')].map(element => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return [element.outerHTML.slice(0, 100), rect.toJSON(), hit?.outerHTML.slice(0, 100)];
      }),
    })));
    throw new Error(`等待 ${pattern} 時，狀態與事件為:\n${await text(status(page))}\n${await text(events(page))}`, { cause: error });
  }
}
const click = (page, name) => control(page, name).click();
const text = selector => selector.textContent();
const quiet = page => page.waitForTimeout(800);

async function launchManually(page) {
  await gameButton(page, '出發拓荒').click();
  await gameButton(page, '出發').click();
}

async function open(browser, suffix) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  context.setDefaultTimeout(10000);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${fixture}?${suffix}`);
  return { context, page, errors };
}

async function verify() {
  const browser = await chromium.launch({
    executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    headless: process.env.TUOHUANG_HEADFUL !== '1',
  });
  try {
    const main = await open(browser, 'auto-resume-trial=opening');
    const { context, page } = main;
    await quiet(page);
    assert.equal(await text(events(page)), '', '營地不能自動開第一場');
    assert.equal(await panel(page).getByLabel('自動接續本場').isChecked(), true);
    await panel(page).locator('#round-limit').fill('2');
    await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
    await panel(page).getByLabel('遊戲畫面可見時，失焦繼續刷圖').uncheck();
    await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
    await launchManually(page);
    await wait(page, '#events', /選擇 迴旋斬/u);
    assert.match(await text(status(page)), /^0\/2 場/u);

    const other = await context.newPage();
    for (const tab of [page, other]) {
      const cdp = await context.newCDPSession(tab);
      await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    }
    await other.bringToFront();
    await page.waitForFunction(() => document.hidden || !document.hasFocus());
    await wait(page, '[role=status]', /已暫停刷圖/u);
    await page.bringToFront();
    await page.waitForFunction(() => !document.hidden && document.hasFocus());
    await wait(page, '[role=status]', /0\/2 場 · (?:接續本場|在接續位置)/u);
    assert.equal((await text(events(page))).match(/選擇 迴旋斬/gu).length, 1);
    await page.evaluate(() => {
      const layer = document.createElement('div');
      layer.className = 'u2-scr-pause';
      const menu = document.createElement('section');
      menu.className = 'ip2';
      Object.assign(menu.style, { position: 'fixed', top: '160px', left: '320px', zIndex: '100' });
      const close = document.createElement('button');
      close.className = 'go';
      close.dataset.r = 'resume';
      close.textContent = '繼續拓荒';
      close.addEventListener('click', () => layer.remove());
      menu.append(close);
      layer.append(menu);
      document.getElementById('app').append(layer);
    });
    await wait(page, '[role=status]', /遊戲選單已開啟/u);
    await page.waitForTimeout(4800);
    assert.match(await text(status(page)), /等待關閉後接續本場/u);
    assert.equal(await gameButton(page, '繼續拓荒').isVisible(), true);
    await gameButton(page, '繼續拓荒').click();
    await wait(page, '[role=status]', /0\/2 場 · (?:接續本場|在接續位置)/u);
    assert.equal((await text(events(page))).match(/選擇 迴旋斬/gu).length, 1);

    await click(page, '模擬結算');
    await wait(page, '#events', /一鍵賣出綠藍 4 件[\s\S]*出發[\s\S]*選擇 迴旋斬/u);
    assert.match(await text(status(page)), /^1\/2 場/u);
    const gameScript = new URL('../chrome-extension/game.js', fixture).href;
    await page.addScriptTag({ url: gameScript });
    assert.match(await text(status(page)), /^1\/2 場/u);
    await panel(page).evaluate(host => { host.dataset.version = 'older-fixture'; });
    await page.addScriptTag({ url: gameScript });
    await wait(page, '[role=status]', /1\/2 場 · (?:接續本場|在接續位置)/u);
    await page.reload();
    await wait(page, '[role=status]', /1\/2 場 · (?:接續本場|在接續位置)/u);
    assert.equal(await panel(page).locator('#round-limit').inputValue(), '2');
    assert.equal((await text(events(page))).match(/選擇 迴旋斬/gu).length, 2);
    await page.keyboard.press('F8');
    await panel(page).locator('#round-limit').fill('3');
    await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
    await panel(page).getByLabel('走位模式').selectOption('stationary-no-pickup');
    await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
    await panel(page).getByRole('button', { name: '接續本場' }).click();
    await wait(page, '[role=status]', /1\/3 場 · .*站樁.*不拾取/u);
    await page.keyboard.press('F8');
    await panel(page).locator('#round-limit').fill('1');
    await panel(page).getByRole('button', { name: '接續本場' }).click();
    await wait(page, '[role=status]', /1\/2 場 · .*站樁.*不拾取/u);
    assert.equal(await panel(page).locator('#round-limit').inputValue(), '2');
    await click(page, '模擬結算');
    await wait(page, '[role=status]', /已完成 2 場，累計賣出 6 件/u);
    assert.equal((await text(events(page))).match(/一鍵賣出綠藍/gu).length, 2);
    await page.reload();
    await wait(page, '[role=status]', /營地可開始，副本中可接續本場/u);
    assert.equal((await text(events(page))).match(/一鍵賣出綠藍/gu).length, 2);
    assert.equal(await gameButton(page, '一鍵賣裝備').isVisible(), false);
    assert.equal(await gameButton(page, '出發拓荒').isEnabled(), true);
    assert.equal(await panel(page).getByRole('button', { name: '開始', exact: true }).isEnabled(), true);
    assert.deepEqual(main.errors, []);
    await context.close();

    const stop = await open(browser, 'auto-resume-trial=hud');
    await click(stop.page, '切換遮罩');
    await launchManually(stop.page);
    await quiet(stop.page);
    assert.doesNotMatch(await text(status(stop.page)), /0\/1 場/u);
    assert.equal(await panel(stop.page).locator('#stop').isEnabled(), true);
    await stop.page.keyboard.press('F8');
    await click(stop.page, '切換遮罩');
    await quiet(stop.page);
    assert.match(await text(status(stop.page)), /F8 停止/u);
    await stop.page.reload();
    await quiet(stop.page);
    assert.equal(await panel(stop.page).locator('#start').isEnabled(), true);
    await panel(stop.page).getByRole('button', { name: '接續本場' }).click();
    await wait(stop.page, '[role=status]', /0\/1 場/u);
    await stop.page.keyboard.press('w');
    await quiet(stop.page);
    assert.match(await text(status(stop.page)), /手動走位.*停止/u);
    await click(stop.page, '模擬結算');
    await quiet(stop.page);
    assert.doesNotMatch(await text(events(stop.page)), /回營地|一鍵賣/u);
    await gameButton(stop.page, '回到獵人營地').click();
    await launchManually(stop.page);
    await wait(stop.page, '[role=status]', /0\/1 場/u);
    await panel(stop.page).getByRole('button', { name: '停止 F8' }).click();
    await quiet(stop.page);
    assert.match(await text(status(stop.page)), /已手動停止/u);
    assert.deepEqual(stop.errors, []);
    await stop.context.close();

    const optOut = await open(browser, 'auto-resume-trial=hud');
    const toggle = panel(optOut.page).getByLabel('自動接續本場');
    await toggle.uncheck();
    await launchManually(optOut.page);
    await quiet(optOut.page);
    assert.doesNotMatch(await text(status(optOut.page)), /0\/1 場/u);
    await optOut.page.reload();
    assert.equal(await toggle.isChecked(), false);
    await quiet(optOut.page);
    assert.equal(await panel(optOut.page).locator('#start').isEnabled(), true);
    await toggle.check();
    await wait(optOut.page, '[role=status]', /0\/1 場/u);
    await click(optOut.page, '移除玩家白點');
    await wait(optOut.page, '[role=status]', /小地圖玩家位置無法辨識，已停止/u);
    await quiet(optOut.page);
    assert.match(await text(status(optOut.page)), /小地圖玩家位置無法辨識，已停止/u);
    assert.deepEqual(optOut.errors, []);
    await optOut.context.close();

    const fallback = await open(browser, 'auto-resume-trial=fallback');
    await launchManually(fallback.page);
    await wait(fallback.page, '#events', /選擇 迴旋斬/u);
    await wait(fallback.page, '[role=status]', /在接續位置/u);
    assert.deepEqual(fallback.errors, []);
    await fallback.context.close();
    console.log('Chromium fixture 通過：手動開場、焦點暫停與接續、重複注入、同頁換版、刷新保留進度、每場只販售一次、遮罩、F8／手動走位／停止按鈕、下場重新接手、開關持久化、偵測失敗停止、2D 畫布。');
  } finally {
    await browser.close();
  }
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
