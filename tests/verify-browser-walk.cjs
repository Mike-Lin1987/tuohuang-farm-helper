'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'browser-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const config = page => panel(page).getByText('職業、技能與關卡', { exact: true });
const events = page => page.locator('#events');
const status = page => panel(page).locator('[role=status]');
const resume = page => panel(page).getByRole('button', { name: '接續本場', exact: true }).click();
const toggleLog = result => result.match(/^(?:瞬步連擊|致命暗殺|究極突刺) .+$/gmu) ?? [];

async function waitForEvent(page, event, timeout = 20000) {
  try {
    await page.waitForFunction(line => document.querySelector('#events').textContent.includes(line), event, { timeout });
  } catch (error) {
    const status = await panel(page).locator('[role=status]').textContent();
    const dialog = await page.locator('#modal').innerText();
    throw new Error(`未觀察到「${event}」\n${status}\n${dialog}\n${await events(page).textContent()}`, { cause: error });
  }
}

async function verifyCast(browser, job, skill, mode) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(job => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job, autoResume: false, map: '冒險者修練場3' }));
    }, job);
    const page = await context.newPage();
    const query = new URLSearchParams({ 'cast-trial': mode, job, 'cast-skill': skill });
    await page.goto(`${fixture}?${query}`);
    await resume(page);
    if (skill === '瞬步連擊' && ['off', 'standing'].includes(mode)) await waitForEvent(page, `${skill} 移動中也放`, 4000);
    if (['standing', 'moving', 'retry'].includes(mode)) await waitForEvent(page, `施放 ${skill}，開始冷卻`, 9000);
    await waitForEvent(page, '保留走位', 9000);
    const result = await events(page).textContent();
    const changed = skill === '瞬步連擊' && ['off', 'standing'].includes(mode);
    assert.deepEqual(toggleLog(result), [...(changed && mode === 'off' ? ['瞬步連擊 站定才放'] : []),
      ...(changed ? ['瞬步連擊 移動中也放'] : [])]);
    if (mode === 'retry') assert.match(result, /首次站定未施放\n未施放後繼續走位\n施放 究極突刺/u);
    assert.doesNotMatch(result, /失敗/u);
    await page.keyboard.press('F8');
    assert.match(await status(page).textContent(), /已按 F8 停止/u);
    if (skill === '瞬步連擊' && mode === 'standing') {
      const icon = page.locator('#hud .ih-skills .ih-slot img[alt="瞬步連擊"]');
      await icon.click();
      await resume(page);
      await page.waitForTimeout(900);
      assert.equal(await page.locator('#hud .ih-skills .ih-slot.off').count(), 1);
      assert.deepEqual(toggleLog(await events(page).textContent()), ['瞬步連擊 移動中也放', '瞬步連擊 關閉']);
    }
  } finally {
    await context.close();
  }
}

async function verifyUnconfirmedCast(browser) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(() => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job: '暗影神偷', autoResume: false }));
    });
    const page = await context.newPage();
    await page.goto(`${fixture}?cast-trial=no-feedback`);
    await resume(page);
    await waitForEvent(page, '瞬步連擊 未收到切換回饋');
    await page.keyboard.press('F8');
    assert.match(await status(page).textContent(), /已按 F8 停止/u);
    await resume(page);
    await status(page).filter({ hasText: /瞬步連擊尚未切換到移動釋放/u }).waitFor({ timeout: 5000 });
    assert.deepEqual(toggleLog(await events(page).textContent()), ['瞬步連擊 未收到切換回饋']);
  } finally {
    await context.close();
  }
}

async function verifyMovingCastCards(browser, acquisition, rounds) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    const plan = acquisition === 'opening' ? { opening: '瞬步連擊', secondOpening: '致命暗殺' } :
      { opening: '致命暗殺', skills: ['瞬步連擊'] };
    await context.addInitScript(plan => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job: '暗影神偷', plans: { 暗影神偷: plan } }));
    }, plan);
    const page = await context.newPage();
    await page.goto(`${fixture}?moving-cast-cards=${acquisition}`);
    await panel(page).getByLabel('場次').fill(String(rounds));
    const gameButton = name => page.locator('#app').getByRole('button', { name, exact: true });
    await gameButton('出發拓荒').click();
    await gameButton('出發').click();
    await waitForEvent(page, `完成第 ${rounds} 場`, 30000);
    const result = await events(page).textContent();
    const attempts = result.split(/^完成第 \d+ 場$/gmu).slice(0, rounds);
    for (const attempt of attempts) {
      assert.deepEqual(toggleLog(attempt).sort(), ['瞬步連擊 移動中也放', '致命暗殺 移動中也放'].sort(), result);
      assert.match(attempt, /選擇 瞬步連擊/u, result);
    }
  } finally {
    await context.close();
  }
}

async function verifyStandingEdge(browser) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    const page = await context.newPage();
    await page.goto(`${fixture}?standing-trial=1&standing-edge=1`);
    await config(page).click();
    await panel(page).getByLabel('走位模式').selectOption('stationary-pickup');
    await config(page).click();
    const gameButton = name => page.locator('#app').getByRole('button', { name, exact: true });
    await gameButton('出發拓荒').click();
    await gameButton('出發').click();
    await waitForEvent(page, '第三箱出現在定點上限外');
    await page.waitForTimeout(1800);
    const result = await events(page).textContent();
    assert.equal(result.match(/^開啟寶箱$/gmu)?.length, 2, result);
    assert.doesNotMatch(result, /失敗/u);
  } finally {
    await context.close();
  }
}

async function verifyOpeningAssassination(browser) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(() => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job: '暗影神偷',
        plans: { 暗影神偷: { opening: '楓幣炸彈', secondOpening: '致命暗殺' } } }));
    });
    const page = await context.newPage();
    await page.goto(`${fixture}?opening-pair=off`);
    const gameButton = name => page.locator('#app').getByRole('button', { name, exact: true });
    await gameButton('出發拓荒').click();
    await gameButton('出發').click();
    await waitForEvent(page, '打開後續升級卡（移動中也放）');
    const result = await events(page).textContent();
    assert.equal(result.match(/^致命暗殺 移動中也放$/gmu)?.length, 1, result);
    assert.doesNotMatch(result, /切換了其他技能/u);
  } finally {
    await context.close();
  }
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    headless: process.env.TUOHUANG_HEADFUL !== '1' });
  try {
    const only = process.env.TUOHUANG_WALK_CASE;
    if (!only || only === 'pickup') await verifyStandingEdge(browser);
    if (!only || only === 'cast') {
      await verifyCast(browser, '英雄', '究極突刺', 'standing');
      await verifyCast(browser, '暗影神偷', '瞬步連擊', 'standing');
      await verifyCast(browser, '暗影神偷', '致命暗殺', 'standing');
      await verifyCast(browser, '暗影神偷', '瞬步連擊', 'moving');
      await verifyCast(browser, '暗影神偷', '瞬步連擊', 'off');
      await verifyCast(browser, '英雄', '究極突刺', 'no-target');
      await verifyOpeningAssassination(browser);
    }
    if (!only || only === 'moving-cast-cards') {
      await verifyUnconfirmedCast(browser);
      await verifyMovingCastCards(browser, 'opening', 1);
      await verifyMovingCastCards(browser, 'upgrade', 2);
    }
    if (!only || only === 'retry') await verifyCast(browser, '英雄', '究極突刺', 'retry');
    console.log('Chromium fixture 走位回歸通過。');
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
