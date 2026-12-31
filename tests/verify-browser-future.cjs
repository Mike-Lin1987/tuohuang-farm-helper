'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.TUOHUANG_PLAYWRIGHT || 'playwright');

const fixture = pathToFileURL(join(__dirname, 'future-fixture.html')).href;
const panel = page => page.locator('#tuohuang-farm-controls');
const start = page => panel(page).getByRole('button', { name: '接續本場', exact: true });
const status = page => panel(page).locator('[role=status]');

async function verifyRasterPlayer(browser) {
  const page = await browser.newPage();
  try {
    await page.goto(fixture);
    const frames = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 44;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const frame = (draw, future = true) => {
        ctx.clearRect(0, 0, 44, 44);
        ctx.fillStyle = 'rgba(255,255,255,.10)';
        ctx.fillRect(0, 0, 44, 44);
        draw();
        return TuohuangRules.analyzeMinimap(ctx.getImageData(0, 0, 44, 44), null, 1, false, undefined,
          {}, true, true, future).player;
      };
      const marker = (x, y) => {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, 2 * Math.PI);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.75)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      };
      const overlap = () => {
        ctx.beginPath();
        ctx.arc(12.5, 16.5, 5, 0, 2 * Math.PI);
        ctx.fillStyle = 'rgba(12,16,24,.82)';
        ctx.fill();
        ctx.strokeStyle = '#55ffaa';
        ctx.lineWidth = 2.3;
        ctx.stroke();
        marker(16.5, 16.5);
      };
      return {
        single: frame(() => marker(16.5, 16.5)),
        ordinary: frame(() => marker(16.5, 16.5), false),
        overlap: frame(overlap),
        overlapPair: frame(() => { overlap(); marker(28.5, 21.5); }),
        near: frame(() => { marker(16.5, 16.5); marker(20.5, 16.5); }),
        separated: frame(() => { marker(16.5, 16.5); marker(28.5, 21.5); }),
        frame: frame(() => {
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(16.5, 16.5, 12, 9);
        }),
        ring: frame(() => {
          ctx.beginPath();
          ctx.arc(16.5, 16.5, 3, 0, 2 * Math.PI);
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }),
      };
    });
    assert.deepEqual(frames, { single: { x: 16.5 / 44, y: 16.5 / 44 },
      ordinary: null, overlap: { x: 16.5 / 44, y: 16.5 / 44 }, overlapPair: null, near: null, separated: null, frame: null, ring: null });
  } finally {
    await page.close();
  }
  console.log('實際 Canvas 抗鋸齒白點可定位，視框、空心和雙白點維持等待。');
}

async function withReplay(browser, options, test) {
  const { query = {}, settings = {}, guarded = false, dpr = 1 } = options;
  const context = await browser.newContext({ viewport: { width: 1140, height: 900 }, deviceScaleFactor: dpr });
  try {
    await context.addInitScript(({ settings, guarded }) => {
      if (sessionStorage.getItem('future-fixture-seeded')) return;
      sessionStorage.setItem('future-fixture-seeded', '1');
      localStorage.setItem('tuohuang-farm-settings', JSON.stringify({
        job: '龍魔導', map: '未來之門', autoResume: false, movement: 'stationary-pickup', ...settings,
      }));
      if (guarded) sessionStorage.setItem('tuohuang-manual-battle-v1', JSON.stringify({ tab: 'fixture', path: location.pathname }));
    }, { settings, guarded });
    const page = await context.newPage();
    let pageError;
    page.on('pageerror', error => { pageError ??= error; });
    await page.goto(`${fixture}?${new URLSearchParams(query)}`);
    await test(page);
    if (pageError) throw pageError;
  } finally {
    await context.close();
  }
}

