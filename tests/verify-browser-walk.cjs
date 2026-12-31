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
    const corridor = await page.evaluate(() => document.querySelector('[data-corridor-state]')?.dataset.corridorState ?? '');
    throw new Error(`未觀察到「${event}」\n${status}\n${dialog}\n${corridor}\n${await events(page).textContent()}`, { cause: error });
  }
}

async function verifyCast(browser, job, skill, mode, withoutScene = false) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(job => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job, autoResume: false, map: '冒險者修練場3' }));
    }, job);
    const page = await context.newPage();
    const query = new URLSearchParams({ 'cast-trial': mode, job, 'cast-skill': skill });
    if (withoutScene) query.set('no-scene-capture', '1');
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

async function verifyHeroCastCycle(browser, scenario) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    const stationary = scenario === 'flicker' || scenario === 'no-marker';
    const noPickup = scenario === 'no-pickup';
    const movement = noPickup ? 'stationary-no-pickup' : stationary ? 'stationary-pickup' : 'patrol';
    const autoResume = scenario === 'unknown-map';
    await context.addInitScript(({ movement, autoResume }) => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({
        job: '英雄', autoResume, map: '冒險者修練場3', movement,
      }));
    }, { movement, autoResume });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const query = new URLSearchParams({ 'hero-cast-trial': scenario, job: '英雄' });
    if (stationary || noPickup) query.set('hero-near', '1');
    if (noPickup) query.set('no-pickup', '1');
    await page.goto(`${fixture}?${query}`);
    if (!autoResume) await resume(page);
    if (scenario === 'repeat') await waitForEvent(page, '第 2 次完整站定未施放', 7000);
    if (scenario === 'flicker') await waitForEvent(page, '近身活怪仍在，怪點暫被遮住', 5000);
    if (scenario === 'priority') await waitForEvent(page, '撿到優先補血藥水', 7000);
    if (scenario.startsWith('blocked')) {
      await waitForEvent(page, scenario === 'blocked-local' ? '回程受阻後已放鍵' : '偵測到受阻，開始繞路', 11500);
    }
    if (scenario !== 'no-marker') {
      await waitForEvent(page, '第 1 次究極突刺進入冷卻（去程，站定', 9500);
      if (!noPickup) await waitForEvent(page, '冷卻期間恢復方向鍵', 3000);
      const secondCast = noPickup ? '去程' : stationary ? '拾取處' : '當地巡走';
      await waitForEvent(page, `第 2 次究極突刺進入冷卻（${secondCast}，站定`, 11500);
    }
    if (stationary) {
      await waitForEvent(page, '拾取掉落裝備，進入拾取處', 10000);
      await status(page).filter({ hasText: '原地站樁，等待下一件掉落' }).waitFor({ timeout: 3000 });
      await page.waitForTimeout(1000);
    } else if (!noPickup) {
      await waitForEvent(page, '拾取後在當地小範圍走位', 10000);
      await waitForEvent(page, '拾取後回到固定中心', 10000);
      await page.waitForFunction(() =>
        (document.querySelector('#events').textContent.match(/^冷卻期間恢復方向鍵（\d+ ms）$/gmu)?.length ?? 0) >= 2,
      null, { timeout: 3000 });
    }
    const result = await events(page).textContent();
    if (scenario === 'no-marker') {
      // 看不到怪點時去程不應停步等施放。抵達後自然站定，模擬的近怪仍會觸發技能。
      assert.doesNotMatch(result, /究極突刺進入冷卻（去程/u);
      assert.match(result, /拾取掉落裝備，進入拾取處[\s\S]*第 1 次究極突刺進入冷卻（拾取處/u);
    } else {
      const quiet = [...result.matchAll(/究極突刺進入冷卻（[^，]+，站定 (\d+) ms）/gu)].map(match => Number(match[1]));
      assert.ok(quiet.length >= 2 && quiet.every(ms => ms >= (scenario === 'delayed' ? 775 : 500)), result);
      if (!noPickup) {
        assert.match(result, stationary
          ? /冷卻期間恢復方向鍵[\s\S]*拾取掉落裝備[\s\S]*技能冷卻結束（拾取處）[\s\S]*第 2 次究極突刺進入冷卻（拾取處/u
          : /冷卻期間恢復方向鍵[\s\S]*拾取掉落裝備[\s\S]*技能冷卻結束（當地巡走）[\s\S]*第 2 次究極突刺進入冷卻（當地巡走/u);
        const response = [...result.matchAll(/冷卻期間恢復方向鍵（(\d+) ms）/gu)].map(match => Number(match[1]));
        assert.ok(response.length >= (stationary ? 1 : 2) && response.every(ms => ms <= 260), result);
      }
    }
    if (scenario === 'priority') {
      assert.match(result, /站定時腳下出現紅色預警\n第 1 次究極突刺進入冷卻[^\n]+\n血量降到 70%，地上出現藥水[\s\S]*撿到優先補血藥水[\s\S]*拾取掉落裝備/u);
    }
    assert.deepEqual(toggleLog(result), []);
    assert.doesNotMatch(result, /失敗/u);
    assert.deepEqual(errors, []);
    const battle = page.locator('#hud .ih');
    if (noPickup) {
      assert.doesNotMatch(result, /拾取掉落裝備/u);
      assert.equal(await battle.getAttribute('data-cast-position'), '0.5000,0.5000');
      assert.equal(await battle.getAttribute('data-cast-keys'), '');
    } else if (stationary) {
      const [x, y] = (await battle.getAttribute('data-cast-position')).split(',').map(Number);
      assert.ok(Math.hypot(x - 0.549, y - 0.5) <= 0.015, result);
      assert.equal(await battle.getAttribute('data-cast-keys'), '');
    }
    await page.keyboard.press('F8');
    assert.match(await status(page).textContent(), /已按 F8 停止/u);
    await page.waitForFunction(() => document.querySelector('#hud .ih').dataset.castKeys === '');
    console.log(`${scenario}（${movement}）\n${result.trim()}`);
  } finally {
    await context.close();
  }
}

