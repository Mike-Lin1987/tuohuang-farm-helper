'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const events = page => page.locator('#events');

async function runTrial(browser, { scenario, cap, map, startDifficulty = '普通', rounds = 1, preopen = false, expected }) {
  const page = await browser.newPage({ viewport: { width: 1120, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(difficulty => {
      const key = 'tuohuang-farm-settings';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ difficulty }));
    }, cap);
    const query = new URLSearchParams({ 'new-difficulty': scenario, 'quick-rounds': '', 'start-difficulty': startDifficulty });
    if (scenario === 'progression') query.set('result-ui', 'native-again');
    if (map) query.set('difficulty-map', map);
    await page.goto(`${fixture}?${query}`);
    if (map) {
      await panel(page).getByText('職業、技能與關卡', { exact: true }).click();
      await panel(page).locator('#farm-map').selectOption(map);
      await page.reload();
      assert.equal(await panel(page).locator('#farm-map').inputValue(), map, '重新載入仍保留關卡選擇');
    }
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
    const trace = await events(page).textContent();
    if (scenario === 'progression') assert.doesNotMatch(trace, /^結算再打一場 /mu);
    const interactions = trace.split('\n').filter(line =>
      /^(?:誤點|選擇關卡|查看 |選擇難度|關閉 .* 的難度|出發 )/u.test(line));
    assert.deepEqual(interactions, expected);
    assert.equal(await panel(page).locator('#farm-difficulty').inputValue(), cap);
    assert.deepEqual(errors, []);
    console.log(`新版難度 ${map ?? '巨大的樹木'} ${scenario} 通過`);
  } finally {
    await page.close();
  }
}

async function verifyMapResume(browser, map, wrongMap = false) {
  const dusk = map === '黃昏的勇士之村';
  const page = await browser.newPage({ viewport: { width: 1100, height: 1250 }, deviceScaleFactor: dusk ? 1.25 : 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const click = name => page.getByRole('button', { name, exact: true }).click();
  const wait = (locator, hasText, timeout = 6000) => locator.filter({ hasText }).waitFor({ timeout });
  try {
    const query = new URLSearchParams({ 'auto-resume-trial': 'hud', 'start-map': map,
      'start-player-x': '0.25', 'native-mini': dusk ? 'dusk' : 'medium', 'result-ui': wrongMap ? 'wrong-map' : 'new' });
    if (wrongMap) query.set('wrong-result-map', '時間神殿');
    await page.goto(`${fixture}?${query}`);
    const autoResume = panel(page).getByLabel('自動接續本場');
    await autoResume.uncheck();
    await click('出發拓荒');
    await click('出發');
    // 在副本已開始後重新載入，僅由戰鬥片頭辨識地圖。
    await page.reload();
    assert.equal(await panel(page).locator('#farm-map').inputValue(), '巨大的樹木');
    await autoResume.check();
    await wait(status(page), '在接續位置等待附近掉落');
    const controls = page.locator('.fixture-battle-controls');
    assert.equal(await controls.getAttribute('data-direction-presses'), '0');
    await click('模擬升級卡');
    await wait(events(page), '選擇 迴旋斬');
    await click('模擬附近掉落');
    await wait(events(page), '走到裝備');
    await click('模擬結算');
    await wait(status(page), wrongMap ? '無法核對本場結算地圖' : /已完成 1 場.*已返回獵人營地/u, 16000);
    const trace = await events(page).textContent();
    assert.equal(trace.split('\n').filter(line => line.startsWith('出發 ')).length, 1);
    assert.doesNotMatch(trace, /失敗/u);
    if (wrongMap) {
      assert.equal(await page.locator('.u2-scr-result .ttl i').textContent(), '時間神殿');
      assert.doesNotMatch(trace, /回營地/u);
    } else assert.match(trace, /回營地/u);
    assert.equal(await controls.getAttribute('data-directions'), '');
    assert.deepEqual(errors, []);
    console.log(`${map}中途接續、選卡、拾取與${wrongMap ? '拒絕錯圖' : '結算回營'}通過`);
  } catch (cause) {
    throw new Error(`${map}接續未完成：${await status(page).textContent()}\n${await events(page).textContent()}`, { cause });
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
    await runTrial(browser, { scenario: 'progression', map: '未來之門', cap: '惡夢', rounds: 2, expected: [
      '選擇關卡 未來之門', '查看 未來之門 的難度', '選擇難度 困難', '關閉 未來之門 的難度', '出發 困難 未來之門',
      '查看 未來之門 的難度', '選擇難度 惡夢', '關閉 未來之門 的難度', '出發 惡夢 未來之門',
    ] });
    await runTrial(browser, { scenario: 'locked-map', map: '未來之門', cap: '煉獄', expected: [] });
    await verifyMapResume(browser, '未來之門');
    await verifyMapResume(browser, '未來之門', true);
    const dusk = '黃昏的勇士之村';
    await runTrial(browser, { scenario: 'current', map: dusk, cap: '', expected: [`選擇關卡 ${dusk}`, `出發 普通 ${dusk}`] });
    await runTrial(browser, { scenario: 'locked-map', map: dusk, cap: '煉獄', expected: [] });
    await verifyMapResume(browser, dusk);
    await verifyMapResume(browser, dusk, true);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
