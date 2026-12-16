'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { after, before, test } = require('node:test');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const status = page => panel(page).locator('[role=status]');
const events = page => page.locator('#events');
const gameButton = (page, name) => page.locator('#app').getByRole('button', { name, exact: true });
const start = page => panel(page).locator('#start').click();
const waitStatus = (page, hasText) => status(page).filter({ hasText }).waitFor();
const mapSelection = [
  '選擇關卡 巨大的樹木', '查看 巨大的樹木 的難度', '選擇難度 困難', '關閉 巨大的樹木 的難度',
];
const departed = '出發 困難 巨大的樹木';
let browser;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    args: ['--disable-background-networking'],
  });
});
after(async () => { await browser?.close(); });

async function replay(layout, verify, options = {}) {
  const page = await browser.newPage({ viewport: { width: layout.startsWith('narrow') ? 760 : 1120, height: 900 } });
  page.setDefaultTimeout(5500);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(() => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ difficulty: '惡夢' }));
    });
    const query = new URLSearchParams({ 'new-difficulty': 'current', 'departure-layout': layout, ...options });
    await page.goto(`${fixture}?${query}`);
    await verify(page);
    assert.deepEqual(errors, []);
  } catch (cause) {
    throw new Error(`${layout} 狀態：${await status(page).textContent()}\n${await events(page).textContent()}`, { cause });
  } finally {
    await page.close();
  }
}

async function interactions(page) {
  return (await events(page).textContent()).split('\n').filter(line =>
    /^(?:誤點|選擇關卡|查看 |選擇難度|關閉 .* 的難度|按下窄版出發|出發 )/u.test(line));
}

async function assertDeparted(page, mobile = false) {
  await events(page).filter({ hasText: departed }).waitFor();
  const clickPath = mobile ? ['按下窄版出發', departed] : [departed];
  assert.deepEqual(await interactions(page), [...mapSelection, ...clickPath]);
}

for (const [layout, title] of [
  ['desktop', '桌面新版按鈕列'],
  ['both', '桌面及窄版同時顯示時只按桌面'],
  ['narrow', '窄版出發轉發一次'],
  ['full', '展開全部後的桌面出發'],
]) {
  test(title, () => replay(layout, async page => {
    await start(page);
    await assertDeparted(page, layout === 'narrow');
  }));
}

for (const [layout, title] of [
  ['hidden', '出發隱藏時等待'],
  ['disabled', '出發不可操作時等待'],
  ['ambiguous', '同時有兩個桌面出發時等待'],
  ['challenge', '桌面略過挑戰與同名其他動作'],
  ['narrow-challenge', '窄版略過挑戰與同名其他動作'],
]) {
  test(title, () => replay(layout, async page => {
    await start(page);
    await waitStatus(page, '等待出發畫面載入');
    assert.deepEqual(await interactions(page), mapSelection);
  }));
}

test('道具視窗關閉後才繼續選圖、選難度與出發', () => replay('desktop', async page => {
  await gameButton(page, '出發拓荒').click();
  await gameButton(page, '巴洛古 ×4').click();
  await start(page);
  await waitStatus(page, '等待關閉換戰鬥道具視窗');
  assert.deepEqual(await interactions(page), []);
  await page.getByRole('dialog', { name: '換戰鬥道具' }).getByRole('button', { name: '關閉', exact: true }).click();
  await assertDeparted(page);
}));

test('手動從桌面新版出發會記錄關卡並拒絕錯圖結算', () => replay('desktop', async page => {
  await gameButton(page, '出發拓荒').click();
  await page.locator('button.u2-map').filter({ hasText: '水世界' }).click();
  await page.locator('.u2d-gorow > button[data-act="go"]').click();
  await page.locator('#tuohuang-farm-controls[data-active]').waitFor();
  await page.getByRole('button', { name: '模擬結算', exact: true }).click();
  await waitStatus(page, '無法核對本場結算地圖');
  assert.deepEqual(await interactions(page), ['選擇關卡 水世界', '出發 普通 水世界']);
  assert.doesNotMatch(await events(page).textContent(), /回營地/u);
}, { 'auto-resume-trial': 'hud', 'result-ui': 'wrong-map', 'wrong-result-map': '時間神殿' }));