async function verifyUnconfirmedCast(browser) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(() => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job: '暗影神偷', autoResume: false,
        map: '龍之谷', difficulty: '煉獄', movement: 'stationary-pickup', runTimingMode: 'time', runTimingMinutes: 240,
        plans: { 暗影神偷: { opening: '瞬步連擊', skills: ['楓幣炸彈'] } } }));
    });
    for (const stopped of [false, true]) {
      const page = await context.newPage();
      await page.goto(`${fixture}?cast-trial=no-feedback&late-upgrade&start-map=龍之谷&start-difficulty=煉獄`);
      await resume(page);
      await waitForEvent(page, '瞬步連擊 未收到切換回饋');
      if (stopped) {
        await page.keyboard.press('F8');
        await page.locator('#modal .ic-win').waitFor();
        assert.match(await status(page).textContent(), /已按 F8 停止/u);
        assert.doesNotMatch(await events(page).textContent(), /選擇/u);
        await resume(page);
      }
      await waitForEvent(page, '選擇 楓幣炸彈', 6500);
      await page.locator('#modal .ic-win').waitFor({ state: 'hidden' });
      assert.equal(await panel(page).locator('#stop').isEnabled(), true);
      assert.deepEqual(toggleLog(await events(page).textContent()), ['瞬步連擊 未收到切換回饋']);
      await page.close();
    }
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
    await waitForEvent(page, '第三箱出現在原站樁點附近範圍外');
    await page.waitForTimeout(1800);
    const result = await events(page).textContent();
    assert.equal(result.match(/^開啟寶箱$/gmu)?.length, 2, result);
    assert.doesNotMatch(result, /失敗/u);
    assert.match(result, /撿到磁鐵[\s\S]*第 1 件拾取後就地停步[\s\S]*開啟寶箱[\s\S]*第 2 件拾取後就地停步[\s\S]*開啟寶箱[\s\S]*第 3 件拾取後就地停步/u);
    const battle = page.locator('#hud .ih');
    const distance = Number(await battle.getAttribute('data-stationary-distance'));
    assert.ok(distance > 0.025 && distance <= 0.07, result);
    assert.equal(await battle.getAttribute('data-stationary-keys'), '');
  } finally {
    await context.close();
  }
}

