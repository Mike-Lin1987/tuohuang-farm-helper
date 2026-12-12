'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const events = page => page.locator('#events');

async function runTrial(browser, { scenario, cap, startDifficulty = '普通', rounds = 1, preopen = false, expected }) {
  const page = await browser.newPage({ viewport: { width: 1120, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(difficulty => localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ difficulty })), cap);
    await page.goto(`${fixture}?new-difficulty=${scenario}&quick-rounds&start-difficulty=${startDifficulty}`);
    if (preopen) {
      await page.getByRole('button', { name: '出發拓荒', exact: true }).click();
      await page.getByRole('button', { name: '難度設定', exact: true }).click();
    }
    await panel(page).getByLabel('場次').fill(String(rounds));
    await panel(page).locator('#start').click();
    const lastDeparture = expected.findLast(event => event.startsWith('出發 '));
    try {
      if (lastDeparture) await events(page).filter({ hasText: lastDeparture }).waitFor({ timeout: rounds > 1 ? 22000 : 4000 });
      else await status(page).filter({ hasText: '尚未解鎖或開放' }).waitFor({ timeout: 4000 });
    } catch (cause) {
      throw new Error(`${scenario} 未完成：${await status(page).textContent()}\n${await events(page).textContent()}`, { cause });
    }
    const interactions = (await events(page).textContent()).split('\n').filter(line =>
      /^(?:誤點|選擇關卡|查看 |選擇難度|關閉 .* 的難度|出發 )/u.test(line));
    assert.deepEqual(interactions, expected);
    assert.equal(await panel(page).locator('#farm-difficulty').inputValue(), cap);
    assert.deepEqual(errors, []);
    console.log(`新版難度 ${scenario} 通過`);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined, args: ['--disable-background-networking'] });
  try {
    await runTrial(browser, { scenario: 'progression', cap: '惡夢', rounds: 2, expected: [
      '選擇關卡 巨大的樹木', '查看 巨大的樹木 的難度', '選擇難度 困難', '關閉 巨大的樹木 的難度', '出發 困難 巨大的樹木',
      '查看 巨大的樹木 的難度', '選擇難度 惡夢', '關閉 巨大的樹木 的難度', '出發 惡夢 巨大的樹木',
    ] });
    await runTrial(browser, { scenario: 'preopen', cap: '煉獄', preopen: true, expected: [
      '查看 冒險者修練場3 的難度', '關閉 冒險者修練場3 的難度', '選擇關卡 巨大的樹木',
      '查看 巨大的樹木 的難度', '選擇難度 困難', '關閉 巨大的樹木 的難度', '出發 困難 巨大的樹木',
    ] });
    await runTrial(browser, { scenario: 'current', cap: '', startDifficulty: '困難', expected: [
      '選擇關卡 巨大的樹木', '出發 困難 巨大的樹木',
    ] });
    await runTrial(browser, { scenario: 'locked-map', cap: '煉獄', expected: [] });
    await runTrial(browser, { scenario: 'daily-preview', cap: '惡夢', expected: [
      '選擇關卡 巨大的樹木', '查看 巨大的樹木 的難度', '選擇難度 困難', '關閉 巨大的樹木 的難度', '出發 困難 巨大的樹木',
    ] });
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