async function verifyResume(browser) {
  await withReplay(browser, { guarded: true }, async page => {
    await status(page).filter({ hasText: '已確認單人未來之門' }).waitFor({ timeout: 3500 });
    await start(page).click();
    await status(page).filter({ hasText: /接續本場，計為第 1 場|原地站樁/u }).waitFor({ timeout: 4000 });
    await page.keyboard.press('F8');
    assert.match(await status(page).textContent(), /已按 F8 停止/u);
    await page.waitForTimeout(500);
    assert.match(await status(page).textContent(), /已按 F8 停止/u);
    assert.equal(await page.evaluate(() => window.futureReplay.presses), 0);
    await page.reload();
    await start(page).waitFor();
    assert.ok(await start(page).isEnabled(), '重接後可由使用者手動接續');
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('tuohuang-battle-v1')).blocked), true);
    await start(page).click();
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('tuohuang-battle-v1')).progress.battleMap), '未來之門');
  });
  await withReplay(browser, { guarded: true, query: { x: 275, y: 353 },
    settings: { autoResume: true, map: '巨大的樹木', movement: 'stationary-no-pickup' } }, async page => {
    await status(page).filter({ hasText: '站樁不拾取' }).waitFor({ timeout: 4000 });
    const record = await page.evaluate(() => JSON.parse(sessionStorage.getItem('tuohuang-battle-v1')));
    assert.equal(record.progress.battleMap, '未來之門');
    assert.equal(await page.evaluate(() => window.futureReplay.presses), 0);
  });
  await withReplay(browser, { guarded: true, settings: { autoResume: true } }, async page => {
    await status(page).filter({ hasText: '正在核對副本畫面' }).waitFor({ timeout: 3500 });
    await page.keyboard.press('F8');
    await status(page).filter({ hasText: '已按 F8 停止' }).waitFor({ timeout: 3500 });
    await page.waitForTimeout(1100);
    assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('tuohuang-battle-v1')).blocked), true);
    assert.ok(await start(page).isEnabled());
  });
  console.log('未來之門片頭消失後可接續，F8 保留。');
}

async function waitForPosition(page, x, y, radius, timeout = 25000) {
  try {
    await page.waitForFunction(([x, y, radius]) => {
      const replay = window.futureReplay;
      return Math.hypot(replay.x - x, replay.y - y) <= radius && replay.directions.length === 0;
    }, [x, y, radius], { timeout });
  } catch (error) {
    const position = await page.evaluate(() => {
      const { x, y, presses, collisions, directions } = window.futureReplay;
      return { x, y, presses, collisions, directions };
    });
    throw new Error(`未在 (${x}, ${y}) 附近停下。 ${JSON.stringify(position)} ${await status(page).textContent()}`,
      { cause: error });
  }
}

async function verifyWestVault(browser) {
  await withReplay(browser, { query: { speed: 39 } }, async page => {
    const state = () => page.evaluate(() => {
      const { x, y, directions, presses } = window.futureReplay;
      return { x, y, directions, presses };
    });
    const waitForWestVault = async () => {
      await status(page).filter({ hasText: /精靈基地藍圈(?:，等待遊戲確認開庫|尚未收到開庫確認)/u })
        .waitFor({ timeout: 6500 });
      const stopped = await state();
      // 藍圈半長軸 10、半短軸 6；各軸容差 0.75 約為這個畫布的半個像素。
      const dx = Math.max(0, Math.abs(stopped.x - 198) - 0.75);
      const dy = Math.max(0, Math.abs(stopped.y - 338) - 0.75);
      assert.ok((dx / 10) ** 2 + (dy / 6) ** 2 <= 1, `停步位置不在藍圈：${JSON.stringify(stopped)}`);
      assert.deepEqual(stopped.directions, []);
      return stopped;
    };
    await start(page).click();
    await page.evaluate(() => window.futureReplay.guard(0));
    await waitForPosition(page, 222, 335, 12);
    assert.match(await status(page).textContent(), /精靈基地/u);
    const byGuard = await state();
    assert.ok(byGuard.presses > 0);
    await page.evaluate(() => window.futureReplay.ready(0, 'pointer'));
    const inVault = await waitForWestVault();
    assert.ok(inVault.presses > byGuard.presses);
    await page.evaluate(() => {
      window.futureReplay.clearHints();
      window.futureReplay.decoy = true;
      window.futureReplay.charge(12);
    });
    await page.waitForTimeout(850);
    assert.deepEqual(await waitForWestVault(), inVault);
    await page.evaluate(() => Object.assign(window.futureReplay, { x: 218, y: 345 }));
    await page.waitForFunction(count => window.futureReplay.presses > count, inVault.presses, { timeout: 6500 });
    const returned = await waitForWestVault();
    await page.evaluate(() => window.futureReplay.open(0));
    await status(page).filter({ hasText: '原地站樁' }).waitFor({ timeout: 2800 });
    await page.waitForTimeout(550);
    assert.deepEqual(await state(), returned, '開庫後應在原處保持停鍵');
  });
  console.log('站樁拾取從出生走到西側守衛，再到藍圈等遊戲確認。');
}