async function verifyPickupRoute(browser, movement, red) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(movement => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ movement }));
      globalThis.pickupDirections = [];
      document.addEventListener('keydown', event => {
        const health = document.querySelector('#hud .ih-st .gr .g > .f');
        if (!event.isTrusted && health && event.code.startsWith('Arrow')) {
          globalThis.pickupDirections.push({ key: event.code, health: health.style.transform });
        }
      });
    }, movement);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${fixture}?potion-trial=1&warning-trial=${red ? 'pickup' : 'pickup-control'}`);
    const stationary = movement === 'stationary-pickup';
    if (stationary) await page.evaluate(() => {
      const status = document.getElementById('tuohuang-farm-controls').shadowRoot.querySelector('[role=status]');
      globalThis.pickupWaits = [];
      const observer = new MutationObserver(() => {
        const health = document.querySelector('#hud .ih-st .gr .g > .f');
        if (globalThis.pickupDirections.length && health?.style.transform === 'translateX(-30%)' &&
            status.textContent.includes('原地站樁，等待下一件掉落')) globalThis.pickupWaits.push(status.textContent);
      });
      observer.observe(status, { childList: true, characterData: true, subtree: true });
    });
    const gameButton = name => page.locator('#app').getByRole('button', { name, exact: true });
    await gameButton('出發拓荒').click();
    await gameButton('出發').click();
    await waitForEvent(page, '血量 71%，地上出現藥水');
    const hasRedArea = () => page.evaluate(() => {
      const canvas = document.getElementById('gl');
      const image = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      const marked = globalThis.TuohuangMagnet.findHazards(image);
      return Array.from({ length: 20 }, (_, i) => (i + 1) / 21).some(x => marked(x, 0.49));
    });
    await page.waitForTimeout(150);
    assert.equal(await hasRedArea(), red, '確認起步前的畫格');
    if (red) {
      await waitForEvent(page, '拾取途中，玩家和藥水之間出現紅帶', 5500);
      assert.equal(await hasRedArea(), true, '確認路線上的紅帶畫格');
      await waitForEvent(page, '穿過仍在地上的紅帶', 3600);
    }
    await waitForEvent(page, '撿到藥水，血量回到 90%', 6200);
    assert.match(await events(page).textContent(), /血量 71%[\s\S]*血量降到 70%[\s\S]*走向補血藥水[\s\S]*撿到藥水/u);
    const directions = await page.evaluate(() => globalThis.pickupDirections);
    assert.ok(directions.length, '實際發送走位方向鍵');
    assert.deepEqual([...new Set(directions.map(step => `${step.key} ${step.health}`))], ['ArrowLeft translateX(-30%)']);
    if (stationary) assert.deepEqual(await page.evaluate(() => globalThis.pickupWaits), [], '追藥途中沒有回到等待掉落');
    assert.deepEqual(errors, []);
    const elapsed = Number((await events(page).textContent()).match(/藥水路線耗時 (\d+) ms/u)?.[1]);
    assert.ok(elapsed > 0 && elapsed < 2600, `拾取走位耗時 ${elapsed} ms`);
    return elapsed;
  } finally {
    await context.close();
  }
}

async function startAqua(page, scenario) {
  await page.goto(`${fixture}?aqua-trial=${scenario}&start-map=${encodeURIComponent('水世界')}`);
  await panel(page).getByLabel('場次').fill('1');
  await panel(page).getByRole('button', { name: '開始', exact: true }).click();
}

async function verifyAquaRun(browser, scenario) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(() => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ map: '水世界', movement: 'patrol', autoResume: false }));
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await startAqua(page, scenario);
    if (scenario.startsWith('priority-')) {
      await waitForEvent(page, '東側同名海怒斯出現，只有倒數', 10000);
      await waitForEvent(page, '倒數仍在時，確實向東靠近海怒斯', 6500);
      await waitForEvent(page, '東側海怒斯仍存活，已改往西側洞窟', 5500);
    }
    if (scenario === 'blocked') await waitForEvent(page, '東側前置王在停步自動攻擊後倒下', 22000);
    await waitForEvent(page, '最終海怒斯倒下，由副本結算', 28000);
    const result = await events(page).textContent();
    assert.match(result, /出發 [^\n]+ 水世界[\s\S]*途中選卡完成[\s\S]*沿南側狹窄水道進入洞窟[\s\S]*放開方向鍵並由遊戲自動攻擊[\s\S]*最終海怒斯倒下[\s\S]*完成第 1 場/u);
    if (scenario.startsWith('priority-')) {
      assert.match(result, /倒數出現，最終血條隱藏[\s\S]*出現 0% 的最終海怒斯血條[\s\S]*提示為海怒斯擊殺[\s\S]*倒數仍在時，確實向東靠近海怒斯[\s\S]*洞窟出現最終海怒斯[\s\S]*東側海怒斯仍存活，已改往西側洞窟[\s\S]*進入洞窟攻擊範圍/u);
    }
    if (scenario === 'warning') assert.match(result, /追王途中玩家腳下出現紅色預警[\s\S]*沿南側狹窄水道進入洞窟/u);
    if (scenario === 'blocked') assert.match(result, /終王登場受阻[\s\S]*東側前置王在停步自動攻擊後倒下[\s\S]*洞窟出現最終海怒斯/u);
    if (scenario === 'potion') assert.match(result, /血量降到 70%[\s\S]*先撿到藥水，血量回到 90%[\s\S]*進入洞窟攻擊範圍/u);
    if (scenario === 'priority-marker') assert.match(result, /0% 終王血條與洞窟紅點同時存在[\s\S]*倒數仍在時，確實向東靠近海怒斯[\s\S]*短暫遮住洞窟紅點[\s\S]*進入洞窟攻擊範圍/u);
    assert.doesNotMatch(result, /失敗/u);
    assert.deepEqual(errors, []);
    console.log(`水世界 ${scenario} 通過`);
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

async function verifyPickupCorridor(browser, scenario) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(() => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job: '英雄', map: '龍之谷',
        difficulty: '煉獄', movement: 'patrol', autoResume: false, plans: { 英雄: { opening: '進階鬥氣', skills: ['反射之盾'] } } }));
    });
    const page = await context.newPage();
    await page.goto(`${fixture}?job=${encodeURIComponent('英雄')}&pickup-corridor=${scenario}`);
    await panel(page).getByLabel('場次').fill('3');
    await panel(page).getByRole('button', { name: '開始', exact: true }).click();
    await waitForEvent(page, '完成第 1 場', 32000);
    await page.waitForFunction(() => document.querySelector('[data-corridor-state]'), undefined, { timeout: 22000 });
    if (scenario === 'blocked-pickup') {
      await waitForEvent(page, '第 2 場中央附近的裝備掉落後封路', 12000);
      await status(page).filter({ hasText: /1\/3 場 · 附近走位受阻/u }).waitFor({ timeout: 18000 });
      await page.getByRole('button', { name: '測試解除封路' }).click();
      await waitForEvent(page, '第 2 場解封後撿到原裝備');
    } else {
      await waitForEvent(page, '第 2 場撿到通道末端裝備', 12000);
    }
    if (scenario.startsWith('sealed')) {
      await waitForEvent(page, '第 2 場附近拾取路線遇到障礙');
      await waitForEvent(page, '第 2 場封路期間完成升級選卡');
      await status(page).filter({ hasText: /1\/3 場 · 附近走位受阻/u }).waitFor({ timeout: 18000 });
      if (scenario === 'sealed') {
        await page.keyboard.press('F8');
        assert.match(await status(page).textContent(), /已按 F8 停止/u);
      }
      await page.getByRole('button', { name: '測試解除封路' }).click();
      if (scenario === 'sealed') {
        await page.waitForTimeout(800);
        assert.doesNotMatch(await events(page).textContent(), /第 2 場解封後撿到通道末端的下一件裝備/u);
        await resume(page);
      }
      await waitForEvent(page, '第 2 場解封後撿到通道末端的下一件裝備');
    }
    if (scenario !== 'blocked-pickup') {
      await waitForEvent(page, '第 2 場回程通過直角轉角');
      await waitForEvent(page, '第 2 場拾取後回到固定中心');
    }
    await waitForEvent(page, '完成第 3 場', 30000);
    const result = await events(page).textContent();
    assert.doesNotMatch(result, /失敗：相鄰掉落還在時過早回程/u);
    assert.equal(result.match(/^出發 煉獄 龍之谷$/gmu)?.length, 3, result);
    assert.deepEqual(result.match(/^完成第 \d+ 場$/gmu), ['完成第 1 場', '完成第 2 場', '完成第 3 場'], result);
  } finally {
    await context.close();
  }
}

async function verifyIgnoreNest(browser, stationary) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 } });
  try {
    await context.addInitScript(stationary => {
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({ job: '英雄', map: '龍之谷',
        movement: stationary ? 'stationary-pickup' : 'patrol', autoResume: false,
        plans: { 英雄: { opening: '進階鬥氣' } } }));
    }, stationary);
    const page = await context.newPage();
    await page.goto(`${fixture}?job=${encodeURIComponent('英雄')}&nest-trial=${stationary ? 'stationary' : 'patrol'}`);
    await panel(page).getByRole('button', { name: '開始', exact: true }).click();
    await waitForEvent(page, stationary ? '只有龍蛋時保持原位' : '只有龍蛋時留在固定中心附近', 12000);
    await waitForEvent(page, '龍蛋仍在，已撿到真正裝備', 12000);
    await waitForEvent(page, stationary ? '龍蛋仍在，拾取後站樁' : '龍蛋仍在，拾取後回到固定中心', 12000);
    assert.doesNotMatch(await events(page).textContent(), /失敗/u);
  } finally {
    await context.close();
  }
}

async function verifyMinimapZoom(browser, mode) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 1250 }, deviceScaleFactor: 1.25 });
  const page = await context.newPage();
  const controls = page.locator('.fixture-battle-controls');
  const state = attribute => controls.getAttribute(attribute);
  const gameControl = name => page.getByRole('button', { name, exact: true }).click({ timeout: 4000 });
  try {
    await context.addInitScript(() => localStorage.setItem('tuohuang-farm-settings', JSON.stringify({
      movement: 'stationary-pickup', map: '巨大的樹木', autoResume: false,
    })));
    await page.goto(`${fixture}?auto-resume-trial=hud&start-map=巨大的樹木&native-mini=${mode}`);
    await gameControl('出發拓荒');
    await gameControl('出發');
    await resume(page);
    await gameControl('重播小地圖的紅色敵群');
    await status(page).filter({ hasText: '原地站樁，等待下一件掉落' }).waitFor({ timeout: 3500 });
    await page.waitForTimeout(480);
    assert.equal(await state('data-direction-presses'), '0');
    await gameControl('重播小地圖掉落');
    if (mode === 'transition' || mode === 'separate') {
      await page.waitForFunction(() => document.querySelector('.fixture-battle-controls').dataset.directions === 'ArrowRight');
      await gameControl('切換小地圖放大並聚集白點');
      assert.equal(await state('data-directions-at-zoom'), '', '點擊縮放當下先放鍵');
      await status(page).filter({ hasText: '等待辨識小地圖位置' }).waitFor({ timeout: 3500 });
      const presses = await state('data-presses-at-zoom');
      await page.waitForTimeout(900);
      assert.equal(await state('data-directions'), '');
      assert.equal(await state('data-direction-presses'), presses, '縮放及白點歧義期間皆無新的方向鍵');
      await gameControl('顯示玩家白點');
    }
    await waitForEvent(page, '走到裝備', 4200);
    await gameControl('藥水圖示');
    await status(page).filter({ hasText: '可在小地圖眼睛選單顯示藥水' }).waitFor({ timeout: 3500 });
    assert.equal(await page.locator('.ix-minibar [data-mk="potion"].on').count(), 0);
    console.log(`小地圖縮放 ${mode} 通過`);
  } finally {
    await context.close();
  }
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined,
    headless: process.env.TUOHUANG_HEADFUL !== '1' });
  try {
    const only = process.env.TUOHUANG_WALK_CASE;
    if (!only || only === 'zoom') {
      for (const mode of ['medium', 'max', 'transition', 'separate']) await verifyMinimapZoom(browser, mode);
    }
    if (!only || only === 'pickup') await verifyStandingEdge(browser);
    if (!only || only === 'no-dodge') {
      for (const movement of ['patrol', 'stationary-pickup']) {
        const control = await verifyPickupRoute(browser, movement, false);
        const red = await verifyPickupRoute(browser, movement, true);
        assert.ok(red - control < 650, `${movement} 紅帶在場時延遲 ${red - control} ms`);
        console.log(`${movement} 無預警 ${control} ms，穿過紅帶 ${red} ms，低血補血且方向一致`);
      }
    }
    for (const scenario of ['warning', 'blocked', 'potion', 'priority-after', 'priority-before', 'priority-marker']) {
      if (!only || only === 'aqua' || only === `aqua-${scenario}` ||
          (only === 'aqua-priority' && scenario.startsWith('priority-'))) await verifyAquaRun(browser, scenario);
    }
    if (!only || only === 'cast') {
      await verifyCast(browser, '英雄', '究極突刺', 'standing');
      await verifyCast(browser, '暗影神偷', '瞬步連擊', 'standing');
      await verifyCast(browser, '暗影神偷', '致命暗殺', 'standing', true);
      await verifyCast(browser, '暗影神偷', '瞬步連擊', 'moving');
      await verifyCast(browser, '暗影神偷', '瞬步連擊', 'off');
      await verifyCast(browser, '英雄', '究極突刺', 'off');
      await verifyCast(browser, '英雄', '究極突刺', 'no-target');
      await verifyOpeningAssassination(browser);
    }
    if (!only || ['moving-cast-cards', 'cast-no-feedback'].includes(only)) await verifyUnconfirmedCast(browser);
    if (!only || only === 'moving-cast-cards') {
      await verifyMovingCastCards(browser, 'opening', 1);
      await verifyMovingCastCards(browser, 'upgrade', 2);
    }
    if (!only || only === 'retry') await verifyCast(browser, '英雄', '究極突刺', 'retry');
    for (const scenario of ['no-frame', 'repeat', 'flicker', 'delayed', 'unknown-map', 'priority', 'no-marker', 'no-pickup',
      'blocked-pickup', 'blocked-local']) {
      if (!only || only === 'hero-cycle' || only === `hero-${scenario}`) await verifyHeroCastCycle(browser, scenario);
    }
    if (!only || ['pickup-corridor', 'center-return'].includes(only)) await verifyPickupCorridor(browser, 'open');
    if (!only || only === 'center-sealed') {
      await verifyPickupCorridor(browser, 'sealed');
      await verifyPickupCorridor(browser, 'sealed-auto');
    }
    if (!only || only === 'blocked-pickup') await verifyPickupCorridor(browser, 'blocked-pickup');
    if (!only || only === 'ignore-nest') {
      await verifyIgnoreNest(browser, false);
      await verifyIgnoreNest(browser, true);
    }
    console.log('Chromium fixture 走位回歸通過。');
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