async function verifyEastVault(browser) {
  await withReplay(browser, { query: { x: 275, y: 367, speed: 28 },
    settings: { movement: 'patrol' } }, async page => {
    await page.evaluate(() => {
      window.futureReplay.guard(0);
      window.futureReplay.ready(1, 'feed');
    });
    await start(page).click();
    await waitForPosition(page, 345, 334, 11);
    await status(page).filter({ hasText: '等待遊戲確認開庫' }).waitFor({ timeout: 4000 });
    const presses = await page.evaluate(() => window.futureReplay.presses);
    await page.waitForTimeout(12_500);
    assert.match(await status(page).textContent(), /武器庫藍圈，等待遊戲確認/u);
    assert.equal(await page.evaluate(() => window.futureReplay.presses), presses, '沒有完成提示就繼續站在藍圈');
  });
  console.log('一般走位優先到已開放的武器庫，超過 12 秒仍等待遊戲確認。');
}

async function verifyVaultModes(browser) {
  for (const movement of ['stationary-no-pickup', 'patrol', 'stationary-pickup']) {
    const noPickup = movement === 'stationary-no-pickup';
    await withReplay(browser, { query: { x: 275, y: 353, speed: 48 }, settings: { movement } }, async page => {
      await start(page).click();
      await page.evaluate(() => window.futureReplay.guard(1));
      await status(page).filter({ hasText: '武器庫守衛' }).waitFor({ timeout: 3800 });
      await waitForPosition(page, 321, 332, 12, 7500);
      await page.evaluate(noPickup => {
        window.futureReplay.ready(1);
        if (noPickup) window.futureReplay.startBoss('bar');
      }, noPickup);
      await waitForPosition(page, 345, 334, 10, 7500);
      await status(page).filter({ hasText: '等待遊戲確認開庫' }).waitFor({ timeout: 4000 });
      const snapshot = () => page.evaluate(() => {
        const { x, y, presses, directions } = window.futureReplay;
        return { x, y, presses, directions };
      });
      const atVault = await snapshot();
      const traceStart = await page.evaluate(() => window.futureReplay.trace.length);
      await page.waitForTimeout(600);
      assert.deepEqual(await snapshot(), atVault, '應持續停在藍圈等待遊戲確認');
      await page.evaluate(noPickup => {
        window.futureReplay.open(1);
        if (noPickup) window.futureReplay.loot = { x: 331, y: 348 };
      }, noPickup);
      await status(page).filter({ hasNotText: '等待遊戲確認開庫' }).waitFor({ timeout: 4000 });
      if (noPickup) await status(page).filter({ hasText: '站樁不拾取' }).waitFor({ timeout: 3000 });
      if (movement === 'patrol') {
        await page.waitForFunction(presses => window.futureReplay.presses >= presses + 2, atVault.presses, { timeout: 4500 });
        const distances = await page.evaluate(({ traceStart, x, y }) => window.futureReplay.trace.slice(traceStart)
          .map(([px, py]) => Math.hypot(px - x, py - y)), { traceStart, x: atVault.x, y: atVault.y });
        assert.ok(distances.some(distance => distance >= 2) && distances.every(distance => distance <= 24),
          '開庫後在新中心附近巡邏');
      } else {
        await page.waitForTimeout(1000);
        assert.deepEqual(await snapshot(), atVault, `${movement} 開庫後留在當地`);
      }
      await page.keyboard.press('F8');
      assert.deepEqual((await snapshot()).directions, []);
    });
    console.log(`${movement} 抵達守衛及藍圈，開庫後套用對應走位`);
  }
}

async function verifyFinale(browser) {
  await withReplay(browser, { query: { x: 260, y: 405, speed: 42 }, dpr: 1.25,
    settings: { movement: 'patrol' } }, async page => {
    await page.evaluate(() => {
      window.futureReplay.ready(2, 'feed');
      window.futureReplay.guard(0);
      window.futureReplay.wave('最終 BOSS：0:05 後出現（剩 3 隻怪）');
    });
    await start(page).click();
    await status(page).filter({ hasText: '秘密庭院藍圈' }).waitFor({ timeout: 4500 });
    await waitForPosition(page, 258, 413, 10, 5500);
    await page.evaluate(() => {
      window.futureReplay.startBoss('bar');
      window.futureReplay.openCard();
    });
    assert.equal(await page.evaluate(() => window.futureReplay.directions.length), 0);
    await page.waitForFunction(() => window.futureReplay.cards === 1);
    await status(page).filter({ hasText: '沿路線前往榮譽殿堂尾王' }).waitFor({ timeout: 7000 });
    await page.waitForFunction(() => window.futureReplay.x > 300);
    await page.evaluate(() => {
      window.futureReplay.position = 'double';
      window.futureReplay.resize(2, true);
    });
    await status(page).filter({ hasText: '等待重新辨識小地圖位置' }).waitFor({ timeout: 4000 });
    const pausedPresses = await page.evaluate(() => window.futureReplay.presses);
    await page.waitForTimeout(650);
    assert.equal(await page.evaluate(() => window.futureReplay.presses), pausedPresses);
    assert.equal(await page.evaluate(() => window.futureReplay.directions.length), 0);
    await page.evaluate(() => {
      window.futureReplay.position = 'single';
      window.futureReplay.resize(1, true);
    });
    await page.waitForFunction(() => window.futureReplay.x > 340);
    await page.evaluate(() => window.futureReplay.pause());
    await status(page).filter({ hasText: '遊戲選單已開啟' }).waitFor({ timeout: 3000 });
    assert.equal(await page.evaluate(() => window.futureReplay.directions.length), 0);
    await page.getByRole('button', { name: '繼續拓荒' }).click();
    await start(page).click();
    await waitForPosition(page, 490, 250, 11);
    await status(page).filter({ hasText: '已靠近榮譽殿堂尾王' }).waitFor({ timeout: 4000 });
    await page.evaluate(() => window.futureReplay.finishBoss());
    await page.waitForTimeout(750);
    assert.doesNotMatch(await status(page).textContent(), /精靈基地|秘密庭院|榮譽殿堂尾王/u);
    assert.equal(await page.evaluate(() => window.futureReplay.directions.length), 0);
    await page.evaluate(() => window.futureReplay.result());
    await page.getByRole('button', { name: '出發拓荒', exact: true }).waitFor({ timeout: 6500 });
    assert.equal(await page.evaluate(() => sessionStorage.getItem('tuohuang-battle-v1')), null);
    assert.equal(await page.evaluate(() => window.futureReplay.directions.length), 0);
  });
  console.log('尾王優先於南庭，經折廊抵達。選卡、白點歧義、縮放、暫停和結算均放鍵。');
}

async function verifyRasterRecovery(browser) {
  for (const dpr of [1, 1.25]) {
    const query = { x: 275, y: 353, ...(dpr === 1.25 ? { compact: 1 } : {}) };
    await withReplay(browser, { query, dpr }, async page => {
      await page.evaluate(() => {
        window.futureReplay.position = 'overlap';
        window.futureReplay.ready(1);
      });
      await start(page).click();
      await page.waitForFunction(() => window.futureReplay.presses > 0, null, { timeout: 4000 });
      await page.evaluate(() => {
        window.futureReplay.position = 'double';
        window.futureReplay.resize(1.6, true);
      });
      await status(page).filter({ hasText: /等待(?:重新)?辨識小地圖位置/u }).waitFor({ timeout: 4000 });
      const stopped = await page.evaluate(() => window.futureReplay.presses);
      await page.waitForTimeout(600);
      assert.deepEqual(await page.evaluate(() => [window.futureReplay.presses, window.futureReplay.directions]), [stopped, []]);
      await page.evaluate(() => {
        window.futureReplay.position = 'overlap';
        window.futureReplay.resize(1, true);
      });
      await page.waitForFunction(count => window.futureReplay.presses > count, stopped, { timeout: 5000 });
      await waitForPosition(page, 345, 334, 10);
    });
  }
  console.log('玩家白點與裝備重疊仍能走到武器庫，非整數縮放後雙白點停步，回到唯一白點後重獲。');
}

async function verifyZoomedVaultMarker(browser) {
  await withReplay(browser, { query: { x: 275, y: 353 }, dpr: 1.25 }, async page => {
    await page.evaluate(() => {
      window.futureReplay.ready(1, 'map');
      window.futureReplay.resize(2.4, true);
    });
    await start(page).click();
    await status(page).filter({ hasText: '沿路線前往武器庫藍圈' }).waitFor({ timeout: 5000 });
    await waitForPosition(page, 345, 334, 10);
  });
  console.log('非整數 DPR 的新版放大畫布可從小地圖標記辨識武器庫。');
}

async function verifyGuards(browser) {
  await withReplay(browser, { query: { intro: '未來之門' },
    settings: { movement: 'stationary-no-pickup' } }, async page => {
    await start(page).click();
    await page.evaluate(() => window.futureReplay.startBoss());
    await page.waitForTimeout(1100);
    assert.equal(await page.evaluate(() => window.futureReplay.presses), 0);
    assert.match(await status(page).textContent(), /站樁不拾取/u);
  });
  for (const query of [
    { intro: '巨大的樹木', 'other-terrain': 1 },
    { team: 1 },
    { 'other-terrain': 1 },
  ]) {
    await withReplay(browser, { guarded: true, query, settings: { autoResume: true } }, async page => {
      await page.evaluate(query => {
        if (query.intro || query.team) window.futureReplay.ready(1);
        else {
          window.futureReplay.intro('最終決戰', 'boss', '迎戰最終 BOSS');
          window.futureReplay.wave('最終 BOSS：再打倒 7 隻');
        }
      }, query);
      await page.waitForTimeout(900);
      if (query.team) {
        await page.evaluate(() => window.futureReplay.hideTeam());
        await page.waitForTimeout(900);
      }
      assert.equal(await page.evaluate(() => window.futureReplay.presses), 0);
    });
  }
  await withReplay(browser, { query: { x: 283, y: 355 } }, async page => {
    await start(page).click();
    await page.evaluate(() => {
      window.futureReplay.blocked = true;
      window.futureReplay.ready(1);
    });
    await status(page).filter({ hasText: '走位沒有進展' }).waitFor({ timeout: 11000 });
    const presses = await page.evaluate(() => window.futureReplay.presses);
    await page.waitForTimeout(650);
    assert.equal(await page.evaluate(() => window.futureReplay.presses), presses);
    await page.evaluate(() => {
      window.futureReplay.blocked = false;
      window.futureReplay.startBoss('bar');
    });
    await page.waitForFunction(() => window.futureReplay.directions.length > 0);
    await page.keyboard.press('KeyW');
    await status(page).filter({ hasText: '已偵測到手動走位' }).waitFor({ timeout: 3500 });
    assert.equal(await page.evaluate(() => window.futureReplay.directions.length), 0);
  });
  console.log('站樁不拾取、已知他圖、組隊及通用提示皆不觸發導航。受阻、手動走位立即停鍵。');
}

async function verifyDelayedCrew(browser) {
  for (const { signal, delay, automatic } of [
    { signal: 'comm', delay: 0, automatic: false },
    { signal: 'comm', delay: 300, automatic: true },
    { signal: 'tap', delay: 0, automatic: true },
    { signal: 'tap', delay: 300, automatic: false },
  ]) {
    await withReplay(browser, { guarded: true, query: { 'crew-signal': signal, 'crew-delay': delay },
      settings: { autoResume: automatic } }, async page => {
      if (!automatic) {
        await status(page).filter({ hasText: '已辨識組隊副本' }).waitFor();
        await start(page).click();
      }
      await page.waitForFunction(() => document.querySelector('.ih-boss-n').innerText.includes('上級騎士E'));
      await status(page).filter({ hasText: '組隊自動選卡中' }).waitFor();
      await page.waitForTimeout(1050);
      assert.equal(await page.locator('.ix-team').count(), 0, '隊伍欄在第一次檢查後才出現');
      assert.equal(await page.evaluate(() => window.futureReplay.presses), 0,
        `${signal} 延遲 ${delay}ms，${automatic ? '自動' : '手動'}接續應保持零方向鍵`);
      await page.evaluate(() => window.futureReplay.clearCrewSignal());
      await page.keyboard.press('F8');
      await status(page).filter({ hasText: '本場自動選卡已停止' }).waitFor();
      await start(page).click();
      await status(page).filter({ hasText: '組隊自動選卡中' }).waitFor();
      await page.waitForTimeout(700);
      assert.equal(await page.evaluate(() => window.futureReplay.presses), 0, '同一 HUD 的組隊限制要保留');
      await page.evaluate(() => window.futureReplay.result());
      await page.waitForTimeout(550);
      assert.ok(await page.getByRole('button', { name: '回營地', exact: true }).isVisible(), '組隊結算仍由玩家處理');
      assert.equal(await page.getByRole('button', { name: '出發拓荒', exact: true }).count(), 0);
      assert.equal(await page.evaluate(() => window.futureReplay.presses), 0);
    });
  }
  console.log('組隊提示支援自動及手動接續選卡，F8 停止後仍可接回，零走位及手動結算。');
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.TUOHUANG_CHROMIUM || undefined });
  try {
    const selected = process.env.TUOHUANG_FUTURE_CASE;
    if (!selected || selected === 'raster') await verifyRasterPlayer(browser);
    if (!selected || selected === 'raster-recovery') await verifyRasterRecovery(browser);
    if (!selected || selected === 'zoomed-vault-marker') await verifyZoomedVaultMarker(browser);
    if (!selected || selected === 'resume') await verifyResume(browser);
    if (!selected || selected === 'west') await verifyWestVault(browser);
    if (!selected || selected === 'east') await verifyEastVault(browser);
    if (!selected || selected === 'vault-modes') await verifyVaultModes(browser);
    if (!selected || selected === 'finale') await verifyFinale(browser);
    if (!selected || selected === 'guards') await verifyGuards(browser);
    if (!selected || selected === 'guards' || selected === 'crew') await verifyDelayedCrew(browser);
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
